// routes/route.chat.js
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middlewares/auth.middleware');
const { upload } = require('../utils/upload');
const {
  createOrGetConversation,
  listConversations,
  getMessages,
  postMessage
} = require('../controllers/chatController');

// GET /home/chat/conversations
router.get('/conversations', authMiddleware, listConversations);

// POST /home/chat/conversations
router.post('/conversations', authMiddleware, createOrGetConversation);

// GET /home/chat/messages/:conversationId
router.get('/messages/:conversationId', authMiddleware, getMessages);

// POST /home/chat/messages
// Add upload.array('files', 5) to parse multipart/form-data (max 5 files as per frontend limit)
router.post('/messages', authMiddleware, upload.array('files', 5), postMessage);

module.exports = router;