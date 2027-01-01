const mongoose = require('mongoose');

const eventSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 160,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 5000,
    },
    poster: {
      type: String,
      trim: true,
      default: 'https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?w=1200&q=80',
    },
    category: {
      type: String,
      required: true,
      enum: ['Concert', 'Tech Conference', 'Sports', 'Comedy', 'Theater', 'Festival', 'Workshop', 'Other'],
      index: true,
    },
    venue: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    city: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    eventDate: {
      type: Date,
      required: true,
      index: true,
    },
    ticketPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      default: 'INR',
      uppercase: true,
    },
    totalTickets: {
      type: Number,
      required: true,
      min: 1,
    },
    availableTickets: {
      type: Number,
      required: true,
      min: 0,
    },
    reservedTickets: {
      type: Number,
      default: 0,
      min: 0,
    },
    soldTickets: {
      type: Number,
      default: 0,
      min: 0,
    },
    flashSaleStart: {
      type: Date,
      required: true,
      index: true,
    },
    flashSaleEnd: {
      type: Date,
      required: true,
      index: true,
    },
    maxTicketsPerUser: {
      type: Number,
      required: true,
      min: 1,
      max: 20,
      default: 4,
    },
    status: {
      type: String,
      enum: ['draft', 'published', 'sold_out', 'completed', 'cancelled', 'suspended'],
      default: 'draft',
      index: true,
    },
    isTrending: {
      type: Boolean,
      default: false,
      index: true,
    },
    waitingRoomEnabled: {
      type: Boolean,
      default: false,
    },
    waitingRoomCapacity: {
      type: Number,
      default: 50,
      min: 1,
    },
    organizer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    views: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

eventSchema.index({ title: 'text', description: 'text', venue: 'text', city: 'text' });
eventSchema.index({ status: 1, eventDate: 1 });
eventSchema.index({ status: 1, category: 1, city: 1, ticketPrice: 1 });
eventSchema.index({ status: 1, isTrending: -1, soldTickets: -1 });

eventSchema.virtual('flashSaleState').get(function getFlashSaleState() {
  const now = Date.now();
  const start = new Date(this.flashSaleStart).getTime();
  const end = new Date(this.flashSaleEnd).getTime();
  if (this.status === 'suspended' || this.status === 'cancelled') return 'CLOSED';
  if (this.availableTickets <= 0) return 'SOLD_OUT';
  if (now < start) return 'UPCOMING';
  if (now >= start && now <= end) return 'LIVE';
  return 'ENDED';
});

module.exports = mongoose.model('Event', eventSchema);
