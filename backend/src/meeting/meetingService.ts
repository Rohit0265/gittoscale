import crypto from 'node:crypto';
import { getSql, isNeonConfigured } from '../services/neon.js';
import {
  Meeting,
  MeetingParticipant,
  MeetingRole,
  ArchitectureState,
  MeetingChatMessage,
} from './types.js';

const PARTICIPANT_PALETTE = [
  '#4F46E5', // Indigo
  '#059669', // Emerald
  '#D97706', // Amber
  '#DC2626', // Red
  '#7C3AED', // Violet
  '#2563EB', // Blue
  '#DB2777', // Pink
  '#0891B2', // Cyan
  '#EA580C', // Orange
];

export const inMemMeetings = new Map<string, Meeting>();
export const inMemMeetingParticipants = new Map<string, MeetingParticipant[]>();
export const inMemMeetingMessages = new Map<string, MeetingChatMessage[]>();

let hasEnsuredMeetingSchema = false;

export async function ensureMeetingSchema(): Promise<void> {
  if (hasEnsuredMeetingSchema || !isNeonConfigured()) return;
  try {
    const db = getSql();
    await db`
      CREATE TABLE IF NOT EXISTS public.meetings (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        project_id TEXT,
        host_id TEXT NOT NULL,
        host_name TEXT NOT NULL,
        title TEXT NOT NULL DEFAULT 'System Architecture Design Session',
        status VARCHAR(20) NOT NULL DEFAULT 'active',
        is_locked BOOLEAN NOT NULL DEFAULT false,
        architecture_state JSONB NOT NULL DEFAULT '{"nodes": [], "edges": []}'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
        ended_at TIMESTAMPTZ
      );
    `;
    await db`
      CREATE TABLE IF NOT EXISTS public.meeting_participants (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        meeting_id UUID NOT NULL REFERENCES public.meetings(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL,
        user_name TEXT NOT NULL,
        user_avatar TEXT,
        role VARCHAR(20) NOT NULL DEFAULT 'editor',
        joined_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
        last_seen_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
        UNIQUE(meeting_id, user_id)
      );
    `;
    await db`CREATE INDEX IF NOT EXISTS idx_meetings_status ON public.meetings (status);`;
    await db`CREATE INDEX IF NOT EXISTS idx_meeting_participants_meeting ON public.meeting_participants (meeting_id);`;
    await db`
      CREATE TABLE IF NOT EXISTS public.meeting_messages (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        meeting_id UUID NOT NULL REFERENCES public.meetings(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL,
        user_name TEXT NOT NULL,
        user_avatar TEXT,
        content TEXT NOT NULL,
        message_type VARCHAR(20) NOT NULL DEFAULT 'chat',
        created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
      );
    `;
    await db`CREATE INDEX IF NOT EXISTS idx_meeting_messages_meeting ON public.meeting_messages (meeting_id, created_at ASC);`;
    await db`ALTER TABLE public.meeting_participants ADD COLUMN IF NOT EXISTS left_at TIMESTAMPTZ;`;
    await db`
      CREATE TABLE IF NOT EXISTS public.yjs_updates (
        id BIGSERIAL PRIMARY KEY,
        meeting_id UUID NOT NULL REFERENCES public.meetings(id) ON DELETE CASCADE,
        update_data BYTEA NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
      );
    `;
    await db`CREATE INDEX IF NOT EXISTS idx_yjs_updates_meeting_id ON public.yjs_updates (meeting_id, id ASC);`;
    await db`
      CREATE TABLE IF NOT EXISTS public.yjs_snapshots (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        meeting_id UUID NOT NULL REFERENCES public.meetings(id) ON DELETE CASCADE,
        snapshot_data BYTEA NOT NULL,
        last_update_id BIGINT NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
      );
    `;
    await db`CREATE INDEX IF NOT EXISTS idx_yjs_snapshots_meeting_created ON public.yjs_snapshots (meeting_id, created_at DESC);`;
    hasEnsuredMeetingSchema = true;
  } catch (err: any) {
    console.warn('[Meeting Schema] Auto-migration check warning:', err?.message || err);
  }
}

export function assignColor(index: number): string {
  return PARTICIPANT_PALETTE[index % PARTICIPANT_PALETTE.length];
}

/**
 * Creates a collaborative meeting initialized with an architecture.
 */
export async function createMeeting(
  hostUser: { id: string; fullName: string; avatarUrl?: string },
  projectId?: string | null,
  title?: string,
  initialArchitecture?: ArchitectureState
): Promise<Meeting> {
  await ensureMeetingSchema();
  const meetingId = crypto.randomUUID();
  const now = new Date().toISOString();
  const safeTitle = (title || 'System Architecture Design Session').trim().slice(0, 100);
  const safeArchitecture: ArchitectureState = {
    nodes: Array.isArray(initialArchitecture?.nodes) ? initialArchitecture.nodes : [],
    edges: Array.isArray(initialArchitecture?.edges) ? initialArchitecture.edges : [],
  };

  const meeting: Meeting = {
    id: meetingId,
    project_id: projectId || null,
    host_id: hostUser.id,
    host_name: hostUser.fullName,
    title: safeTitle,
    status: 'active',
    is_locked: false,
    architecture_state: safeArchitecture,
    created_at: now,
    updated_at: now,
    ended_at: null,
  };

  const hostParticipant: MeetingParticipant = {
    id: crypto.randomUUID(),
    meeting_id: meetingId,
    user_id: hostUser.id,
    user_name: hostUser.fullName,
    user_avatar: hostUser.avatarUrl || null,
    role: 'host',
    joined_at: now,
    last_seen_at: now,
    color: assignColor(0),
    is_online: true,
  };

  if (isNeonConfigured()) {
    try {
      const db = getSql();
      await db`
        INSERT INTO public.meetings (
          id, project_id, host_id, host_name, title, status, is_locked, architecture_state, created_at, updated_at
        ) VALUES (
          ${meeting.id}, ${meeting.project_id}, ${meeting.host_id}, ${meeting.host_name},
          ${meeting.title}, ${meeting.status}, ${meeting.is_locked},
          ${JSON.stringify(meeting.architecture_state)}, ${meeting.created_at}, ${meeting.updated_at}
        );
      `;
      await db`
        INSERT INTO public.meeting_participants (
          id, meeting_id, user_id, user_name, user_avatar, role, joined_at, last_seen_at
        ) VALUES (
          ${hostParticipant.id}, ${hostParticipant.meeting_id}, ${hostParticipant.user_id},
          ${hostParticipant.user_name}, ${hostParticipant.user_avatar}, ${hostParticipant.role},
          ${hostParticipant.joined_at}, ${hostParticipant.last_seen_at}
        );
      `;
    } catch (err: any) {
      console.error('[Meeting] DB persist warning, keeping in memory:', err?.message || err);
    }
  }

  inMemMeetings.set(meetingId, meeting);
  inMemMeetingParticipants.set(meetingId, [hostParticipant]);

  return meeting;
}

/**
 * Gets a meeting by ID.
 */
export async function getMeetingById(meetingId: string): Promise<Meeting | null> {
  const cached = inMemMeetings.get(meetingId);
  if (cached) return cached;

  if (isNeonConfigured()) {
    try {
      await ensureMeetingSchema();
      const db = getSql();
      const rows = await db`
        SELECT * FROM public.meetings WHERE id = ${meetingId} LIMIT 1;
      `;
      if (rows && rows.length > 0) {
        const row = rows[0];
        const meeting: Meeting = {
          id: row.id,
          project_id: row.project_id,
          host_id: row.host_id,
          host_name: row.host_name,
          title: row.title,
          status: row.status,
          is_locked: Boolean(row.is_locked),
          architecture_state: typeof row.architecture_state === 'string'
            ? JSON.parse(row.architecture_state)
            : (row.architecture_state || { nodes: [], edges: [] }),
          created_at: row.created_at,
          updated_at: row.updated_at,
          ended_at: row.ended_at,
        };
        inMemMeetings.set(meetingId, meeting);

        // Also hydrate inMemMeetingParticipants from Neon DB if not present
        if (!inMemMeetingParticipants.has(meetingId)) {
          const partRows = await db`
            SELECT * FROM public.meeting_participants
            WHERE meeting_id = ${meetingId}
            ORDER BY joined_at ASC;
          `;
          if (partRows && partRows.length > 0) {
            inMemMeetingParticipants.set(
              meetingId,
              partRows.map((p: any) => ({
                id: p.id,
                meeting_id: p.meeting_id,
                user_id: p.user_id,
                user_name: p.user_name,
                user_avatar: p.user_avatar || null,
                role: p.role,
                color: p.color || '#6366F1',
                joined_at: p.joined_at,
                last_seen_at: p.last_seen_at,
              }))
            );
          }
        }

        return meeting;
      }
    } catch (err: any) {
      console.warn('[Meeting] DB fetch warning:', err?.message || err);
    }
  }

  return null;
}

/**
 * Adds or reconnects a participant in a meeting.
 */
export async function joinMeeting(
  meetingId: string,
  user: { id: string; fullName: string; avatarUrl?: string }
): Promise<{ meeting: Meeting; participant: MeetingParticipant; participants: MeetingParticipant[] }> {
  const meeting = await getMeetingById(meetingId);
  if (!meeting) {
    throw new Error('Meeting not found.');
  }

  if (meeting.status === 'ended') {
    throw new Error('This meeting has already ended.');
  }

  const isHost = meeting.host_id === user.id;
  const now = new Date().toISOString();
  let list = inMemMeetingParticipants.get(meetingId) || [];
  let participant = list.find((p) => p.user_id === user.id);

  if (participant) {
    participant.user_name = user.fullName;
    participant.user_avatar = user.avatarUrl || participant.user_avatar;
    participant.last_seen_at = now;
    participant.is_online = true;
    if (isHost) participant.role = 'host';
  } else {
    participant = {
      id: crypto.randomUUID(),
      meeting_id: meetingId,
      user_id: user.id,
      user_name: user.fullName,
      user_avatar: user.avatarUrl || null,
      role: isHost ? 'host' : 'editor', // Default non-host to editor
      joined_at: now,
      last_seen_at: now,
      color: assignColor(list.length),
      is_online: true,
    };
    list.push(participant);
    inMemMeetingParticipants.set(meetingId, list);
  }

  if (isNeonConfigured()) {
    try {
      const db = getSql();
      await db`
        INSERT INTO public.meeting_participants (
          id, meeting_id, user_id, user_name, user_avatar, role, joined_at, last_seen_at
        ) VALUES (
          ${participant.id}, ${participant.meeting_id}, ${participant.user_id},
          ${participant.user_name}, ${participant.user_avatar}, ${participant.role},
          ${participant.joined_at}, ${participant.last_seen_at}
        )
        ON CONFLICT (meeting_id, user_id) DO UPDATE SET
          user_name = EXCLUDED.user_name,
          user_avatar = EXCLUDED.user_avatar,
          last_seen_at = EXCLUDED.last_seen_at,
          left_at = NULL;
      `;
    } catch (err: any) {
      console.warn('[Meeting] DB participant persist warning:', err?.message || err);
    }
  }

  return { meeting, participant, participants: list };
}

/**
 * Records when a participant leaves a meeting (`left_at`).
 */
export async function markParticipantLeft(meetingId: string, userId: string): Promise<void> {
  if (!isNeonConfigured()) return;
  try {
    const db = getSql();
    await db`
      UPDATE public.meeting_participants
      SET left_at = timezone('utc'::text, now()),
          last_seen_at = timezone('utc'::text, now())
      WHERE meeting_id = ${meetingId} AND user_id = ${userId};
    `;
  } catch (err: any) {
    console.warn('[Meeting] markParticipantLeft warning:', err?.message || err);
  }
}

/**
 * Saves an incremental Yjs binary update or compacted snapshot to PostgreSQL.
 */
export async function saveYjsSnapshot(meetingId: string, snapshotData: Uint8Array): Promise<void> {
  if (!isNeonConfigured() || !snapshotData || snapshotData.length === 0) return;
  try {
    await ensureMeetingSchema();
    const db = getSql();
    const buf = Buffer.from(snapshotData);
    await db`
      INSERT INTO public.yjs_snapshots (meeting_id, snapshot_data, last_update_id)
      VALUES (${meetingId}, ${buf}, 0);
    `;
  } catch (err: any) {
    console.warn('[Meeting Yjs] Snapshot save warning:', err?.message || err);
  }
}

/**
 * Loads the latest persisted Yjs binary snapshot for a meeting, if any.
 */
export async function loadYjsSnapshot(meetingId: string): Promise<Uint8Array | null> {
  if (!isNeonConfigured()) return null;
  try {
    await ensureMeetingSchema();
    const db = getSql();
    const rows = await db`
      SELECT snapshot_data FROM public.yjs_snapshots
      WHERE meeting_id = ${meetingId}
      ORDER BY created_at DESC
      LIMIT 1;
    `;
    if (rows && rows.length > 0 && rows[0].snapshot_data) {
      return new Uint8Array(rows[0].snapshot_data);
    }
  } catch (err: any) {
    console.warn('[Meeting Yjs] Snapshot load warning:', err?.message || err);
  }
  return null;
}

/**
 * Gets all participants for a meeting.
 */
export async function getParticipants(meetingId: string): Promise<MeetingParticipant[]> {
  const cached = inMemMeetingParticipants.get(meetingId);
  if (cached && cached.length > 0) return cached;

  if (isNeonConfigured()) {
    try {
      await ensureMeetingSchema();
      const db = getSql();
      const rows = await db`
        SELECT * FROM public.meeting_participants WHERE meeting_id = ${meetingId} ORDER BY joined_at ASC;
      `;
      const list: MeetingParticipant[] = rows.map((r, i) => ({
        id: r.id,
        meeting_id: r.meeting_id,
        user_id: r.user_id,
        user_name: r.user_name,
        user_avatar: r.user_avatar,
        role: r.role as MeetingRole,
        joined_at: r.joined_at,
        last_seen_at: r.last_seen_at,
        color: assignColor(i),
        is_online: true,
      }));
      inMemMeetingParticipants.set(meetingId, list);
      return list;
    } catch (err: any) {
      console.warn('[Meeting] DB participants fetch warning:', err?.message || err);
    }
  }

  return [];
}

/**
 * Host changes a participant's role (Editor <-> Viewer).
 */
export async function setParticipantRole(
  meetingId: string,
  hostUserId: string,
  targetUserId: string,
  newRole: MeetingRole
): Promise<MeetingParticipant> {
  const meeting = await getMeetingById(meetingId);
  if (!meeting) throw new Error('Meeting not found');

  const list = inMemMeetingParticipants.get(meetingId) || [];
  const caller = list.find((p) => p.user_id === hostUserId);
  const isCallerHost = meeting.host_id === hostUserId || caller?.role === 'host';
  if (!isCallerHost) {
    throw new Error('Only the meeting host can change participant roles.');
  }

  const target = list.find((p) => p.user_id === targetUserId);
  if (!target) throw new Error('Participant not found');

  target.role = newRole;

  if (isNeonConfigured()) {
    try {
      const db = getSql();
      await db`
        UPDATE public.meeting_participants
        SET role = ${target.role}
        WHERE meeting_id = ${meetingId} AND user_id = ${targetUserId};
      `;
    } catch (err: any) {
      console.warn('[Meeting] DB role update warning:', err?.message || err);
    }
  }

  return target;
}

/**
 * Host removes a participant.
 */
export async function removeParticipant(
  meetingId: string,
  hostUserId: string,
  targetUserId: string
): Promise<void> {
  const meeting = await getMeetingById(meetingId);
  if (!meeting) throw new Error('Meeting not found');

  const list = inMemMeetingParticipants.get(meetingId) || [];
  const caller = list.find((p) => p.user_id === hostUserId);
  const isCallerHost = meeting.host_id === hostUserId || caller?.role === 'host';
  if (!isCallerHost) {
    throw new Error('Only the meeting host can remove participants.');
  }
  if (targetUserId === hostUserId) {
    throw new Error('The host cannot be removed from their own meeting.');
  }

  inMemMeetingParticipants.set(
    meetingId,
    list.filter((p) => p.user_id !== targetUserId)
  );

  if (isNeonConfigured()) {
    try {
      const db = getSql();
      await db`
        DELETE FROM public.meeting_participants
        WHERE meeting_id = ${meetingId} AND user_id = ${targetUserId};
      `;
    } catch (err: any) {
      console.warn('[Meeting] DB delete participant warning:', err?.message || err);
    }
  }
}

/**
 * Automatically transfers host role to the earliest joined participant
 * when the current host leaves or disconnects from the room.
 */
export async function transferHostToNextParticipant(
  meetingId: string,
  currentHostUserId: string,
  candidateUserIds?: string[]
): Promise<{ newHost: MeetingParticipant | null; meeting: Meeting | null }> {
  const meeting = await getMeetingById(meetingId);
  if (!meeting || meeting.status === 'ended') {
    return { newHost: null, meeting: null };
  }

  const participants = inMemMeetingParticipants.get(meetingId) || [];
  // Filter eligible participants (exclude the leaving host, and match online candidateUserIds if provided)
  const eligible = participants.filter((p) => {
    if (p.user_id === currentHostUserId) return false;
    if (candidateUserIds && candidateUserIds.length > 0) {
      return candidateUserIds.includes(p.user_id);
    }
    return true;
  });

  if (eligible.length === 0) {
    return { newHost: null, meeting };
  }

  // Sort by joined_at ascending (first one who joined the room)
  eligible.sort((a, b) => new Date(a.joined_at).getTime() - new Date(b.joined_at).getTime());

  const newHost = eligible[0];
  newHost.role = 'host';

  // Demote previous host in participant list if present
  const prevHost = participants.find((p) => p.user_id === currentHostUserId);
  if (prevHost) {
    prevHost.role = 'editor';
  }

  // Update meeting host
  const now = new Date().toISOString();
  meeting.host_id = newHost.user_id;
  meeting.host_name = newHost.user_name;
  meeting.updated_at = now;

  if (isNeonConfigured()) {
    try {
      const db = getSql();
      await db`
        UPDATE public.meetings
        SET host_id = ${newHost.user_id},
            host_name = ${newHost.user_name},
            updated_at = ${now}
        WHERE id = ${meetingId};
      `;
      await db`
        UPDATE public.meeting_participants
        SET role = 'host', last_seen_at = ${now}
        WHERE meeting_id = ${meetingId} AND user_id = ${newHost.user_id};
      `;
      if (prevHost) {
        await db`
          UPDATE public.meeting_participants
          SET role = 'editor'
          WHERE meeting_id = ${meetingId} AND user_id = ${currentHostUserId};
        `;
      }
    } catch (err: any) {
      console.warn('[Meeting] DB host transfer warning:', err?.message || err);
    }
  }

  return { newHost, meeting };
}

/**
 * Host locks or unlocks the architecture.
 */
export async function toggleMeetingLock(
  meetingId: string,
  hostUserId: string,
  isLocked: boolean
): Promise<Meeting> {
  const meeting = await getMeetingById(meetingId);
  if (!meeting) throw new Error('Meeting not found');

  const list = inMemMeetingParticipants.get(meetingId) || [];
  const caller = list.find((p) => p.user_id === hostUserId);
  const isCallerHost = meeting.host_id === hostUserId || caller?.role === 'host';
  if (!isCallerHost) {
    throw new Error('Only the meeting host can lock or unlock the architecture.');
  }

  meeting.is_locked = isLocked;
  meeting.updated_at = new Date().toISOString();

  if (isNeonConfigured()) {
    try {
      const db = getSql();
      await db`
        UPDATE public.meetings
        SET is_locked = ${isLocked}, updated_at = ${meeting.updated_at}
        WHERE id = ${meetingId};
      `;
    } catch (err: any) {
      console.warn('[Meeting] DB toggle lock warning:', err?.message || err);
    }
  }

  return meeting;
}

/**
 * Saves current architecture state to database.
 */
export async function saveArchitectureState(
  meetingId: string,
  architectureState: ArchitectureState
): Promise<void> {
  const meeting = await getMeetingById(meetingId);
  if (!meeting) return;

  meeting.architecture_state = {
    nodes: Array.isArray(architectureState.nodes) ? architectureState.nodes : [],
    edges: Array.isArray(architectureState.edges) ? architectureState.edges : [],
  };
  meeting.updated_at = new Date().toISOString();

  if (isNeonConfigured()) {
    try {
      const db = getSql();
      await db`
        UPDATE public.meetings
        SET architecture_state = ${JSON.stringify(meeting.architecture_state)},
            updated_at = ${meeting.updated_at}
        WHERE id = ${meetingId};
      `;
    } catch (err: any) {
      console.warn('[Meeting] DB save architecture warning:', err?.message || err);
    }
  }
}

/**
 * Ends a meeting (Host only).
 */
export async function endMeeting(meetingId: string, hostUserId: string): Promise<Meeting> {
  const meeting = await getMeetingById(meetingId);
  if (!meeting) throw new Error('Meeting not found');

  const list = inMemMeetingParticipants.get(meetingId) || [];
  const caller = list.find((p) => p.user_id === hostUserId);
  const isCallerHost = meeting.host_id === hostUserId || caller?.role === 'host';
  if (!isCallerHost) {
    throw new Error('Only the meeting host can end the meeting.');
  }

  const now = new Date().toISOString();
  meeting.status = 'ended';
  meeting.ended_at = now;
  meeting.updated_at = now;

  if (isNeonConfigured()) {
    try {
      const db = getSql();
      await db`
        UPDATE public.meetings
        SET status = 'ended', ended_at = ${now}, updated_at = ${now}
        WHERE id = ${meetingId};
      `;
    } catch (err: any) {
      console.warn('[Meeting] DB end meeting warning:', err?.message || err);
    }
  }

  return meeting;
}

const MAX_MESSAGES_PER_MEETING = 500;

/**
 * Persists a meeting chat message (memory + Neon when available).
 */
export async function saveMeetingMessage(
  meetingId: string,
  user: { id: string; fullName: string; avatarUrl?: string },
  content: string,
  messageType: MeetingChatMessage['message_type'] = 'chat'
): Promise<MeetingChatMessage> {
  const safeContent = String(content || '').trim().slice(0, 4000);
  if (!safeContent) {
    throw new Error('Message content is required.');
  }

  const message: MeetingChatMessage = {
    id: crypto.randomUUID(),
    meeting_id: meetingId,
    user_id: user.id,
    user_name: user.fullName || 'Participant',
    user_avatar: user.avatarUrl || null,
    content: safeContent,
    message_type: messageType,
    created_at: new Date().toISOString(),
  };

  const list = inMemMeetingMessages.get(meetingId) || [];
  list.push(message);
  inMemMeetingMessages.set(meetingId, list.slice(-MAX_MESSAGES_PER_MEETING));

  if (isNeonConfigured()) {
    try {
      const db = getSql();
      await db`
        INSERT INTO public.meeting_messages (
          id, meeting_id, user_id, user_name, user_avatar, content, message_type, created_at
        ) VALUES (
          ${message.id}, ${message.meeting_id}, ${message.user_id}, ${message.user_name},
          ${message.user_avatar}, ${message.content}, ${message.message_type}, ${message.created_at}
        );
      `;
    } catch (err: any) {
      console.warn('[Meeting] DB message persist warning:', err?.message || err);
    }
  }

  return message;
}

/**
 * Retrieves recent messages for a meeting (memory cache or Neon).
 */
export async function getMeetingMessages(
  meetingId: string,
  limit = 200
): Promise<MeetingChatMessage[]> {
  const cached = inMemMeetingMessages.get(meetingId);
  if (cached && cached.length > 0) {
    return cached.slice(-limit);
  }

  if (isNeonConfigured()) {
    try {
      await ensureMeetingSchema();
      const db = getSql();
      const rows = await db`
        SELECT * FROM public.meeting_messages
        WHERE meeting_id = ${meetingId}
        ORDER BY created_at ASC
        LIMIT ${limit};
      `;
      const messages: MeetingChatMessage[] = rows.map((r) => ({
        id: r.id,
        meeting_id: r.meeting_id,
        user_id: r.user_id,
        user_name: r.user_name,
        user_avatar: r.user_avatar || null,
        content: r.content,
        message_type: (r.message_type || 'chat') as MeetingChatMessage['message_type'],
        created_at: r.created_at,
      }));
      inMemMeetingMessages.set(meetingId, messages);
      return messages;
    } catch (err: any) {
      console.warn('[Meeting] DB messages fetch warning:', err?.message || err);
    }
  }

  return [];
}

/**
 * Retrieves meetings associated with a user (as host or participant).
 */
export async function getUserMeetings(userId: string): Promise<Meeting[]> {
  if (isNeonConfigured()) {
    try {
      await ensureMeetingSchema();
      const db = getSql();
      const rows = await db`
        SELECT DISTINCT m.*
        FROM public.meetings m
        LEFT JOIN public.meeting_participants p ON m.id = p.meeting_id
        WHERE m.host_id = ${userId} OR p.user_id = ${userId}
        ORDER BY m.updated_at DESC
        LIMIT 50;
      `;
      if (rows && rows.length > 0) {
        return rows.map((row: any) => ({
          id: row.id,
          project_id: row.project_id,
          host_id: row.host_id,
          host_name: row.host_name,
          title: row.title,
          status: row.status,
          is_locked: Boolean(row.is_locked),
          architecture_state:
            typeof row.architecture_state === 'string'
              ? JSON.parse(row.architecture_state)
              : row.architecture_state || { nodes: [], edges: [] },
          created_at: row.created_at,
          updated_at: row.updated_at,
          ended_at: row.ended_at,
        }));
      }
    } catch (err: any) {
      console.warn('[Meeting] DB user meetings fetch warning:', err?.message || err);
    }
  }

  // In-memory fallback
  const list: Meeting[] = [];
  for (const meeting of inMemMeetings.values()) {
    const participants = inMemMeetingParticipants.get(meeting.id) || [];
    if (meeting.host_id === userId || participants.some((p) => p.user_id === userId)) {
      list.push(meeting);
    }
  }

  return list.sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
}

/**
 * Deletes a meeting for a user (host-only or cleanup).
 */
export async function deleteMeetingForUser(meetingId: string, userId: string): Promise<boolean> {
  if (isNeonConfigured()) {
    try {
      await ensureMeetingSchema();
      const db = getSql();
      await db`
        DELETE FROM public.meetings
        WHERE id = ${meetingId} AND host_id = ${userId};
      `;
    } catch (err: any) {
      console.warn('[Meeting] DB delete meeting warning:', err?.message || err);
    }
  }

  inMemMeetings.delete(meetingId);
  inMemMeetingParticipants.delete(meetingId);
  inMemMeetingMessages.delete(meetingId);
  return true;
}

