const User = require('../models/User');
const Booking = require('../models/Booking');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');

const getProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  const bookingsCount = await Booking.countDocuments({ user: req.user._id });
  return sendSuccess(res, 200, 'Profile fetched', { user, stats: { bookingsCount } });
});

const updateProfile = asyncHandler(async (req, res) => {
  const updates = {};
  if (req.body.name !== undefined) updates.name = req.body.name;
  if (req.body.phone !== undefined) updates.phone = req.body.phone;
  const user = await User.findByIdAndUpdate(req.user._id, { $set: updates }, { new: true, runValidators: true });
  return sendSuccess(res, 200, 'Profile updated', { user });
});

module.exports = { getProfile, updateProfile };
