import type {
  ConnectionStatus,
  Difficulty,
  LevelId,
  MultiplayerSnapshot,
  OpenRoomSummary,
  PilotInputPayload,
  RoomInviteNotification,
  RoomLobbyState,
  RunSummary,
  SkinId,
  UpgradeDef,
  UpgradeId,
} from '../game/types';

export interface MultiplayerClientHandlers {
  onStatusChange: (status: ConnectionStatus) => void;
  onLobbyChange: (lobby: RoomLobbyState | null, pilotId: string | null) => void;
  onGameStarted: (lobby: RoomLobbyState, snapshot: MultiplayerSnapshot) => void;
  onSnapshot: (snapshot: MultiplayerSnapshot) => void;
  onUpgradePrompt: (wave: number, choices: UpgradeDef[], upgrades: Record<UpgradeId, number>) => void;
  onGameResumed: (lobby: RoomLobbyState, snapshot: MultiplayerSnapshot) => void;
  onGameOver: (lobby: RoomLobbyState, snapshot: MultiplayerSnapshot, summary: RunSummary) => void;
  onFriendInvite?: (invite: RoomInviteNotification) => void;
  onInviteResult?: (result: { ok: boolean; targetUsername: string; error?: string }) => void;
  onError: (error: string) => void;
}

class MultiplayerClient {
  private ws: WebSocket | null = null;
  private status: ConnectionStatus = 'disconnected';
  private pilotId: string | null = null;
  private pilotToken: string | null = null; // Held strictly in memory
  private roomCode: string | null = null;
  private lobby: RoomLobbyState | null = null;
  private reconnectAttempts = 0;
  private reconnectTimer: number | null = null;
  private pendingQueue: unknown[] = [];
  private handlers: MultiplayerClientHandlers | null = null;
  private intentionalClose = false;
  private authToken: string | null = null; // Held strictly in memory

  setHandlers(handlers: MultiplayerClientHandlers | null): void {
    this.handlers = handlers;
  }

  setPresenceAuth(token: string | null): void {
    this.authToken = token;
    if (token) {
      this.sendRaw({ type: 'presence:register', authToken: token });
    } else if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'presence:unregister' }));
    }
  }

  getStatus(): ConnectionStatus {
    return this.status;
  }

  getPilotId(): string | null {
    return this.pilotId;
  }

  getLobby(): RoomLobbyState | null {
    return this.lobby;
  }

  private setStatus(next: ConnectionStatus): void {
    this.status = next;
    this.handlers?.onStatusChange(next);
  }

  private ensureSocket(): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    if (typeof window === 'undefined' || !navigator.onLine) {
      this.setStatus('disconnected');
      return;
    }

    this.intentionalClose = false;
    this.setStatus(this.reconnectAttempts > 0 ? 'reconnecting' : 'connecting');

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    this.ws = ws;

    ws.onopen = () => {
      this.reconnectAttempts = 0;
      this.setStatus('connected');

      if (this.authToken) {
        ws.send(JSON.stringify({ type: 'presence:register', authToken: this.authToken }));
      }

      // Auto-rejoin active session on reconnect
      if (this.roomCode && this.pilotToken) {
        this.sendRaw({
          type: 'room:join',
          code: this.roomCode,
          pilotToken: this.pilotToken,
        });
      }

      while (this.pendingQueue.length > 0 && ws.readyState === WebSocket.OPEN) {
        const msg = this.pendingQueue.shift();
        ws.send(JSON.stringify(msg));
      }
    };

    ws.onmessage = (event) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(event.data)) as Record<string, unknown>;
      } catch {
        return;
      }
      const type = typeof msg.type === 'string' ? msg.type : '';
      this.handleMessage(type, msg);
    };

    ws.onclose = () => {
      this.ws = null;
      if (this.intentionalClose) {
        this.setStatus('disconnected');
        return;
      }

      if (this.roomCode && this.pilotToken && this.reconnectAttempts < 5 && navigator.onLine) {
        this.setStatus('reconnecting');
        const delay = Math.min(4000, 600 * Math.pow(1.6, this.reconnectAttempts));
        this.reconnectAttempts += 1;
        this.reconnectTimer = window.setTimeout(() => {
          this.ensureSocket();
        }, delay);
      } else {
        this.setStatus('disconnected');
      }
    };

    ws.onerror = () => {
      // Handled by onclose
    };
  }

  private sendRaw(payload: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    } else {
      if (this.pendingQueue.length < 16) {
        this.pendingQueue.push(payload);
      }
      this.ensureSocket();
    }
  }

  private handleMessage(type: string, msg: Record<string, unknown>): void {
    switch (type) {
      case 'room:joined': {
        this.pilotId = String(msg.pilotId || '');
        this.pilotToken = String(msg.pilotToken || '');
        const lobby = msg.lobby as RoomLobbyState;
        this.lobby = lobby;
        this.roomCode = lobby.code;
        this.handlers?.onLobbyChange(lobby, this.pilotId);
        if (msg.snapshot) {
          this.handlers?.onGameResumed(lobby, msg.snapshot as MultiplayerSnapshot);
        }
        break;
      }
      case 'room:state': {
        const lobby = msg.lobby as RoomLobbyState;
        this.lobby = lobby;
        this.roomCode = lobby.code;
        this.handlers?.onLobbyChange(lobby, this.pilotId);
        break;
      }
      case 'room:left': {
        this.resetRoomState();
        this.handlers?.onLobbyChange(null, null);
        break;
      }
      case 'room:error': {
        this.handlers?.onError(String(msg.error || 'Squadron connection error'));
        break;
      }
      case 'game:started': {
        const lobby = msg.lobby as RoomLobbyState;
        const snapshot = msg.snapshot as MultiplayerSnapshot;
        this.lobby = lobby;
        this.handlers?.onGameStarted(lobby, snapshot);
        break;
      }
      case 'game:snapshot': {
        this.handlers?.onSnapshot(msg.snapshot as MultiplayerSnapshot);
        break;
      }
      case 'game:upgrade': {
        this.handlers?.onUpgradePrompt(
          Number(msg.wave || 1),
          (msg.choices as UpgradeDef[]) || [],
          (msg.upgrades as Record<UpgradeId, number>) || ({} as Record<UpgradeId, number>)
        );
        break;
      }
      case 'game:resumed': {
        const lobby = msg.lobby as RoomLobbyState;
        const snapshot = msg.snapshot as MultiplayerSnapshot;
        this.lobby = lobby;
        this.handlers?.onGameResumed(lobby, snapshot);
        break;
      }
      case 'game:over': {
        const lobby = msg.lobby as RoomLobbyState;
        const snapshot = msg.snapshot as MultiplayerSnapshot;
        const summary = msg.summary as RunSummary;
        this.lobby = lobby;
        this.handlers?.onGameOver(lobby, snapshot, summary);
        break;
      }
      case 'friend:invited': {
        if (msg.invite && typeof msg.invite === 'object') {
          this.handlers?.onFriendInvite?.(msg.invite as RoomInviteNotification);
        }
        break;
      }
      case 'friend:invite_result': {
        this.handlers?.onInviteResult?.({
          ok: Boolean(msg.ok),
          targetUsername: String(msg.targetUsername || ''),
          error: typeof msg.error === 'string' ? msg.error : undefined,
        });
        break;
      }
      default:
        break;
    }
  }

  async fetchOpenRooms(): Promise<OpenRoomSummary[]> {
    try {
      const res = await fetch('/api/rooms');
      if (!res.ok) return [];
      const data = (await res.json()) as { rooms?: OpenRoomSummary[] };
      return Array.isArray(data.rooms) ? data.rooms : [];
    } catch {
      return [];
    }
  }

  createRoom(
    callsign: string,
    difficulty: Difficulty,
    levelId: LevelId,
    skin: SkinId = 'solar_default',
    isPrivate = false
  ): void {
    this.pendingQueue = [];
    this.sendRaw({ type: 'room:create', callsign, difficulty, levelId, skin, isPrivate });
  }

  joinRoom(code: string, callsign: string, skin: SkinId = 'solar_default'): void {
    this.pendingQueue = [];
    this.sendRaw({ type: 'room:join', code: code.trim().toUpperCase(), callsign, skin });
  }

  leaveRoom(): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'room:leave' }));
    }
    this.resetRoomState();
    this.handlers?.onLobbyChange(null, null);
  }

  disconnect(): void {
    this.intentionalClose = true;
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.pendingQueue = [];
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.resetRoomState();
    this.setStatus('disconnected');
  }

  private resetRoomState(): void {
    this.roomCode = null;
    this.pilotId = null;
    this.pilotToken = null;
    this.lobby = null;
  }

  toggleReady(ready?: boolean): void {
    this.sendRaw({ type: 'room:ready', ready });
  }

  updateSettings(difficulty: Difficulty, levelId: LevelId, isPrivate?: boolean): void {
    this.sendRaw({ type: 'room:settings', difficulty, levelId, isPrivate });
  }

  sendRoomChat(text: string): void {
    const clean = text.trim();
    if (!clean || !this.lobby) return;
    this.sendRaw({ type: 'room:chat', text: clean });
  }

  sendFriendInvite(targetUsername: string): void {
    const clean = targetUsername.trim();
    if (!clean || !this.lobby) return;
    this.sendRaw({ type: 'friend:invite', targetUsername: clean });
  }

  updateSkin(skin: SkinId): void {
    if (this.lobby) {
      this.sendRaw({ type: 'room:skin', skin });
    }
  }

  startMatch(): void {
    this.sendRaw({ type: 'room:start' });
  }

  returnToLobby(): void {
    this.sendRaw({ type: 'room:return_lobby' });
  }

  sendUpgradeChoice(upgradeId: UpgradeId): void {
    this.sendRaw({ type: 'pilot:upgrade', upgradeId });
  }

  sendInput(input: PilotInputPayload): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'pilot:input', input }));
    }
  }
}

export const multiplayerClient = new MultiplayerClient();
