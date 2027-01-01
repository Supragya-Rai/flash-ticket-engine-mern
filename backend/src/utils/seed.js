require('dotenv').config();
const { connectDatabase, disconnectDatabase } = require('../config/db');
const { getRedisClient, closeRedisClients } = require('../config/redis');
const User = require('../models/User');
const Event = require('../models/Event');
const inventoryRedis = require('../redis/inventoryService');
const logger = require('../config/logger');

async function seed() {
  await connectDatabase();

  const usersData = [
    {
      name: 'Admin User',
      email: 'admin@flashticket.dev',
      password: 'Password@123',
      role: 'admin',
      phone: '+91-9800000001',
    },
    {
      name: 'Pulse Events Organizer',
      email: 'organizer@flashticket.dev',
      password: 'Password@123',
      role: 'organizer',
      phone: '+91-9800000002',
    },
    {
      name: 'Aarav Sharma',
      email: 'customer@flashticket.dev',
      password: 'Password@123',
      role: 'customer',
      phone: '+91-9800000003',
    },
  ];

  const users = {};
  for (const data of usersData) {
    let user = await User.findOne({ email: data.email });
    if (!user) {
      user = await User.create(data);
      logger.info(`Created user: ${user.email} (${user.role})`);
    }
    users[data.role] = user;
  }

  const now = Date.now();
  const hour = 60 * 60 * 1000;
  const day = 24 * hour;

  const eventsData = [
    {
      title: 'Coldplay: Music of the Spheres — Mumbai Flash Drop',
      description:
        'Experience a dazzling stadium spectacle with LED wristbands, soaring anthems, and world-class visuals. Extremely limited flash-sale drop powered by atomic Redis reservations.',
      poster: 'https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?w=1200&q=80',
      category: 'Concert',
      venue: 'DY Patil Stadium',
      city: 'Mumbai',
      eventDate: new Date(now + 18 * day),
      ticketPrice: 4999,
      totalTickets: 100,
      availableTickets: 100,
      flashSaleStart: new Date(now - 2 * hour),
      flashSaleEnd: new Date(now + 7 * day),
      maxTicketsPerUser: 4,
      status: 'published',
      isTrending: true,
      waitingRoomEnabled: true,
      waitingRoomCapacity: 25,
      organizer: users.organizer._id,
    },
    {
      title: 'India AI & Distributed Systems Summit 2027',
      description:
        'A full-day engineering summit exploring high-concurrency backend systems, distributed consensus, LLMs in production, and low-latency architecture.',
      poster: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=1200&q=80',
      category: 'Tech Conference',
      venue: 'Bangalore International Exhibition Centre',
      city: 'Bengaluru',
      eventDate: new Date(now + 24 * day),
      ticketPrice: 2499,
      totalTickets: 250,
      availableTickets: 250,
      flashSaleStart: new Date(now - 1 * hour),
      flashSaleEnd: new Date(now + 10 * day),
      maxTicketsPerUser: 5,
      status: 'published',
      isTrending: true,
      waitingRoomEnabled: false,
      organizer: users.organizer._id,
    },
    {
      title: 'Premier T20 Night Final — VIP Lower Bowl',
      description:
        'High-stakes floodlight showdown under the stars. Instant ticket allocation with live availability updates and verified PDF passes.',
      poster: 'https://images.unsplash.com/photo-1531415074968-036ba1b575da?w=1200&q=80',
      category: 'Sports',
      venue: 'M. Chinnaswamy Stadium',
      city: 'Bengaluru',
      eventDate: new Date(now + 12 * day),
      ticketPrice: 3500,
      totalTickets: 150,
      availableTickets: 150,
      flashSaleStart: new Date(now - 3 * hour),
      flashSaleEnd: new Date(now + 5 * day),
      maxTicketsPerUser: 4,
      status: 'published',
      isTrending: true,
      waitingRoomEnabled: true,
      waitingRoomCapacity: 40,
      organizer: users.organizer._id,
    },
    {
      title: 'Midnight Stand-Up Showcase: Live in Delhi',
      description:
        'Five headlining comedians deliver an uncensored, high-energy evening of punchlines and crowd work in an intimate amphitheater.',
      poster: 'https://images.unsplash.com/photo-1585699324551-f6c309eedeca?w=1200&q=80',
      category: 'Comedy',
      venue: 'Siri Fort Auditorium',
      city: 'Delhi',
      eventDate: new Date(now + 9 * day),
      ticketPrice: 899,
      totalTickets: 200,
      availableTickets: 200,
      flashSaleStart: new Date(now - 1 * hour),
      flashSaleEnd: new Date(now + 6 * day),
      maxTicketsPerUser: 6,
      status: 'published',
      isTrending: false,
      organizer: users.organizer._id,
    },
    {
      title: 'Sunburn Horizon Electronic Music Festival',
      description:
        'Three stages, international DJs, laser choreography, and immersive seaside soundscapes across an unforgettable weekend.',
      poster: 'https://images.unsplash.com/photo-1459749411175-04bf5292ceea?w=1200&q=80',
      category: 'Festival',
      venue: 'Vagator Beach Grounds',
      city: 'Goa',
      eventDate: new Date(now + 35 * day),
      ticketPrice: 3999,
      totalTickets: 500,
      availableTickets: 500,
      flashSaleStart: new Date(now + 2 * hour),
      flashSaleEnd: new Date(now + 20 * day),
      maxTicketsPerUser: 4,
      status: 'published',
      isTrending: true,
      organizer: users.organizer._id,
    },
    {
      title: 'Hands-On Redis & Node.js Concurrency Workshop',
      description:
        'Deep-dive practical workshop covering Lua scripting, atomic reservations, BullMQ workers, idempotency, and k6 stress testing.',
      poster: 'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?w=1200&q=80',
      category: 'Workshop',
      venue: 'T-Hub Phase 2',
      city: 'Hyderabad',
      eventDate: new Date(now + 15 * day),
      ticketPrice: 1299,
      totalTickets: 60,
      availableTickets: 60,
      flashSaleStart: new Date(now - 1 * hour),
      flashSaleEnd: new Date(now + 10 * day),
      maxTicketsPerUser: 2,
      status: 'published',
      isTrending: false,
      organizer: users.organizer._id,
    },
  ];

  let redisAvailable = false;
  try {
    await getRedisClient().ping();
    redisAvailable = true;
  } catch (_err) {
    logger.warn('Redis unavailable while seeding; MongoDB events will still be created.');
  }

  for (const data of eventsData) {
    let event = await Event.findOne({ title: data.title });
    if (!event) {
      event = await Event.create(data);
      logger.info(`Created event: ${event.title}`);
    }
    if (redisAvailable) {
      await inventoryRedis.initializeInventory(event._id, {
        totalTickets: event.totalTickets,
        availableTickets: event.availableTickets,
        reservedTickets: event.reservedTickets || 0,
        soldTickets: event.soldTickets || 0,
      });
    }
  }

  logger.info('Seed completed successfully!');
  logger.info('Demo accounts (password: Password@123):');
  logger.info('  admin@flashticket.dev');
  logger.info('  organizer@flashticket.dev');
  logger.info('  customer@flashticket.dev');

  await closeRedisClients();
  await disconnectDatabase();
}

seed().catch((err) => {
  logger.error('Seed failed', { error: err.message });
  process.exit(1);
});
