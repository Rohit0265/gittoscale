import { io, Socket } from 'socket.io-client';
import * as Y from 'yjs';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../../services/supabase';
import { meetingApi } from './meetingApi';
import {
  Meeting,
  MeetingParticipant,
  MeetingRole,
  ParticipantPresence,
  MeetingChatMessage,
  RemoteCursor,
  YjsSyncStatus,
} from '../types';

const PRESENCE_COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4'];
function pickPresenceColor(userId: string): string {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  }
  return PRESENCE_COLORS[hash % PRESENCE_COLORS.length];
}

export interface YjsMeetingCallbacks {
  onArchitectureChange?: (nodes: any[], edges: any[]) => void;
  onSyncStatusChange?: (status: YjsSyncStatus) => void;
  onMeetingStateLoaded?: (meeting: Meeting, role: MeetingRole, isLocked: boolean) => void;
  onMeetingUpdated?: (meeting: Meeting) => void;
  onParticipantsChange?: (participants: MeetingParticipant[]) => void;
  onPresencesChange?: (presences: ParticipantPresence[]) => void;
  onRemoteCursorsChange?: (cursors: RemoteCursor[]) => void;
  onChatHistoryInitial?: (messages: MeetingChatMessage[]) => void;
  onChatMessage?: (msg: MeetingChatMessage) => void;
  onRoleChanged?: (newRole: MeetingRole) => void;
  onLockChanged?: (isLocked: boolean) => void;
  onMeetingEnded?: (reason?: string) => void;
  onError?: (error: string) => void;
}

function normalizeChatMessage(raw: any): MeetingChatMessage {
  if (!raw) {
    return {
      id: String(Date.now()),
      meetingId: '',
      senderId: '',
      senderName: 'Participant',
      senderAvatar: null,
      text: '',
      type: 'chat',
      timestamp: new Date().toISOString(),
    };
  }
  return {
    id: String(raw.id || Date.now() + Math.random()),
    meetingId: String(raw.meetingId || raw.meeting_id || ''),
    senderId: String(raw.senderId || raw.user_id || ''),
    senderName: String(raw.senderName || raw.user_name || 'Participant'),
    senderAvatar: raw.senderAvatar || raw.user_avatar || null,
    text: String(raw.text ?? raw.content ?? ''),
    type: (raw.type || raw.message_type || 'chat') as 'chat' | 'system' | 'ai',
    timestamp: String(raw.timestamp || raw.created_at || new Date().toISOString()),
    meeting_id: String(raw.meetingId || raw.meeting_id || ''),
    user_id: String(raw.senderId || raw.user_id || ''),
    user_name: String(raw.senderName || raw.user_name || 'Participant'),
    user_avatar: raw.senderAvatar || raw.user_avatar || null,
    content: String(raw.text ?? raw.content ?? ''),
    message_type: (raw.type || raw.message_type || 'chat') as 'chat' | 'system' | 'ai',
    created_at: String(raw.timestamp || raw.created_at || new Date().toISOString()),
  };
}

export class YjsMeetingManager {
  private socket: Socket | null = null;
  private realtimeChannel: RealtimeChannel | null = null;
  private authToken: string | null = null;
  private myColor = '#10b981';
  private snapshotSaveTimer: any = null;
  private lastPresenceState: { cursor: { x: number; y: number } | null; isEditing: boolean; selectedNodeId?: string | null } = {
    cursor: null,
    isEditing: false,
    selectedNodeId: null,
  };
  private doc: Y.Doc;
  private nodesMap: Y.Map<any>;
  private edgesMap: Y.Map<any>;
  private meetingId: string | null = null;
  private currentRole: MeetingRole = 'viewer';
  private isLocked: boolean = false;
  private user: { id: string; fullName: string; avatarUrl?: string } | null = null;
  private callbacks: YjsMeetingCallbacks = {};
  private activeCursors = new Map<string, RemoteCursor>();
  private cursorThrottleTimer: any = null;
  private isDestroyed = false;

  constructor(callbacks: YjsMeetingCallbacks = {}) {
    this.callbacks = callbacks;
    this.doc = new Y.Doc();
    this.nodesMap = this.doc.getMap('nodes');
    this.edgesMap = this.doc.getMap('edges');

    // Subscribe to Yjs document updates
    this.setupDocObservers();
  }

  public setCallbacks(callbacks: YjsMeetingCallbacks) {
    this.callbacks = { ...this.callbacks, ...callbacks };
  }

  private setupDocObservers() {
    // When the maps change (either locally or remotely), emit the new nodes & edges
    const triggerChange = () => {
      if (this.isDestroyed) return;
      const nodes = Array.from(this.nodesMap.values());
      const edges = Array.from(this.edgesMap.values());
      this.callbacks.onArchitectureChange?.(nodes, edges);
    };

    this.nodesMap.observe(() => triggerChange());
    this.edgesMap.observe(() => triggerChange());

    // When the doc is updated locally, broadcast update via Socket.IO or Supabase Realtime
    this.doc.on('update', (update: Uint8Array, origin: any) => {
      if (origin === 'remote') return; // Do not loop remote updates back!

      const base64Update = this.uint8ArrayToBase64(update);

      if (this.socket && this.socket.connected) {
        this.socket.emit('yjs-update', { update: base64Update });
        this.callbacks.onSyncStatusChange?.('syncing');
        setTimeout(() => {
          if (!this.isDestroyed) this.callbacks.onSyncStatusChange?.('synced');
        }, 300);
        return;
      }

      if (this.realtimeChannel && this.meetingId && this.user) {
        this.callbacks.onSyncStatusChange?.('syncing');
        void this.realtimeChannel.send({
          type: 'broadcast',
          event: 'yjs-update',
          payload: { update: base64Update, senderId: this.user.id },
        });
        this.scheduleSnapshotPersist();
        setTimeout(() => {
          if (!this.isDestroyed) this.callbacks.onSyncStatusChange?.('synced');
        }, 250);
      }
    });
  }

  private scheduleSnapshotPersist() {
    if (!this.meetingId || !this.authToken || !this.canEdit()) return;
    if (this.snapshotSaveTimer) clearTimeout(this.snapshotSaveTimer);
    const meetingId = this.meetingId;
    const token = this.authToken;
    this.snapshotSaveTimer = setTimeout(() => {
      this.snapshotSaveTimer = null;
      if (this.isDestroyed) return;
      const nodes = Array.from(this.nodesMap.values());
      const edges = Array.from(this.edgesMap.values());
      meetingApi.saveSnapshot(meetingId, { nodes, edges }, token).catch((err) => {
        console.warn('[YjsMeetingManager] Failed to persist snapshot:', err?.message || err);
      });
    }, 800);
  }

  public connect(
    meetingId: string,
    user: { id: string; fullName: string; avatarUrl?: string },
    opts?: { token?: string | null }
  ) {
    this.meetingId = meetingId;
    this.user = user;
    this.authToken = opts?.token || null;
    this.myColor = pickPresenceColor(user.id);
    this.isDestroyed = false;

    this.callbacks.onSyncStatusChange?.('connecting');

    const explicitBackendUrl = (import.meta.env.VITE_BACKEND_URL || '').trim();
    const isLocalhost =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

    // On Vercel / serverless deployments without a dedicated persistent backend URL,
    // use Supabase Realtime (Broadcast + Presence) so wss:// never sleeps or fails.
    if (isSupabaseConfigured && !explicitBackendUrl && !isLocalhost) {
      void this.connectSupabaseRealtime(meetingId, user, opts?.token || '');
      return;
    }

    const backendUrl = (
      explicitBackendUrl ||
      import.meta.env.VITE_API_URL ||
      window.location.origin
    ).replace(/\/+$/, '');

    const targetUrl = backendUrl.replace(/\/api$/, '');

    this.socket = io(targetUrl, {
      // Install every meeting listener before opening the transport. With the
      // default autoConnect behavior a fast connection can fire `connect`
      // before the join handler is registered, leaving this client connected
      // to Socket.IO but never joined to the meeting room.
      autoConnect: false,
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      timeout: 10000,
      auth: {
        token: opts?.token || undefined,
      },
    });

    this.socket.on('connect', () => {
      // A live transport is not enough: wait for init-meeting-state before
      // reporting the room as synchronized.
      this.callbacks.onSyncStatusChange?.('connecting');
      // Join meeting
      this.socket?.emit('join-meeting', {
        meetingId,
        user: {
          id: user.id,
          fullName: user.fullName,
          avatarUrl: user.avatarUrl,
        },
      });
    });

    this.socket.on('disconnect', () => {
      this.callbacks.onSyncStatusChange?.('disconnected');
    });

    this.socket.on('connect_error', (err) => {
      console.warn('[YjsMeetingManager] Socket connection error:', err);
      this.callbacks.onSyncStatusChange?.('error');
    });

    // 1. Initial State from backend Y.Doc
    this.socket.on(
      'init-meeting-state',
      (payload: {
        meeting: Meeting;
        role: MeetingRole;
        color: string;
        isLocked: boolean;
        participants: MeetingParticipant[];
        presences: ParticipantPresence[];
        messages: MeetingChatMessage[];
        yjsUpdate: string;
      }) => {
        this.currentRole = payload.role;
        this.isLocked = payload.isLocked;

        // Apply initial base64 Yjs update
        if (payload.yjsUpdate) {
          try {
            const updateBytes = this.base64ToUint8Array(payload.yjsUpdate);
            Y.applyUpdate(this.doc, updateBytes, 'remote');
          } catch (e) {
            console.error('[YjsMeetingManager] Error applying initial Yjs update:', e);
          }
        }

        this.callbacks.onMeetingStateLoaded?.(payload.meeting, payload.role, payload.isLocked);
        this.callbacks.onParticipantsChange?.(payload.participants);
        this.callbacks.onPresencesChange?.(payload.presences);
        if (Array.isArray(payload.messages)) {
          this.callbacks.onChatHistoryInitial?.(payload.messages.map(normalizeChatMessage));
        }
        this.callbacks.onSyncStatusChange?.('synced');
      }
    );

    // 2. Remote Yjs Document Update from another editor/host
    this.socket.on('yjs-update', (payload: { update: string }) => {
      if (!payload?.update) return;
      try {
        const updateBytes = this.base64ToUint8Array(payload.update);
        Y.applyUpdate(this.doc, updateBytes, 'remote');
        this.callbacks.onSyncStatusChange?.('synced');
      } catch (err) {
        console.error('[YjsMeetingManager] Failed to apply remote Yjs update:', err);
      }
    });

    // 3. Awareness / presence updates (cursors, editing indicators)
    this.socket.on('presence-updated', (payload: { presences: ParticipantPresence[] }) => {
      const presences = payload?.presences || [];
      this.callbacks.onPresencesChange?.(presences);

      // Derive live cursors from presence (only entries with a cursor position and non-viewer role)
      const nextCursors: RemoteCursor[] = [];
      for (const p of presences) {
        if (p.userId !== this.user?.id && p.cursor && p.role !== 'viewer') {
          nextCursors.push({
            userId: p.userId,
            userName: p.userName,
            color: p.color,
            x: p.cursor.x,
            y: p.cursor.y,
            role: p.role,
          });
        }
      }
      this.activeCursors = new Map(nextCursors.map((c) => [c.userId, c]));
      this.callbacks.onRemoteCursorsChange?.(nextCursors);
    });

    // Legacy remote-cursor coalescing (kept for backward compatibility / no-op)
    this.socket.on(
      'remote-cursor',
      (data: { userId: string; userName: string; color: string; x: number; y: number }) => {
        if (!data || data.userId === this.user?.id) return;
        this.activeCursors.set(data.userId, {
          userId: data.userId,
          userName: data.userName,
          color: data.color,
          x: data.x,
          y: data.y,
        });
        this.callbacks.onRemoteCursorsChange?.(Array.from(this.activeCursors.values()));
      }
    );

    // 4. Participant joined / left
    this.socket.on(
      'participant-joined',
      (payload: { participant: MeetingParticipant; participants: MeetingParticipant[]; presences: ParticipantPresence[] }) => {
        this.callbacks.onParticipantsChange?.(payload.participants);
        this.callbacks.onPresencesChange?.(payload.presences);
      }
    );

    this.socket.on(
      'participant-left',
      (payload: { userId: string; participants?: MeetingParticipant[]; presences?: ParticipantPresence[] }) => {
        this.activeCursors.delete(payload.userId);
        this.callbacks.onRemoteCursorsChange?.(Array.from(this.activeCursors.values()));
        if (Array.isArray(payload.participants)) {
          this.callbacks.onParticipantsChange?.(payload.participants);
        }
        if (Array.isArray(payload.presences)) {
          this.callbacks.onPresencesChange?.(payload.presences);
        }
      }
    );

    // 5. Role updated (host changed someone's role)
    this.socket.on('role-updated', (payload: { userId: string; role: MeetingRole; participants: MeetingParticipant[] }) => {
      if (payload.userId === this.user?.id) {
        this.currentRole = payload.role;
        this.callbacks.onRoleChanged?.(payload.role);
      }
      if (payload.role === 'viewer') {
        this.activeCursors.delete(payload.userId);
        this.callbacks.onRemoteCursorsChange?.(Array.from(this.activeCursors.values()));
      }
      if (Array.isArray(payload.participants)) {
        this.callbacks.onParticipantsChange?.(payload.participants);
      }
    });

    // 5b. Host transferred (previous host left, earliest participant becomes host)
    this.socket.on(
      'host-transferred',
      (payload: {
        newHostId: string;
        newHostName: string;
        previousHostId: string;
        meeting?: Meeting;
        participants?: MeetingParticipant[];
        presences?: ParticipantPresence[];
      }) => {
        if (payload.newHostId === this.user?.id) {
          this.currentRole = 'host';
          this.callbacks.onRoleChanged?.('host');
        }
        if (Array.isArray(payload.participants)) {
          this.callbacks.onParticipantsChange?.(payload.participants);
        }
        if (Array.isArray(payload.presences)) {
          this.callbacks.onPresencesChange?.(payload.presences);
        }
        if (payload.meeting) {
          this.callbacks.onMeetingUpdated?.(payload.meeting);
        }
      }
    );

    // 6. Lock state updated
    this.socket.on('lock-updated', (payload: { isLocked: boolean }) => {
      this.isLocked = payload.isLocked;
      this.callbacks.onLockChanged?.(payload.isLocked);
    });

    // 7. Meeting ended
    this.socket.on('meeting-ended', (payload: { message?: string }) => {
      this.callbacks.onMeetingEnded?.(payload.message || 'The meeting was concluded by the host.');
    });

    // 8. Kicked from meeting
    this.socket.on('kicked', (payload: { reason?: string }) => {
      this.callbacks.onMeetingEnded?.(payload.reason || 'You were removed from this meeting by the host.');
    });

    // 9. Chat Message
    this.socket.on('chat-message', (raw: any) => {
      this.callbacks.onChatMessage?.(normalizeChatMessage(raw));
    });

    // 10. Permission Denied / Error
    this.socket.on('permission-denied', (payload: { reason: string }) => {
      this.callbacks.onError?.(payload.reason);
    });

    this.socket.on('meeting-error', (payload: { message: string }) => {
      this.callbacks.onError?.(payload.message);
    });

    // Start only after connect, init, and error listeners are all registered.
    this.socket.connect();
  }

  private async connectSupabaseRealtime(
    meetingId: string,
    user: { id: string; fullName: string; avatarUrl?: string },
    token: string
  ) {
    try {
      const [{ meeting, role }, participants, snapshot, messages] = await Promise.all([
        meetingApi.joinMeeting(meetingId, token),
        meetingApi.getParticipants(meetingId, token).catch(() => [] as MeetingParticipant[]),
        meetingApi.getSnapshot(meetingId, token).catch(() => ({ nodes: [], edges: [] })),
        meetingApi.getMessages(meetingId, token).catch(() => [] as MeetingChatMessage[]),
      ]);

      if (this.isDestroyed) return;

      this.currentRole = role;
      this.isLocked = Boolean(meeting.is_locked);

      // Hydrate Y.Doc from persisted snapshot with 'remote' origin so it doesn't rebroadcast
      const archNodes = snapshot?.nodes || meeting.architecture_state?.nodes || [];
      const archEdges = snapshot?.edges || meeting.architecture_state?.edges || [];
      this.doc.transact(() => {
        for (const n of archNodes) {
          if (n?.id) this.nodesMap.set(n.id, n);
        }
        for (const e of archEdges) {
          if (e?.id) this.edgesMap.set(e.id, e);
        }
      }, 'remote');

      this.callbacks.onMeetingStateLoaded?.(meeting, role, this.isLocked);
      this.callbacks.onParticipantsChange?.(participants);
      if (Array.isArray(messages)) {
        this.callbacks.onChatHistoryInitial?.(messages.map(normalizeChatMessage));
      }

      const channel = supabase.channel(`meeting:${meetingId}`, {
        config: {
          broadcast: { self: false },
          presence: { key: user.id },
        },
      });
      this.realtimeChannel = channel;

      channel.on('broadcast', { event: 'yjs-update' }, ({ payload }) => {
        if (!payload?.update || payload?.senderId === this.user?.id) return;
        try {
          const updateBytes = this.base64ToUint8Array(payload.update);
          Y.applyUpdate(this.doc, updateBytes, 'remote');
          this.callbacks.onSyncStatusChange?.('synced');
        } catch (err) {
          console.error('[YjsMeetingManager] Failed to apply Supabase Yjs update:', err);
        }
      });

      channel.on('broadcast', { event: 'chat-message' }, ({ payload }) => {
        if (payload) {
          this.callbacks.onChatMessage?.(normalizeChatMessage(payload));
        }
      });

      channel.on('broadcast', { event: 'participant-joined' }, async () => {
        const refreshed = await meetingApi.getParticipants(meetingId, token).catch(() => null);
        if (refreshed && !this.isDestroyed) {
          this.callbacks.onParticipantsChange?.(refreshed);
        }
      });

      channel.on('broadcast', { event: 'role-updated' }, async ({ payload }) => {
        if (payload?.userId === this.user?.id && payload?.role) {
          this.currentRole = payload.role;
          this.callbacks.onRoleChanged?.(payload.role);
        }
        if (payload?.role === 'viewer' && payload?.userId) {
          this.activeCursors.delete(payload.userId);
          this.callbacks.onRemoteCursorsChange?.(Array.from(this.activeCursors.values()));
        }
        const refreshed = await meetingApi.getParticipants(meetingId, token).catch(() => null);
        if (refreshed && !this.isDestroyed) {
          this.callbacks.onParticipantsChange?.(refreshed);
        }
      });

      channel.on('broadcast', { event: 'lock-updated' }, ({ payload }) => {
        if (typeof payload?.isLocked === 'boolean') {
          this.isLocked = payload.isLocked;
          this.callbacks.onLockChanged?.(payload.isLocked);
        }
      });

      channel.on('broadcast', { event: 'kicked' }, ({ payload }) => {
        if (payload?.targetUserId === this.user?.id) {
          this.callbacks.onMeetingEnded?.(payload.reason || 'You were removed from this meeting by the host.');
        } else {
          void meetingApi.getParticipants(meetingId, token).then((list) => {
            if (!this.isDestroyed) this.callbacks.onParticipantsChange?.(list);
          }).catch(() => {});
        }
      });

      channel.on('broadcast', { event: 'meeting-ended' }, ({ payload }) => {
        this.callbacks.onMeetingEnded?.(payload?.message || 'The meeting was concluded by the host.');
      });

      channel.on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState<ParticipantPresence>();
        const presences: ParticipantPresence[] = [];
        const cursors: RemoteCursor[] = [];

        for (const key of Object.keys(state)) {
          const latest = state[key]?.[0];
          if (!latest) continue;
          presences.push(latest);
          if (latest.userId !== this.user?.id && latest.cursor && latest.role !== 'viewer') {
            cursors.push({
              userId: latest.userId,
              userName: latest.userName,
              color: latest.color,
              x: latest.cursor.x,
              y: latest.cursor.y,
              role: latest.role,
            });
          }
        }

        this.activeCursors = new Map(cursors.map((c) => [c.userId, c]));
        this.callbacks.onPresencesChange?.(presences);
        this.callbacks.onRemoteCursorsChange?.(cursors);
      });

      channel.subscribe(async (status) => {
        if (this.isDestroyed) return;
        if (status === 'SUBSCRIBED') {
          this.callbacks.onSyncStatusChange?.('connected');
          await channel.track({
            userId: user.id,
            userName: user.fullName,
            userAvatar: user.avatarUrl || null,
            role: this.currentRole,
            color: this.myColor,
            cursor: null,
            isEditing: false,
            selectedNodeId: null,
            lastActive: Date.now(),
          });
          await channel.send({
            type: 'broadcast',
            event: 'participant-joined',
            payload: { userId: user.id },
          });
          this.callbacks.onSyncStatusChange?.('synced');
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          this.callbacks.onSyncStatusChange?.('error');
        } else if (status === 'CLOSED') {
          this.callbacks.onSyncStatusChange?.('disconnected');
        }
      });
    } catch (err: any) {
      console.error('[YjsMeetingManager] Supabase Realtime connection error:', err);
      this.callbacks.onSyncStatusChange?.('error');
      this.callbacks.onError?.(err?.response?.data?.error || err?.message || 'Failed to join meeting');
    }
  }

  // --- Editing Permissions Check ---
  public canEdit(): boolean {
    if (this.currentRole === 'host') return true;
    if (this.isLocked) return false;
    return this.currentRole === 'editor';
  }

  public getRole(): MeetingRole {
    return this.currentRole;
  }

  public getMeetingId(): string | null {
    return this.meetingId;
  }

  public getIsLocked(): boolean {
    return this.isLocked;
  }

  // --- Local Node and Edge Synchronization into Y.Doc ---
  public updateNodes(nodes: any[]) {
    if (!this.canEdit()) return;
    this.doc.transact(() => {
      const incomingIds = new Set(nodes.map((n) => n.id));
      // Delete nodes no longer present
      for (const id of Array.from(this.nodesMap.keys())) {
        if (!incomingIds.has(id)) {
          this.nodesMap.delete(id);
        }
      }
      // Insert or update nodes
      for (const node of nodes) {
        const existing = this.nodesMap.get(node.id);
        if (JSON.stringify(existing) !== JSON.stringify(node)) {
          this.nodesMap.set(node.id, node);
        }
      }
    }, 'local');
  }

  public updateEdges(edges: any[]) {
    if (!this.canEdit()) return;
    this.doc.transact(() => {
      const incomingIds = new Set(edges.map((e) => e.id));
      // Delete edges no longer present
      for (const id of Array.from(this.edgesMap.keys())) {
        if (!incomingIds.has(id)) {
          this.edgesMap.delete(id);
        }
      }
      // Insert or update edges
      for (const edge of edges) {
        const existing = this.edgesMap.get(edge.id);
        if (JSON.stringify(existing) !== JSON.stringify(edge)) {
          this.edgesMap.set(edge.id, edge);
        }
      }
    }, 'local');
  }

  public setNodePosition(nodeId: string, position: { x: number; y: number }) {
    if (!this.canEdit()) return;
    const existing = this.nodesMap.get(nodeId);
    if (!existing) return;
    this.doc.transact(() => {
      this.nodesMap.set(nodeId, {
        ...existing,
        position,
      });
    }, 'local');
  }

  // --- Live Awareness Broadcasting ---
  public broadcastCursor(x: number, y: number) {
    if (this.currentRole === 'viewer') return;
    if (this.cursorThrottleTimer) return;

    this.cursorThrottleTimer = setTimeout(() => {
      this.cursorThrottleTimer = null;
    }, 40);

    if (this.socket && this.socket.connected) {
      this.socket.emit('cursor-move', { x, y });
      return;
    }

    if (this.realtimeChannel && this.user) {
      this.lastPresenceState.cursor = { x, y };
      void this.realtimeChannel.track({
        userId: this.user.id,
        userName: this.user.fullName,
        userAvatar: this.user.avatarUrl || null,
        role: this.currentRole,
        color: this.myColor,
        cursor: this.lastPresenceState.cursor,
        isEditing: this.lastPresenceState.isEditing,
        selectedNodeId: this.lastPresenceState.selectedNodeId,
        lastActive: Date.now(),
      });
    }
  }

  public broadcastAwareness(isEditing: boolean, selectedNodeId?: string | null) {
    if (this.socket && this.socket.connected) {
      this.socket.emit('awareness-update', { isEditing, selectedNodeId });
      return;
    }

    if (this.realtimeChannel && this.user) {
      this.lastPresenceState.isEditing = isEditing;
      this.lastPresenceState.selectedNodeId = selectedNodeId ?? null;
      void this.realtimeChannel.track({
        userId: this.user.id,
        userName: this.user.fullName,
        userAvatar: this.user.avatarUrl || null,
        role: this.currentRole,
        color: this.myColor,
        cursor: this.lastPresenceState.cursor,
        isEditing,
        selectedNodeId: selectedNodeId ?? null,
        lastActive: Date.now(),
      });
    }
  }

  // --- Chat Messaging ---
  public sendChatMessage(text: string, type: 'chat' | 'system' | 'ai' = 'chat') {
    if (this.socket && this.socket.connected) {
      this.socket.emit('chat-message', { text, type });
      return;
    }

    if (this.realtimeChannel && this.meetingId && this.user && this.authToken) {
      meetingApi
        .sendMessage(this.meetingId, text, type, this.authToken)
        .then((saved) => {
          const normalized = normalizeChatMessage(saved);
          this.callbacks.onChatMessage?.(normalized);
          void this.realtimeChannel?.send({
            type: 'broadcast',
            event: 'chat-message',
            payload: normalized,
          });
        })
        .catch((err) => {
          console.error('[YjsMeetingManager] Failed to send chat message:', err);
          this.callbacks.onError?.('Failed to send message');
        });
    }
  }

  // --- Host Actions ---
  public setParticipantRole(targetUserId: string, role: MeetingRole) {
    if (this.currentRole !== 'host') return;
    if (this.socket) {
      this.socket.emit('update-participant-role', { targetUserId, role });
      return;
    }
    if (this.realtimeChannel && this.meetingId && this.authToken) {
      void meetingApi
        .updateParticipantRole(this.meetingId, targetUserId, role, this.authToken)
        .then(() =>
          this.realtimeChannel?.send({
            type: 'broadcast',
            event: 'role-updated',
            payload: { userId: targetUserId, role },
          })
        );
    }
  }

  public toggleLock(isLocked: boolean) {
    if (this.currentRole !== 'host') return;
    if (this.socket) {
      this.socket.emit('toggle-lock', { isLocked });
      return;
    }
    if (this.realtimeChannel && this.meetingId && this.authToken) {
      this.isLocked = isLocked;
      this.callbacks.onLockChanged?.(isLocked);
      void meetingApi
        .toggleMeetingLock(this.meetingId, isLocked, this.authToken)
        .then(() =>
          this.realtimeChannel?.send({
            type: 'broadcast',
            event: 'lock-updated',
            payload: { isLocked },
          })
        );
    }
  }

  public kickParticipant(targetUserId: string) {
    if (this.currentRole !== 'host') return;
    if (this.socket) {
      this.socket.emit('kick-participant', { targetUserId });
      return;
    }
    if (this.realtimeChannel && this.meetingId && this.authToken) {
      void meetingApi
        .removeParticipant(this.meetingId, targetUserId, this.authToken)
        .then(() =>
          this.realtimeChannel?.send({
            type: 'broadcast',
            event: 'kicked',
            payload: { targetUserId, reason: 'You were removed from this meeting by the host.' },
          })
        );
    }
  }

  public endMeeting() {
    if (this.currentRole !== 'host') return;
    if (this.socket) {
      this.socket.emit('end-meeting');
      return;
    }
    if (this.realtimeChannel && this.meetingId && this.authToken) {
      void meetingApi
        .endMeeting(this.meetingId, this.authToken)
        .then(async () => {
          await this.realtimeChannel?.send({
            type: 'broadcast',
            event: 'meeting-ended',
            payload: { message: 'The meeting was concluded by the host.' },
          });
          this.callbacks.onMeetingEnded?.('The meeting was concluded by the host.');
        });
    }
  }

  // --- Clean Up ---
  public leaveMeeting() {
    if (this.socket && this.socket.connected) {
      this.socket.emit('leave-meeting');
    }
    this.disconnect();
  }

  public disconnect() {
    this.isDestroyed = true;
    if (this.cursorThrottleTimer) {
      clearTimeout(this.cursorThrottleTimer);
      this.cursorThrottleTimer = null;
    }
    if (this.snapshotSaveTimer) {
      clearTimeout(this.snapshotSaveTimer);
      this.snapshotSaveTimer = null;
    }
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
    if (this.realtimeChannel) {
      const ch = this.realtimeChannel;
      this.realtimeChannel = null;
      void ch.untrack().finally(() => {
        void supabase.removeChannel(ch);
      });
    }
    this.doc.destroy();
    this.activeCursors.clear();
  }

  // --- Base64 Helpers ---
  private uint8ArrayToBase64(bytes: Uint8Array): string {
    let binary = '';
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return window.btoa(binary);
  }

  private base64ToUint8Array(base64: string): Uint8Array {
    const binary = window.atob(base64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
}
