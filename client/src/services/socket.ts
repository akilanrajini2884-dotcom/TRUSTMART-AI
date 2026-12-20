import { io, type Socket } from 'socket.io-client';
import { WS_BASE_URL, hasRemoteBackend } from '../lib/apiClient';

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

class LocalSocketShim {
  public connected = false;
  public id: string | undefined = undefined;
  public on() {
    return this;
  }
  public off() {
    return this;
  }
  public emit() {
    return this;
  }
  public connect() {
    return this;
  }
  public disconnect() {
    return this;
  }
}

let socketInstance: Socket | null = null;

export function getSocket(): Socket {
  if (!socketInstance) {
    if (!hasRemoteBackend()) {
      socketInstance = new LocalSocketShim() as unknown as Socket;
    } else {
      socketInstance = io(WS_BASE_URL, {
        autoConnect: true,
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
