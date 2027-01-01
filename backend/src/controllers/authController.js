const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const env = require('../config/env');
const authService = require('../services/authService');

function setAuthCookies(res, accessToken, refreshToken) {
  const base = {
    httpOnly: true,
    secure: env.cookie.secure,
    sameSite: env.cookie.sameSite,
  };
  res.cookie('accessToken', accessToken, { ...base, maxAge: 15 * 60 * 1000 });
  res.cookie('refreshToken', refreshToken, { ...base, maxAge: 7 * 24 * 60 * 60 * 1000, path: '/api/auth' });
}

function clearAuthCookies(res) {
  res.clearCookie('accessToken');
  res.clearCookie('refreshToken', { path: '/api/auth' });
}

const register = asyncHandler(async (req, res) => {
  const result = await authService.register(req.body, req);
  setAuthCookies(res, result.accessToken, result.refreshToken);
  return sendSuccess(res, 201, 'Registration successful', {
    user: result.user,
    accessToken: result.accessToken,
    refreshToken: result.refreshToken,
  });
});

const login = asyncHandler(async (req, res) => {
  const result = await authService.login(req.body, req);
  setAuthCookies(res, result.accessToken, result.refreshToken);
  return sendSuccess(res, 200, 'Login successful', {
    user: result.user,
    accessToken: result.accessToken,
    refreshToken: result.refreshToken,
  });
});

const refresh = asyncHandler(async (req, res) => {
  const token = req.body.refreshToken || req.cookies?.refreshToken;
  const result = await authService.refresh(token);
  setAuthCookies(res, result.accessToken, result.refreshToken);
  return sendSuccess(res, 200, 'Token refreshed', {
    user: result.user,
    accessToken: result.accessToken,
    refreshToken: result.refreshToken,
  });
});

const logout = asyncHandler(async (req, res) => {
  const token = req.body?.refreshToken || req.cookies?.refreshToken;
  await authService.logout(req.user._id, token);
  clearAuthCookies(res);
  return sendSuccess(res, 200, 'Logged out successfully');
});

const me = asyncHandler(async (req, res) => {
  return sendSuccess(res, 200, 'Authenticated user', { user: req.user });
});

const forgotPassword = asyncHandler(async (req, res) => {
  const data = await authService.forgotPassword(req.body.email);
  return sendSuccess(res, 200, data.message, data);
});

const resetPassword = asyncHandler(async (req, res) => {
  const data = await authService.resetPassword(req.body);
  return sendSuccess(res, 200, data.message);
});

module.exports = { register, login, refresh, logout, me, forgotPassword, resetPassword };
