const ApiError = require('../utils/ApiError');
const { verifyAccessToken } = require('../utils/tokens');
const User = require('../models/User');

async function authenticate(req, _res, next) {
  try {
    let token = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else if (req.cookies && req.cookies.accessToken) {
      token = req.cookies.accessToken;
    }

    if (!token) {
      throw ApiError.unauthorized('Access token missing', 'TOKEN_MISSING');
    }

    let decoded;
    try {
      decoded = verifyAccessToken(token);
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        throw ApiError.unauthorized('Access token expired', 'TOKEN_EXPIRED');
      }
      throw ApiError.unauthorized('Invalid access token', 'TOKEN_INVALID');
    }

    const user = await User.findById(decoded.sub).select('name email role status phone');
    if (!user) {
      throw ApiError.unauthorized('User not found', 'USER_NOT_FOUND');
    }
    if (user.status === 'suspended') {
      throw ApiError.forbidden('Account is suspended. Contact support.', 'ACCOUNT_SUSPENDED');
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

function optionalAuth(req, _res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }
  const token = authHeader.slice(7).trim();
  try {
    const decoded = verifyAccessToken(token);
    req.user = { _id: decoded.sub, email: decoded.email, role: decoded.role, name: decoded.name };
  } catch (_err) {
    // ignore invalid optional token
  }
  return next();
}

function authorize(...roles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(ApiError.unauthorized());
    }
    if (!roles.includes(req.user.role)) {
      return next(ApiError.forbidden(`Requires role: ${roles.join(' or ')}`, 'INSUFFICIENT_ROLE'));
    }
    return next();
  };
}

module.exports = { authenticate, optionalAuth, authorize };
