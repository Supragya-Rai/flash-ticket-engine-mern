const { Server } = require('socket.io');
const { createAdapter } = require('@socket.io/redis-adapter');
const env = require('../config/env');
const logger = require('../config/logger');
const { getPubSubClients } = require('../config/redis');
const { verifyAccessToken } = require('../utils/tokens');

let io = null;

function initSocketServer(httpServer) {
  io = new Server(httpServer, {
    cors: {
      origin: env.clientUrl.split(',').map((s) => s.trim()),
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  if (env.enableSocketRedisAdapter) {
    try {
      const { pubClient, subClient } = getPubSubClients();
      io.adapter(createAdapter(pubClient, subClient));
      logger.info('Socket.IO Redis adapter attached for multi-instance scaling');
    } catch (err) {
      logger.warn('Failed to attach Socket.IO Redis adapter; continuing single-instance', {
        error: err.message,
      });
    }
  }

  // Optional authentication middleware so public clients can receive live availability
  // while authenticated clients get private booking/queue/admin rooms.
  io.use((socket, next) => {
    const token =
      socket.handshake.auth?.token ||
      (socket.handshake.headers?.authorization || '').replace(/^Bearer\s+/i, '');
    if (token) {
      try {
        const decoded = verifyAccessToken(token);
        socket.user = {
          id: decoded.sub,
          role: decoded.role,
          email: decoded.email,
        };
      } catch (_err) {
        // Invalid token -> treat as anonymous for public event rooms only
        socket.user = null;
      }
    } else {
      socket.user = null;
    }
    next();
  });

  io.on('connection', (socket) => {
    if (socket.user) {
      socket.join(`user:${socket.user.id}`);
      if (socket.user.role === 'admin') {
        socket.join('admin:monitoring');
      }
    }

    socket.on('event:join', (eventId) => {
      if (typeof eventId === 'string' && /^[a-f0-9]{24}$/i.test(eventId)) {
        socket.join(`event:${eventId}`);
      }
    });

    socket.on('event:leave', (eventId) => {
      if (typeof eventId === 'string') {
        socket.leave(`event:${eventId}`);
      }
    });

    socket.on('queue:join', (eventId) => {
      if (socket.user && typeof eventId === 'string' && /^[a-f0-9]{24}$/i.test(eventId)) {
        socket.join(`queue:${eventId}:${socket.user.id}`);
      }
    });

    socket.on('admin:subscribe', () => {
      if (socket.user && socket.user.role === 'admin') {
        socket.join('admin:monitoring');
      } else {
        socket.emit('error:unauthorized', { message: 'Admin privileges required' });
      }
    });

    socket.on('disconnect', () => {
      // Rooms cleaned automatically by Socket.IO
    });
  });

  return io;
}

function getIO() {
  return io;
}

function emitInventoryUpdate(eventId, payload) {
  if (!io) return;
  const eId = eventId.toString();
  io.to(`event:${eId}`).emit('inventory:updated', { eventId: eId, ...payload });
  if (payload.availableTickets <= 0) {
    io.to(`event:${eId}`).emit('event:sold_out', { eventId: eId, timestamp: new Date().toISOString() });
  }
  io.to('admin:monitoring').emit('admin:inventory_event', { eventId: eId, ...payload });
}

function emitUserNotification(userId, eventName, payload) {
  if (!io || !userId) return;
  io.to(`user:${userId.toString()}`).emit(eventName, payload);
}

function emitQueueAdmission(eventId, userId, payload) {
  if (!io) return;
  const uId = userId.toString();
  const eId = eventId.toString();
  io.to(`queue:${eId}:${uId}`).emit('queue:admitted', { eventId: eId, ...payload });
  io.to(`user:${uId}`).emit('queue:admitted', { eventId: eId, ...payload });
}

function emitAdminMetric(snapshot) {
  if (!io) return;
  io.to('admin:monitoring').emit('admin:metrics', snapshot);
}

module.exports = {
  initSocketServer,
  getIO,
  emitInventoryUpdate,
  emitUserNotification,
  emitQueueAdmission,
  emitAdminMetric,
};
