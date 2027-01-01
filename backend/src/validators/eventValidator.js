const { z } = require('zod');

const categories = [
  'Concert',
  'Tech Conference',
  'Sports',
  'Comedy',
  'Theater',
  'Festival',
  'Workshop',
  'Other',
];

const createEventSchema = z
  .object({
    title: z.string().trim().min(3).max(160),
    description: z.string().trim().min(10).max(5000),
    poster: z.string().url().optional().or(z.literal('')),
    category: z.enum(categories),
    venue: z.string().trim().min(2).max(200),
    city: z.string().trim().min(2).max(100),
    eventDate: z.string().datetime({ offset: true }).or(z.string().min(8)),
    ticketPrice: z.coerce.number().min(0),
    currency: z.string().trim().length(3).optional().default('INR'),
    totalTickets: z.coerce.number().int().min(1).max(1000000),
    flashSaleStart: z.string().datetime({ offset: true }).or(z.string().min(8)),
    flashSaleEnd: z.string().datetime({ offset: true }).or(z.string().min(8)),
    maxTicketsPerUser: z.coerce.number().int().min(1).max(20).default(4),
    status: z.enum(['draft', 'published']).optional().default('draft'),
    isTrending: z.boolean().optional().default(false),
    waitingRoomEnabled: z.boolean().optional().default(false),
    waitingRoomCapacity: z.coerce.number().int().min(1).max(10000).optional().default(50),
  })
  .refine(
    (d) => new Date(d.flashSaleEnd).getTime() > new Date(d.flashSaleStart).getTime(),
    { message: 'Flash sale end time must be after start time', path: ['flashSaleEnd'] }
  );

const updateEventSchema = z.object({
  title: z.string().trim().min(3).max(160).optional(),
  description: z.string().trim().min(10).max(5000).optional(),
  poster: z.string().url().optional().or(z.literal('')),
  category: z.enum(categories).optional(),
  venue: z.string().trim().min(2).max(200).optional(),
  city: z.string().trim().min(2).max(100).optional(),
  eventDate: z.string().min(8).optional(),
  ticketPrice: z.coerce.number().min(0).optional(),
  totalTickets: z.coerce.number().int().min(1).max(1000000).optional(),
  flashSaleStart: z.string().min(8).optional(),
  flashSaleEnd: z.string().min(8).optional(),
  maxTicketsPerUser: z.coerce.number().int().min(1).max(20).optional(),
  status: z.enum(['draft', 'published', 'sold_out', 'completed', 'cancelled', 'suspended']).optional(),
  isTrending: z.boolean().optional(),
  waitingRoomEnabled: z.boolean().optional(),
  waitingRoomCapacity: z.coerce.number().int().min(1).max(10000).optional(),
});

const eventQuerySchema = z.object({
  search: z.string().trim().optional(),
  category: z.string().trim().optional(),
  city: z.string().trim().optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  status: z.string().optional(),
  sort: z.enum(['date_asc', 'date_desc', 'price_asc', 'price_desc', 'trending', 'newest']).optional().default('date_asc'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(12),
});

module.exports = { createEventSchema, updateEventSchema, eventQuerySchema, categories };
