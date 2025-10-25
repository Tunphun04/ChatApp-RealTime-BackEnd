// controllers/chatController.js (Production Clean - No Debug Logs)
const Conversation = require('../models/Conversation');
const User = require('../models/User');
const mongoose = require('mongoose');
const path = require('path');

/**
 * Create or get 1:1 conversation between current user and participantId
 * POST /api/chat/conversations  { participantId }
 */
const createOrGetConversation = async (req, res) => {
  try {
    const currentUserId = String(req.user._id);
    const { participantId } = req.body;
    
    if (!participantId) {
      return res.status(400).json({ message: 'participantId required' });
    }
    if (participantId === currentUserId) {
      return res.status(400).json({ message: 'Cannot create conversation with yourself' });
    }

    let conv = await Conversation.findOne({
      participants: { $all: [currentUserId, participantId], $size: 2 }
    }).populate('participants', '_id username displayName avatar').lean();

    if (conv) {
      return res.json(conv);
    }

    const newConv = new Conversation({
      participants: [currentUserId, participantId],
      messages: []
    });

    await newConv.save();
    conv = await Conversation.findById(newConv._id)
      .populate('participants', '_id username displayName avatar')
      .lean();
    
    return res.status(201).json(conv);
  } catch (err) {
    console.error('createOrGetConversation error', err);
    return res.status(500).json({ message: 'Server error' });
  }
};

/**
 * Get all conversations for current user (list)
 * GET /api/chat/conversations
 */
const listConversations = async (req, res) => {
  try {
    const currentUserId = String(req.user._id);
    const convs = await Conversation.find({ participants: currentUserId })
      .sort({ updatedAt: -1 })
      .populate('participants', '_id username displayName avatar')
      .lean();

    const mapped = convs.map(c => {
      const other = c.participants.find(p => String(p._id) !== currentUserId);
      return {
        _id: c._id,
        participants: c.participants,
        other,
        lastMessage: c.lastMessage,
        updatedAt: c.updatedAt
      };
    });

    return res.json(mapped);
  } catch (err) {
    console.error('listConversations error', err);
    return res.status(500).json({ message: 'Server error' });
  }
};

/**
 * Get messages for a conversation
 * GET /api/chat/messages/:conversationId
 */
const getMessages = async (req, res) => {
  try {
    const currentUserId = String(req.user._id);
    const convId = req.params.conversationId;

    if (!mongoose.Types.ObjectId.isValid(convId)) {
      return res.status(400).json({ message: 'Invalid conversationId' });
    }

    const conv = await Conversation.findById(convId).lean();
    if (!conv) {
      return res.status(404).json({ message: 'Conversation not found' });
    }

    if (!conv.participants.map(String).includes(currentUserId)) {
      return res.status(403).json({ message: 'Forbidden' });
    }

    return res.json(conv.messages || []);
  } catch (err) {
    console.error('getMessages error', err);
    return res.status(500).json({ message: 'Server error' });
  }
};

/**
 * Send message with optional file attachments
 * POST /api/chat/messages
 * body: { conversationId (optional), receiverId (optional), text }
 * files: multipart/form-data (handled by multer)
 */
const postMessage = async (req, res) => {
  try {
    const currentUserId = String(req.user._id);
    const { conversationId, receiverId, text } = req.body;
    const files = req.files || [];

    // Validation
    if ((!text || !String(text).trim()) && files.length === 0) {
      return res.status(400).json({ message: 'text or files required' });
    }

    if (!conversationId && !receiverId) {
      return res.status(400).json({ message: 'conversationId or receiverId required' });
    }

    let conv = null;

    if (conversationId) {
      if (!mongoose.Types.ObjectId.isValid(conversationId)) {
        return res.status(400).json({ message: 'Invalid conversationId' });
      }
      conv = await Conversation.findById(conversationId);
      if (!conv) {
        return res.status(404).json({ message: 'Conversation not found' });
      }
      if (!conv.participants.map(String).includes(currentUserId)) {
        return res.status(403).json({ message: 'Forbidden' });
      }
    } else {
      if (!mongoose.Types.ObjectId.isValid(receiverId)) {
        return res.status(400).json({ message: 'Invalid receiverId' });
      }
      conv = await Conversation.findOne({ 
        participants: { $all: [currentUserId, receiverId], $size: 2 } 
      });
      if (!conv) {
        conv = new Conversation({ 
          participants: [currentUserId, receiverId], 
          messages: [] 
        });
        await conv.save();
      }
    }

    // Build attachments array
    const attachments = files.map(f => ({
      url: `/uploads/${path.basename(f.path)}`,
      filename: f.originalname,
      mimetype: f.mimetype,
      size: f.size
    }));

    // Determine message type
    let type = 'text';
    if (attachments.length === 1) {
      const mt = attachments[0].mimetype || '';
      if (mt.startsWith('image/')) type = 'image';
      else if (mt.startsWith('video/')) type = 'video';
      else type = 'file';
    } else if (attachments.length > 1) {
      type = 'mixed';
    }

    const msg = {
      sender: currentUserId,
      text: text ? String(text).trim() : '',
      type,
      attachments,
      createdAt: new Date()
    };

    conv.messages.push(msg);
    
    const lastMessageText = msg.text || (attachments[0]?.filename) || 'File';
    conv.lastMessage = {
      text: lastMessageText,
      sender: msg.sender,
      createdAt: msg.createdAt
    };

    await conv.save();

    const savedMsg = conv.messages[conv.messages.length - 1].toObject();

    // Emit socket event to other participants
    try {
      const io = req.app?.get?.('io');
      if (io?.onlineUsers) {
        conv.participants.forEach(pid => {
          const idStr = String(pid);
          if (idStr !== currentUserId) {
            const sid = io.onlineUsers.get(idStr);
            if (sid) {
              io.to(sid).emit('new-message', {
                conversationId: String(conv._id),
                message: {
                  _id: savedMsg._id,
                  sender: savedMsg.sender,
                  text: savedMsg.text,
                  type: savedMsg.type,
                  attachments: savedMsg.attachments,
                  createdAt: savedMsg.createdAt
                }
              });
            }
          }
        });
      }
    } catch (emitErr) {
      console.error('Socket emit error', emitErr);
    }

    return res.status(201).json({
      _id: savedMsg._id,
      sender: savedMsg.sender,
      senderId: savedMsg.sender,
      text: savedMsg.text,
      type: savedMsg.type,
      attachments: savedMsg.attachments,
      timestamp: savedMsg.createdAt,
      createdAt: savedMsg.createdAt
    });
  } catch (err) {
    console.error('postMessage error', err);
    return res.status(500).json({ message: 'Server error' });
  }
};

module.exports = {
  createOrGetConversation,
  listConversations,
  getMessages,
  postMessage
};