import type { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import { env, isAllowedOrigin } from '../config/env';

export type VerificationStage =
  | 'Upload'
  | 'Processing'
  | 'AI Analysis'
  | 'DB Verification'
  | 'Risk Scoring'
  | 'Report';

export interface VerificationProgressPayload {
  scanId: string;
  stageIndex: number;
  totalStages: 6;
  stage: VerificationStage;
  status: 'in_progress' | 'completed' | 'error';
  progress: number;
  message: string;
  timestamp: string;
}

let ioInstance: SocketIOServer | null = null;

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  ioInstance = new SocketIOServer(httpServer, {
    cors: {
      origin(origin, callback) {
        if (isAllowedOrigin(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origin ${origin} is not allowed by Socket.io CORS policy.`));
      },
      methods: ['GET', 'POST'],
      credentials: !env.clientOrigins.includes('*'),
    },
  });

  ioInstance.on('connection', (socket) => {
    socket.on('verification:subscribe', (scanId: string) => {
      if (typeof scanId === 'string' && scanId.length > 0) {
        void socket.join(`scan:${scanId}`);
      }
    });

    socket.on('verification:unsubscribe', (scanId: string) => {
      if (typeof scanId === 'string' && scanId.length > 0) {
        void socket.leave(`scan:${scanId}`);
      }
    });
  });

  return ioInstance;
}

export function getIO(): SocketIOServer | null {
  return ioInstance;
}

export function emitVerificationProgress(
  payload: Omit<VerificationProgressPayload, 'totalStages' | 'timestamp'>,
  socketId?: string,
): void {
  if (!ioInstance) return;

  const fullPayload: VerificationProgressPayload = {
    ...payload,
    totalStages: 6,
    timestamp: new Date().toISOString(),
  };

  if (socketId) {
    ioInstance.to(socketId).emit('verification:progress', fullPayload);
  }
  ioInstance.to(`scan:${payload.scanId}`).emit('verification:progress', fullPayload);

  // If no explicit target room or socketId was provided, broadcast for easy single-user dev testing.
  if (!socketId) {
    ioInstance.emit('verification:progress', fullPayload);
  }
}
