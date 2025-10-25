// controllers/authController.js
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const AppError = require('../utils/AppError');

const register = async (req, res, next) => {
  try {
    const { username, password, rePassword } = req.body;
    if (!username || !password || !rePassword) {
      return next(new AppError('username, password and rePassword are required', 400));
    }
    if (password !== rePassword) {
      return next(new AppError('password and rePassword do not match', 400));
    }

    const existing = await User.findOne({ username });
    if (existing) {
      return next(new AppError('Username already exists', 400));
    }

    const hashed = await bcrypt.hash(password, 10);
    const user = await User.create({ username, password: hashed });
    const userSafe = { id: user._id, username: user.username };
    return res.status(201).json({ message: 'User created', user: userSafe });
  } catch (err) {
    next(err);
  }
};

const login = async (req, res, next) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return next(new AppError('username and password required', 400));
    }

    const user = await User.findOne({ username });
    if (!user) {
      return next(new AppError('Invalid credentials', 401));
    }

    const match = await bcrypt.compare(password, user.password);
    if (!match) {
      return next(new AppError('Invalid credentials', 401));
    }

    // Important: sign payload with _id so req.user._id works everywhere
    const payload = { _id: user._id };
    const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '1h' });

    return res.json({ token, expiresIn: '1h' });
  } catch (err) {
    next(err);
  }
};

module.exports = { register, login };
