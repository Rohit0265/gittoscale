import { URL } from 'node:url';
import dns from 'node:dns/promises';
import net from 'node:net';

/**
 * List of officially recognized, trusted LLM and AI service domains.
 */
const TRUSTED_LLM_HOSTS = new Set([
  'api.openai.com',
  'api.groq.com',
  'api.inceptionlabs.ai',
  'generativelanguage.googleapis.com',
  'api.anthropic.com',
  'api.mistral.ai',
  'api.together.xyz',
  'api.cohere.ai',
]);

/**
 * Checks whether an IPv4 address belongs to a private, loopback, or link-local range.
 */
function isPrivateOrReservedIp(ip: string): boolean {
  const parts = ip.split('.').map((p) => parseInt(p, 10));
  if (parts.length !== 4 || parts.some((p) => isNaN(p) || p < 0 || p > 255)) {
    return false;
  }

  // 127.0.0.0/8 (Loopback)
  if (parts[0] === 127) return true;
  // 10.0.0.0/8 (Private RFC1918)
  if (parts[0] === 10) return true;
  // 172.16.0.0/12 (Private RFC1918)
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
  // 192.168.0.0/16 (Private RFC1918)
  if (parts[0] === 192 && parts[1] === 168) return true;
  // 169.254.0.0/16 (Link-local / Cloud metadata: AWS, GCP, Azure, Fly)
  if (parts[0] === 169 && parts[1] === 254) return true;
  // 0.0.0.0/8 (Current network)
  if (parts[0] === 0) return true;
  // 100.64.0.0/10 (Carrier-grade NAT / shared address space)
  if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;

  return false;
}

/**
 * Checks whether an IPv4 or IPv6 address is private, loopback, or link-local.
 */
function isPrivateOrReservedAddress(addr: string): boolean {
  const clean = addr.replace(/^\[|\]$/g, '').toLowerCase();
  if (net.isIPv4(clean)) {
    return isPrivateOrReservedIp(clean);
  }
  if (net.isIPv6(clean)) {
    if (clean === '::1' || clean === '::') return true;
    // IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1 or ::ffff:7f00:1)
    if (clean.startsWith('::ffff:')) {
      const mapped = clean.slice(7);
      if (net.isIPv4(mapped)) {
        return isPrivateOrReservedIp(mapped);
      }
      // Hex form e.g. ::ffff:7f00:0001
      const hexParts = mapped.split(':');
      if (hexParts.length === 2) {
        const hi = parseInt(hexParts[0], 16);
        const lo = parseInt(hexParts[1], 16);
        if (!isNaN(hi) && !isNaN(lo)) {
          const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
          return isPrivateOrReservedIp(ipv4);
        }
      }
      return true;
    }
    // Unique local (fc00::/7 -> fc.. or fd..) and link-local (fe80::/10 -> fe8./fe9./fea./feb.)
    if (clean.startsWith('fc') || clean.startsWith('fd')) return true;
    if (/^fe[89ab]/.test(clean)) return true;
  }
  return false;
}

/**
 * Validates whether an LLM base URL is safe from SSRF attacks.
 * Rejects private IPs, loopback hosts, link-local metadata endpoints, and non-HTTP protocols.
 */
export function validateSafeLlmBaseUrl(urlInput?: string): { safe: boolean; url?: string; error?: string } {
  if (!urlInput || typeof urlInput !== 'string') {
    return { safe: true };
  }

  const trimmed = urlInput.trim();
  if (!trimmed) {
    return { safe: true };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { safe: false, error: 'Invalid URL format for LLM endpoint.' };
  }

  const isTestOrDev = process.env.NODE_ENV === 'test' || process.env.NODE_ENV === 'development';

  // Enforce HTTPS in production
  if (parsed.protocol !== 'https:' && (!isTestOrDev || parsed.protocol !== 'http:')) {
    return { safe: false, error: 'LLM endpoint must use HTTPS protocol.' };
  }

  const hostname = parsed.hostname.toLowerCase();
  const bareHost = hostname.replace(/^\[|\]$/g, '');

  // Block localhost and standard loopback identifiers
  if (bareHost === 'localhost' || bareHost === '127.0.0.1' || bareHost === '::1' || bareHost === '0.0.0.0') {
    if (!isTestOrDev) {
      return { safe: false, error: 'Localhost and loopback addresses are blocked for LLM endpoints in production.' };
    }
  }

  // Block numeric/hex/octal IPv4 obfuscation (e.g. 2130706433 or 0x7f000001)
  if (/^\d+$/.test(bareHost) || /^0x[0-9a-f]+$/i.test(bareHost)) {
    return { safe: false, error: 'Numeric or hex IP representations are blocked for LLM endpoints.' };
  }

  // Block AWS/GCP/Azure/Fly metadata and private subnets (IPv4 & IPv6)
  if (isPrivateOrReservedAddress(bareHost)) {
    return { safe: false, error: 'Private and link-local IP addresses (including cloud metadata) are strictly blocked.' };
  }

  // Check against trusted hostnames or custom allowed hosts from environment
  const customAllowed = (process.env.ALLOWED_LLM_HOSTS || '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);

  const isTrusted =
    TRUSTED_LLM_HOSTS.has(hostname) ||
    customAllowed.includes(hostname) ||
    customAllowed.some((allowed) => hostname.endsWith(`.${allowed}`));

  if (!isTrusted && !isTestOrDev) {
    // If not in standard whitelist and not dev/test, require domain to be a valid public FQDN with dot
    if (!hostname.includes('.') || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
      return { safe: false, error: `Host "${hostname}" is not permitted for LLM proxying.` };
    }
  }

  return { safe: true, url: trimmed };
}

/**
 * Async SSRF check that also resolves DNS in production to block hostnames
 * that resolve to private, loopback, or link-local IP addresses (DNS rebinding / nip.io).
 */
export async function validateSafeLlmBaseUrlWithDns(
  urlInput?: string
): Promise<{ safe: boolean; url?: string; error?: string }> {
  const syncResult = validateSafeLlmBaseUrl(urlInput);
  if (!syncResult.safe || !syncResult.url) {
    return syncResult;
  }

  const isTestOrDev = process.env.NODE_ENV === 'test' || process.env.NODE_ENV === 'development';
  if (isTestOrDev) {
    return syncResult;
  }

  try {
    const parsed = new URL(syncResult.url);
    const bareHost = parsed.hostname.replace(/^\[|\]$/g, '');
    if (net.isIP(bareHost)) {
      return isPrivateOrReservedAddress(bareHost)
        ? { safe: false, error: 'Private and link-local IP addresses are strictly blocked.' }
        : syncResult;
    }

    const records = await dns.lookup(bareHost, { all: true });
    for (const rec of records) {
      if (isPrivateOrReservedAddress(rec.address)) {
        return {
          safe: false,
          error: 'Target hostname resolves to a private or link-local IP address.',
        };
      }
    }
  } catch {
    return { safe: false, error: 'Unable to resolve LLM endpoint hostname.' };
  }

  return syncResult;
}
