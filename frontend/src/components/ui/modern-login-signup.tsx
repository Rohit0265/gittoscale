"use client";

import React, { useEffect, useRef, useState } from 'react';
import { X, CheckCircle2, AlertCircle } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

export interface ModernLoginSignupProps {
  onClose?: () => void;
  onSuccess?: (user: { id: string; email: string; name: string }) => void;
  initialMode?: 'signin' | 'signup';
  logoText?: string;
  brandName?: string;
  isDark?: boolean;
}

export default function Component({
  onClose,
  onSuccess,
  initialMode = 'signin',
  logoText = "GS",
  brandName = "GitToScale",
  isDark: isDarkProp,
}: ModernLoginSignupProps = {}) {
  const { signInWithOAuth } = useAuth();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Fall back to the document class when the prop is not supplied, so the
  // modal still themes correctly wherever it is mounted.
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof isDarkProp === 'boolean') return isDarkProp;
    if (typeof document !== 'undefined') {
      return document.documentElement.classList.contains('dark');
    }
    return true;
  });

  useEffect(() => {
    if (typeof isDarkProp === 'boolean') {
      setIsDark(isDarkProp);
      return;
    }
    const root = document.documentElement;
    const sync = () => setIsDark(root.classList.contains('dark'));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, [isDarkProp]);
  const [isLogin, setIsLogin] = useState(initialMode !== 'signup');
  useEffect(() => setIsLogin(initialMode !== 'signup'), [initialMode]);
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    let renderer: any;
    let geometry: any;
    let material: any;
    let scene: any;
    let camera: any;
    let animationId: number;
    let cleanUpFn: (() => void) | void;

    const initThree = (THREE: any) => {
      if (!canvasRef.current || !active) return;
      const canvas = canvasRef.current;
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false });
      renderer.setPixelRatio(window.devicePixelRatio);
      renderer.setSize(window.innerWidth, window.innerHeight);

      scene = new THREE.Scene();
      camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

      const dotColor = isDark
        ? new THREE.Vector3(1, 1, 1)
        : new THREE.Vector3(0.09, 0.11, 0.16);

      const uniforms = {
        u_time: { value: 0 },
        u_resolution: { value: new THREE.Vector2(window.innerWidth * 2, window.innerHeight * 2) },
        u_opacities: { value: [0.3, 0.3, 0.3, 0.5, 0.5, 0.5, 0.8, 0.8, 0.8, 1.0] },
        u_colors: {
          value: [
            dotColor.clone(),
            dotColor.clone(),
            dotColor.clone(),
            dotColor.clone(),
            dotColor.clone(),
            dotColor.clone(),
          ],
        },
        u_total_size: { value: 20.0 },
        u_dot_size: { value: 6.0 },
        u_reverse: { value: 0 },
      };

      material = new THREE.ShaderMaterial({
        vertexShader: `
          precision mediump float;
          uniform vec2 u_resolution;
          out vec2 fragCoord;
          void main() {
            gl_Position = vec4(position, 1.0);
            fragCoord = (position.xy + 1.0) * 0.5 * u_resolution;
            fragCoord.y = u_resolution.y - fragCoord.y;
          }
        `,
        fragmentShader: `
          precision mediump float;
          in vec2 fragCoord;

          uniform float u_time;
          uniform float u_opacities[10];
          uniform vec3 u_colors[6];
          uniform float u_total_size;
          uniform float u_dot_size;
          uniform vec2 u_resolution;
          uniform int u_reverse;

          out vec4 fragColor;

          float PHI = 1.61803398874989484820459;
          float random(vec2 xy) {
              return fract(tan(distance(xy * PHI, xy) * 0.5) * xy.x);
          }

          void main() {
              vec2 st = fragCoord.xy;
              st.x -= abs(floor((mod(u_resolution.x, u_total_size) - u_dot_size) * 0.5));
              st.y -= abs(floor((mod(u_resolution.y, u_total_size) - u_dot_size) * 0.5));

              float opacity = step(0.0, st.x) * step(0.0, st.y);

              vec2 st2 = vec2(int(st.x / u_total_size), int(st.y / u_total_size));

              float frequency = 5.0;
              float show_offset = random(st2);
              float rand = random(st2 * floor((u_time / frequency) + show_offset + frequency));
              opacity *= u_opacities[int(rand * 10.0)];
              opacity *= 1.0 - step(u_dot_size / u_total_size, fract(st.x / u_total_size));
              opacity *= 1.0 - step(u_dot_size / u_total_size, fract(st.y / u_total_size));

              vec3 color = u_colors[int(show_offset * 6.0)];

              float animation_speed_factor = 3.0;
              vec2 center_grid = u_resolution / 2.0 / u_total_size;
              float dist_from_center = distance(center_grid, st2);

              float timing_offset_intro = dist_from_center * 0.01 + (random(st2) * 0.15);

              float current_timing_offset = timing_offset_intro;
              opacity *= step(current_timing_offset, u_time * animation_speed_factor);
              opacity *= clamp((1.0 - step(current_timing_offset + 0.1, u_time * animation_speed_factor)) * 1.25, 1.0, 1.25);

              fragColor = vec4(color, opacity);
              fragColor.rgb *= fragColor.a;
          }
        `,
        uniforms: uniforms,
        glslVersion: THREE.GLSL3,
        // Additive blending only works for light dots on a dark canvas.
        // On light backgrounds the dots are dark, so use normal alpha blending.
        blending: isDark ? THREE.CustomBlending : THREE.NormalBlending,
        blendSrc: THREE.SrcAlphaFactor,
        blendDst: THREE.OneFactor,
        transparent: true,
      });

      geometry = new THREE.PlaneGeometry(2, 2);
      const mesh = new THREE.Mesh(geometry, material);
      scene.add(mesh);

      const startTime = performance.now();
      const animate = () => {
        if (!active) return;
        animationId = requestAnimationFrame(animate);
        uniforms.u_time.value = (performance.now() - startTime) / 1000.0;
        renderer.render(scene, camera);
      };
      animate();

      const handleResize = () => {
        if (!canvasRef.current) return;
        renderer.setSize(window.innerWidth, window.innerHeight);
        uniforms.u_resolution.value.set(window.innerWidth * 2, window.innerHeight * 2);
      };
      window.addEventListener('resize', handleResize);

      return () => {
        window.removeEventListener('resize', handleResize);
      };
    };

    // Skip heavy Three.js script download and WebGL loop on mobile/low-power devices to ensure instant load
    const isConstrainedDevice = typeof window !== 'undefined' && (
      window.innerWidth < 768 || 
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      (navigator as any).connection?.saveData || 
      ((navigator as any).connection?.effectiveType && ['slow-2g', '2g', '3g'].includes((navigator as any).connection.effectiveType))
    );
    if (isConstrainedDevice) {
      return () => {
        active = false;
      };
    }

    // Dynamically load Three.js via script tag to avoid bundler import errors
    if ((window as any).THREE) {
      cleanUpFn = initThree((window as any).THREE);
    } else {
      const script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
      script.async = true;
      script.onload = () => {
        if ((window as any).THREE && active) {
          cleanUpFn = initThree((window as any).THREE);
        }
      };
      script.onerror = () => {
        console.warn('Could not load Three.js from CDN; running in ambient fallback mode.');
      };
      document.head.appendChild(script);
    }

    return () => {
      active = false;
      if (cleanUpFn) cleanUpFn();
      if (animationId) cancelAnimationFrame(animationId);
      if (renderer) renderer.dispose();
      if (geometry) geometry.dispose();
      if (material) material.dispose();
    };
  }, [isDark]);

  const handleSocialClick = async (providerName: string) => {
    const provider = providerName.toLowerCase() as 'google' | 'github';
    setIsLoading(true);
    setMessage(null);

    try {
      const { error } = await signInWithOAuth(provider);
      if (error) {
        if (error.message !== 'Sign-in cancelled') {
          setMessage({ type: 'error', text: error.message || `Failed to sign in with ${providerName}` });
        }
        setIsLoading(false);
      } else {
        setMessage({ type: 'success', text: `Signed in successfully!` });
        setTimeout(() => {
          setIsLoading(false);
          onSuccess?.({
            id: `usr_${provider}`,
            email: `user@${provider}.com`,
            name: `${providerName} User`,
          });
        }, 300);
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: err?.message || `Failed to sign in with ${providerName}` });
      setIsLoading(false);
    }
  };

  /* ─── theme tokens (mirror the app's CSS variables) ─── */
  const t = isDark
    ? {
        pageBg: '#000',
        pageFg: '#fff',
        cardBg: '#121212',
        cardBorder: '#222',
        cardShadow: '0 10px 40px rgba(0,0,0,0.8)',
        vignette: 'radial-gradient(circle at center,rgba(0,0,0,0.75) 0%,rgba(0,0,0,0) 100%)',
        btnBorder: '#333',
        btnFg: '#fff',
        btnHover: 'rgba(255,255,255,0.06)',
        logoBg: '#111',
        logoBorder: '#333',
        textSecondary: '#888',
        textFaint: '#a1a1aa',
        linkFg: '#c7d2fe',
        strongFg: '#fff',
        successBg: 'rgba(34,197,94,0.1)',
        successFg: '#4ade80',
        successBorder: 'rgba(34,197,94,0.2)',
        errorBg: 'rgba(239,68,68,0.1)',
        errorFg: '#f87171',
        errorBorder: 'rgba(239,68,68,0.2)',
        iconFg: '#e2e8f0',
      }
    : {
        pageBg: '#f8fafc',
        pageFg: '#0f172a',
        cardBg: '#ffffff',
        cardBorder: '#e2e8f0',
        cardShadow: '0 10px 40px rgba(15,23,42,0.12)',
        vignette: 'radial-gradient(circle at center,rgba(248,250,252,0) 0%,rgba(248,250,252,0.85) 100%)',
        btnBorder: '#cbd5e1',
        btnFg: '#0f172a',
        btnHover: 'rgba(15,23,42,0.04)',
        logoBg: '#f1f5f9',
        logoBorder: '#e2e8f0',
        textSecondary: '#475569',
        textFaint: '#64748b',
        linkFg: '#475569',
        strongFg: '#0f172a',
        successBg: 'rgba(22,163,74,0.08)',
        successFg: '#15803d',
        successBorder: 'rgba(22,163,74,0.25)',
        errorBg: 'rgba(220,38,38,0.08)',
        errorFg: '#b91c1c',
        errorBorder: 'rgba(220,38,38,0.25)',
        iconFg: '#475569',
      };

  /* ─── shared button styles ─── */
  const socialBtn: React.CSSProperties = {
    width: '100%',
    minHeight: 44,
    padding: '0.65rem',
    borderRadius: 6,
    border: `1px solid ${t.btnBorder}`,
    background: 'transparent',
    color: t.btnFg,
    fontWeight: 500,
    fontSize: '0.875rem',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '0.5rem',
    marginBottom: '0.4rem',
    transition: 'background 0.15s ease',
  };

  /*
  const input: React.CSSProperties = {
    width: '100%',
    padding: '0.65rem 0.85rem',
    borderRadius: 6,
    border: '1px solid #333',
    background: '#000',
    color: '#fff',
    fontSize: '0.875rem',
    outline: 'none',
  };
  */

  /* ─── Google / GitHub / Apple SVGs ─── */
  const GoogleIcon = (
    <svg viewBox="0 0 24 24" style={{ width: 16, height: 16, flexShrink: 0 }}>
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );

  const GitHubIcon = (
    <svg viewBox="0 0 24 24" fill="currentColor" style={{ width: 16, height: 16, flexShrink: 0 }}>
      <path d="M12 2C6.477 2 2 6.477 2 12c0 4.42 2.865 8.166 6.839 9.489.5.092.682-.217.682-.482 0-.237-.008-.866-.013-1.699-2.782.603-3.369-1.34-3.369-1.34-.454-1.156-1.11-1.462-1.11-1.462-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.087 2.91.831.092-.646.35-1.086.636-1.336-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.578 9.578 0 0112 6.836c.85.004 1.705.114 2.504.336 1.909-1.294 2.747-1.025 2.747-1.025.546 1.379.203 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.743 0 .267.18.577.688.48C19.138 20.161 22 16.416 22 12c0-5.523-4.477-10-10-10z" />
    </svg>
  );

  /*
  const AppleIcon = (
    <svg viewBox="0 0 24 24" fill="currentColor" style={{ width: 16, height: 16, flexShrink: 0 }}>
      <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.04 2.26-.79 3.59-.76 1.56.04 2.88.75 3.65 1.89-3.08 1.75-2.58 5.61.35 6.75-1.01 2.37-2.39 4.39-4.29 4.29zM12.03 7.25c-.15-2.23 1.66-4.07 3.72-4.25.36 2.38-1.92 4.34-3.72 4.25z" />
    </svg>
  );
  */

  const Logo = (
    <div
      style={{
        background: t.logoBg,
        width: 44,
        height: 44,
        borderRadius: '50%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontWeight: 700,
        fontSize: '1.15rem',
        marginBottom: '0.75rem',
        border: `1px solid ${t.logoBorder}`,
      }}
    >
      <img
        src={isDark ? '/logo-mark.png' : '/logo-mark-light.png'}
        alt={logoText || brandName}
        style={{ width: 26, height: 26, objectFit: 'contain' }}
      />
    </div>
  );

  const Footer = (
    <div style={{ marginTop: '0.85rem', fontSize: '0.75rem', color: t.textFaint, lineHeight: 1.5, textAlign: 'center' }}>
      By proceeding, you agree to creating a {brandName} account
      <br />
      subject to our{' '}
      <a href="/terms" style={{ color: t.linkFg, textDecoration: 'underline' }}>
        Terms of Service
      </a>{' '}
      and{' '}
      <a href="/privacy" style={{ color: t.linkFg, textDecoration: 'underline' }}>
        Privacy Policy
      </a>
      .
    </div>
  );

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        background: t.pageBg,
        color: t.pageFg,
        fontFamily: "'Inter',-apple-system,sans-serif",
        transition: 'background-color 0.25s ease, color 0.25s ease',
      }}
    >
      {/* WebGL Dot canvas */}
      <canvas ref={canvasRef} aria-hidden="true" style={{ position: 'absolute', inset: 0, zIndex: 0 }} />

      {/* Vignette */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          zIndex: 1,
          background: t.vignette,
          pointerEvents: 'none',
        }}
      />

      {/* Modal card */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          background: t.cardBg,
          borderRadius: 12,
          padding: '2rem',
          width: '100%',
          maxWidth: 400,
          boxShadow: t.cardShadow,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          border: `1px solid ${t.cardBorder}`,
          margin: '1rem',
          transition: 'background-color 0.25s ease, border-color 0.25s ease',
        }}
      >
        {/* Optional close button */}
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400"
            style={{
              position: 'absolute',
              top: '1rem',
              right: '1rem',
              background: 'transparent',
              border: 'none',
              color: t.textSecondary,
              cursor: 'pointer',
              width: 44,
              height: 44,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X className="hover:text-rose-500 transition-colors" style={{ width: 18, height: 18 }} />
          </button>
        )}

        {isLogin ? (
          <div
            style={{
              width: '100%',
              maxWidth: 360,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
            }}
          >
            {Logo}
            <h1 style={{ fontSize: '1.35rem', fontWeight: 600, marginBottom: '0.25rem', letterSpacing: '-0.025em' }}>
              Sign in to your account
            </h1>
            <p style={{ fontSize: '0.85rem', color: t.textSecondary, marginBottom: '0.85rem', lineHeight: 1.5 }}>
              Continue with Google or GitHub to access {brandName}.
            </p>

            {message && (
              <div
                role={message.type === 'error' ? 'alert' : 'status'}
                style={{
                  width: '100%',
                  padding: '0.5rem 0.75rem',
                  borderRadius: 6,
                  fontSize: '0.8rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  marginBottom: '0.65rem',
                  background: message.type === 'success' ? t.successBg : t.errorBg,
                  color: message.type === 'success' ? t.successFg : t.errorFg,
                  border: `1px solid ${message.type === 'success' ? t.successBorder : t.errorBorder}`,
                }}
              >
                {message.type === 'success' ? (
                  <CheckCircle2 className="transition-colors" style={{ width: 14, height: 14, flexShrink: 0, color: t.iconFg }} />
                ) : (
                  <AlertCircle className="transition-colors" style={{ width: 14, height: 14, flexShrink: 0, color: t.iconFg }} />
                )}
                <span>{message.text}</span>
              </div>
            )}

            {/* <form onSubmit={handleSubmit} style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              <input
                style={input}
                type="email"
                placeholder="name@work-email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <button
                type="submit"
                disabled={isLoading}
                style={{
                  width: '100%',
                  padding: '0.65rem',
                  borderRadius: 6,
                  border: 'none',
                  background: '#ededed',
                  color: '#000',
                  fontWeight: 500,
                  fontSize: '0.875rem',
                  cursor: isLoading ? 'wait' : 'pointer',
                  opacity: isLoading ? 0.7 : 1,
                }}
              >
                {isLoading ? 'Connecting...' : 'Continue with Email'}
              </button>
            </form> */}

            {/* <div style={{ height: 1, background: '#222', width: '100%', margin: '0.85rem 0' }} /> */}

            <button type="button" disabled={isLoading} onClick={() => handleSocialClick('Google')} style={socialBtn} className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400">
              {GoogleIcon}Continue with Google
            </button>
            <button type="button" disabled={isLoading} onClick={() => handleSocialClick('GitHub')} style={socialBtn} className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400">
              {GitHubIcon}Continue with GitHub
            </button>
            {/* <button type="button" onClick={() => handleSocialClick('Apple')} style={{ ...socialBtn, marginBottom: 0 }}>
              {AppleIcon}Continue with Apple
            </button> */}

            <div style={{ marginTop: '1.25rem', fontSize: '0.875rem', color: t.textSecondary }}>
              Don't have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setIsLogin(false);
                  setMessage(null);
                }}
                style={{
                  color: t.strongFg,
                  fontWeight: 500,
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  fontSize: 'inherit',
                }}
              >
                Sign Up
              </button>
            </div>
            {Footer}
          </div>
        ) : (
          <div
            style={{
              width: '100%',
              maxWidth: 360,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
            }}
          >
            {Logo}
            <h1 style={{ fontSize: '1.35rem', fontWeight: 600, marginBottom: '0.25rem', letterSpacing: '-0.025em' }}>
              Create your account
            </h1>
            <p style={{ fontSize: '0.85rem', color: t.textSecondary, marginBottom: '0.85rem', lineHeight: 1.5 }}>
              Create a new account to get started with {brandName}.
            </p>

            {message && (
              <div
                style={{
                  width: '100%',
                  padding: '0.5rem 0.75rem',
                  borderRadius: 6,
                  fontSize: '0.8rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  marginBottom: '0.65rem',
                  background: message.type === 'success' ? t.successBg : t.errorBg,
                  color: message.type === 'success' ? t.successFg : t.errorFg,
                  border: `1px solid ${message.type === 'success' ? t.successBorder : t.errorBorder}`,
                }}
              >
                {message.type === 'success' ? (
                  <CheckCircle2 className="transition-colors" style={{ width: 14, height: 14, flexShrink: 0, color: t.iconFg }} />
                ) : (
                  <AlertCircle className="transition-colors" style={{ width: 14, height: 14, flexShrink: 0, color: t.iconFg }} />
                )}
                <span>{message.text}</span>
              </div>
            )}

            {/* <form onSubmit={handleSubmit} style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              <input
                style={input}
                type="text"
                placeholder="Full Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              <input
                style={input}
                type="email"
                placeholder="name@work-email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <button
                type="submit"
                disabled={isLoading}
                style={{
                  width: '100%',
                  padding: '0.65rem',
                  borderRadius: 6,
                  border: 'none',
                  background: '#ededed',
                  color: '#000',
                  fontWeight: 500,
                  fontSize: '0.875rem',
                  cursor: isLoading ? 'wait' : 'pointer',
                  opacity: isLoading ? 0.7 : 1,
                }}
              >
                {isLoading ? 'Creating Account...' : 'Sign Up with Email'}
              </button>
            </form> */}


            <button type="button" disabled={isLoading} onClick={() => handleSocialClick('Google')} style={socialBtn}>
              {GoogleIcon}Sign up with Google
            </button>
            {/* <div style={{ height: 1, background: '#222', width: '100%', margin: '0.85rem 0' }} /> */}
            <button type="button" disabled={isLoading} onClick={() => handleSocialClick('GitHub')} style={socialBtn}>
              {GitHubIcon}Sign up with GitHub
            </button>
            {/* <button type="button" onClick={() => handleSocialClick('Apple')} style={{ ...socialBtn, marginBottom: 0 }}>
              {AppleIcon}Sign up with Apple
            </button> */}

            <div style={{ marginTop: '1.25rem', fontSize: '0.875rem', color: t.textSecondary }}>
              Already have an account?{' '}
              <button
                onClick={() => {
                  setIsLogin(true);
                  setMessage(null);
                }}
                style={{
                  color: t.strongFg,
                  fontWeight: 500,
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  fontSize: 'inherit',
                }}
              >
                Sign In
              </button>
            </div>
            {Footer}
          </div>
        )}
      </div>
    </div>
  );
}
