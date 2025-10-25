// app.js (COMPLETE FILE - CORS Fixed for /uploads)
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const authRoutes = require("./routes/route.auth");
const homeRoutes = require('./routes/route.home');
const chatRoutes = require('./routes/route.chat');
const authMiddleware = require('./middlewares/auth.middleware');
const path = require('path');

const app = express();

// ========== CORS Configuration ==========
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';

// Global CORS for API routes
app.use(cors({
  origin: FRONTEND_URL,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

// ========== Standard Middleware ==========
app.use(express.json());

// Helmet with relaxed CSP for images
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" }, // ← CRITICAL for images/videos
  contentSecurityPolicy: false // Disable CSP for dev (tighten in prod)
}));

if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// ========== Rate Limiting ==========
const authLimiter = rateLimit({ 
  windowMs: 15 * 60 * 1000, 
  max: 20, 
  standardHeaders: true 
});
app.use('/login', authLimiter);
app.use('/register', authLimiter);

// ========== Routes ==========
app.use('/', authRoutes);
app.use('/home/friends', authMiddleware, homeRoutes);
app.use('/home/chat', chatRoutes);

// ========== STATIC FILES WITH CORS FIX ==========
// MUST be defined BEFORE express.static to inject headers
app.use('/uploads', (req, res, next) => {
  // Explicit CORS headers for cross-origin resource loading
  res.setHeader('Access-Control-Allow-Origin', FRONTEND_URL);
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Range');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  
  // Critical: Allow browsers to use resources cross-origin
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('Cross-Origin-Embedder-Policy', 'unsafe-none'); // Or 'require-corp' if you want strict
  
  // Cache control for media
  res.setHeader('Cache-Control', 'public, max-age=31536000'); // 1 year cache
  
  // Handle preflight
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  
  next();
});

// Now serve static files
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// ========== 404 Handler ==========
app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// ========== Error Handler ==========
app.use((err, req, res, next) => {
  console.error('[App Error]', err);
  res.status(err.status || 500).json({ 
    error: err.message || 'Internal server error' 
  });
});

module.exports = app;