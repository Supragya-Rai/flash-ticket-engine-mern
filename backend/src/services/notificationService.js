const Notification = require('../models/Notification');
const { emitUserNotification } = require('../sockets/socketServer');
const logger = require('../config/logger');

async function createAndEmitNotification({ userId, type = 'SYSTEM', title, message, metadata = {} }) {
  try {
    const notification = await Notification.create({
      user: userId,
      type,
      title,
      message,
      metadata,
    });
    emitUserNotification(userId, 'notification:new', {
      _id: notification._id,
      type: notification.type,
      title: notification.title,
      message: notification.message,
      read: notification.read,
      metadata: notification.metadata,
      createdAt: notification.createdAt,
    });
    return notification;
  } catch (err) {
    logger.warn('Notification creation failed', { userId, type, error: err.message });
    return null;
  }
}

module.exports = { createAndEmitNotification };
