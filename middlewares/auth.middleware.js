// middlewares/auth.middleware.js
const jwt = require('jsonwebtoken');
const AppError = require('../utils/AppError');

const authMiddleware = (req, res, next) => {
const authHeader = req.header('Authorization') || req.header('authorization');

  const parts = authHeader.split(' ');
  if (parts.length !== 2) return next(new AppError('Token error', 401));

  const [scheme, token] = parts;
  if (!/^Bearer$/i.test(scheme)) return next(new AppError('Bad token format', 401));

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    // we signed { _id: user._id } in login, so payload._id exists
    req.user = payload;
    return next();
  } catch (err) {
    return next(new AppError('Invalid token', 401));
  }
};

module.exports = authMiddleware;
