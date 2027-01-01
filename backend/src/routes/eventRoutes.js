const express = require('express');
const router = express.Router();
const eventController = require('../controllers/eventController');
const { authenticate, optionalAuth, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { createEventSchema, updateEventSchema, eventQuerySchema } = require('../validators/eventValidator');

router.get('/', optionalAuth, validate(eventQuerySchema, 'query'), eventController.listEvents);
router.get('/upcoming', eventController.getUpcoming);
router.get('/trending', eventController.getTrending);
router.get('/cities', eventController.getCities);
router.get('/my-events', authenticate, authorize('organizer', 'admin'), eventController.getMyOrganizerEvents);

router.get('/:id', eventController.getEvent);
router.get('/:id/availability', eventController.getEventAvailability);

router.post('/', authenticate, authorize('organizer', 'admin'), validate(createEventSchema), eventController.createEvent);
router.patch('/:id', authenticate, authorize('organizer', 'admin'), validate(updateEventSchema), eventController.updateEvent);
router.put('/:id', authenticate, authorize('organizer', 'admin'), validate(updateEventSchema), eventController.updateEvent);
router.delete('/:id', authenticate, authorize('organizer', 'admin'), eventController.deleteEvent);
router.post('/:id/publish', authenticate, authorize('organizer', 'admin'), eventController.publishEvent);
router.post('/:id/unpublish', authenticate, authorize('organizer', 'admin'), eventController.unpublishEvent);

module.exports = router;
