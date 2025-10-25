// server.js
require('dotenv').config();
try { require('express-async-errors'); } catch (e) { /* optional */ }

const http = require('http');
const mongoose = require('mongoose');
const app = require('./app');
const { Server } = require('socket.io');    // <- cần import này
const initSocket = require('./socket');     // <- path tới file socket/index.js bạn tạo

// debug env
console.log('NODE_ENV=', process.env.NODE_ENV);
console.log('PORT=', process.env.PORT);
console.log('JWT_SECRET set?', !!process.env.JWT_SECRET);

const PORT = process.env.PORT || 5000;

// create HTTP server from Express app
const server = http.createServer(app);

// attach socket.io to the same HTTP server
const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
    methods: ['GET', 'POST'],
    credentials: true
  }
});

// init your socket handlers
initSocket(io);
app.set('io', io);

// connect to MongoDB
mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log('MongoDB connected'))
  .catch(err => console.error('MongoDB connection error:', err));

// start the combined HTTP+Socket server
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
