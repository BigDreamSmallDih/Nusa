import type { Server } from 'socket.io';

/**
 * Process-wide handle to the Socket.IO server. Services use it to push events and to check presence
 * without depending on the transport setup (which keeps them testable).
 *
 * Presence is tracked in memory, so it is accurate for a single server instance. Running several
 * instances requires the Socket.IO Redis adapter plus a shared presence store.
 */
class Hub {
  private io: Server | null = null;
  private connections = new Map<string, number>();

  attach(io: Server) {
    this.io = io;
  }

  detach() {
    this.io = null;
    this.connections.clear();
  }

  userConnected(userId: string) {
    this.connections.set(userId, (this.connections.get(userId) ?? 0) + 1);
  }

  userDisconnected(userId: string) {
    const n = (this.connections.get(userId) ?? 1) - 1;
    if (n <= 0) this.connections.delete(userId);
    else this.connections.set(userId, n);
  }

  isOnline(userId: string): boolean {
    return (this.connections.get(userId) ?? 0) > 0;
  }

  emitToUser(userId: string, event: string, payload: unknown) {
    this.io?.to(`user:${userId}`).emit(event, payload);
  }

  emitToUsers(userIds: Iterable<string>, event: string, payload: unknown) {
    for (const id of new Set(userIds)) this.emitToUser(id, event, payload);
  }

  /** Make every socket of a user join/leave a room (used for future per-conversation rooms). */
  disconnectUser(userId: string) {
    this.io?.in(`user:${userId}`).disconnectSockets(true);
  }
}

export const hub = new Hub();
