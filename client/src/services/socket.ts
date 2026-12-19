import { io, type Socket } from 'socket.io-client';
import { hasRemoteBackend } from '../lib/apiClient';

export interface VerificationProgressEvent {
  scanId: string;
  stageIndex: number;
  totalStages: number;
  stage: string;
  status: 'in_progress' | 'completed' | 'error';
  progress: number;
  message: string;
  timestamp: string;
}

type ListenerFn = (...args: unknown[]) => void;

class LocalSocketShim {
  public connected = true;
  public id = 'local-browser-engine';
  private listeners = new Map<string, Set<ListenerFn>>();
  private boundProgress: (e: Event) => void;

  constructor() {
    this.boundProgress = (event: Event) => {
      const custom = event as CustomEvent<VerificationProgressEvent>;
      this.trigger('verification:progress', custom.detail);
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('trustmark-local-progress', this.boundProgress);
    }
  }

  private trigger(event: string, ...args: unknown[]): void {
    this.listeners.get(event)?.forEach((fn) => fn(...args));
  }

  public on(event: string, fn: ListenerFn): this {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(fn);
    return this;
  }

  public off(event: string, fn?: ListenerFn): this {
    if (!fn) {
      this.listeners.delete(event);
    } else {
      this.listeners.get(event)?.delete(fn);
    }
    return this;
  }

  public emit(_event: string, ..._args: unknown[]): this {
    return this;
  }

  public connect(): this {
    this.connected = true;
    this.trigger('connect');
    return this;
  }

  public disconnect(): this {
    if (typeof window !== 'undefined') {
      window.removeEventListener('trustmark-local-progress', this.boundProgress);
    }
    this.listeners.clear();
    return this;
  }
}

function resolveWsUrl(): string | null {
  if (!hasRemoteBackend()) return null;
  const explicit = import.meta.env.VITE_WS_URL?.trim();
  if (explicit) return explicit.replace(/\/$/, '');
  const rawApiUrl = (import.meta.env.VITE_API_URL || '').trim();
  try {
    return new URL(rawApiUrl).origin;
  } catch {
    return null;
  }
}

let socketInstance: Socket | null = null;

export function getSocket(): Socket {
  if (!socketInstance) {
    const wsUrl = resolveWsUrl();
    if (!wsUrl) {
      socketInstance = new LocalSocketShim() as unknown as Socket;
    } else {
      socketInstance = io(wsUrl, {
        autoConnect: false,
        transports: ['websocket', 'polling'],
        reconnectionAttempts: 2,
        reconnectionDelay: 1000,
        timeout: 3000,
      });
    }
  }
  return socketInstance;
}

export function disconnectSocket(): void {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
}
