const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const { authenticate, authorize } = require('../middleware/auth');

router.use(authenticate, authorize('admin'));
router.get('/users', adminController.listUsers);
router.patch('/users/:id/status', adminController.updateUserStatus);
router.patch('/users/:id/role', adminController.updateUserRole);

router.get('/events', adminController.listAllEvents);
router.patch('/events/:id/status', adminController.suspendEvent);

router.get('/bookings', adminController.listAllBookings);
router.get('/payments', adminController.listAllPayments);
router.get('/audit-logs', adminController.listAuditLogs);
router.post('/reconcile', adminController.runReconciliation);
router.get('/metrics', adminController.getEngineMetrics);

module.exports = router;
