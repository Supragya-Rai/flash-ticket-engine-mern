const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const { authenticate, authorize } = require('../middleware/auth');

router.use(authenticate);
router.get('/organizer', authorize('organizer', 'admin'), adminController.getOrganizerDashboard);
router.get('/admin/overview', authorize('admin'), adminController.getAdminOverview);
router.get('/admin/timeseries', authorize('admin'), adminController.getTimeseries);
router.get('/admin/categories', authorize('admin'), adminController.getCategories);
router.get('/admin/performance', authorize('admin'), adminController.getEngineMetrics);

module.exports = router;
