const mongoose = require('mongoose');

const queueEntrySchema = new mongoose.Schema(
  {
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['WAITING', 'ADMITTED', 'EXPIRED', 'LEFT', 'COMPLETED'],
      default: 'WAITING',
      index: true,
    },
    position: {
      type: Number,
      default: 0,
    },
    joinedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    admittedAt: {
      type: Date,
      default: null,
    },
    expiresAt: {
      type: Date,
      default: null,
      index: true,
    },
    admissionTokenHash: {
      type: String,
      default: null,
    },
  },
  { timestamps: true }
);

queueEntrySchema.index({ event: 1, user: 1, status: 1 });
queueEntrySchema.index({ event: 1, status: 1, joinedAt: 1 });

module.exports = mongoose.model('QueueEntry', queueEntrySchema);
