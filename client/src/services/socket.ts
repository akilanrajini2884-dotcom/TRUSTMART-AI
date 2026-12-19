import { io, type Socket } from 'socket.io-client';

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

function resolveWsUrl(): string {
  const explicit = import.meta.env.VITE_WS_URL?.trim();
  if (explicit) return explicit.replace(/\/$/, '');

  const rawApiUrl = (import.meta.env.VITE_API_URL || 'http://localhost:4000').trim();
  try {
    return new URL(rawApiUrl).origin;
  } catch {
    return 'http://localhost:4000';
  }
}

const WS_URL = resolveWsUrl();

let socketInstance: Socket | null = null;

export function getSocket(): Socket {
  if (!socketInstance) {
    socketInstance = io(WS_URL, {
      autoConnect: false,
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    });
  }
  return socketInstance;
}

export function disconnectSocket(): void {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
}
