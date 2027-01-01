const express = require('express');
const router = express.Router();
const queueController = require('../controllers/queueController');
const { authenticate, authorize } = require('../middleware/auth');

router.get('/:eventId/stats', queueController.getQueueStats);

router.use(authenticate);
router.post('/:eventId/join', queueController.joinQueue);
router.get('/:eventId/status', queueController.getQueueStatus);
router.delete('/:eventId/leave', queueController.leaveQueue);
router.post('/:eventId/admit', authorize('admin', 'organizer'), queueController.triggerAdmission);

module.exports = router;
