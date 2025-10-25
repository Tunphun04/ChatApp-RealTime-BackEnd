// models/Conversation.js (Copy toàn bộ file này để thay thế)
const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
  sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  text: { type: String, required: false, default: '' },  // <-- FIX CHÍNH: Không required, default rỗng cho file-only
  type: { type: String, enum: ['text', 'image', 'video', 'file', 'mixed'], default: 'text' },
  attachments: [
    {
      url: String,
      filename: String,
      mimetype: String,
      size: Number,
      // optional: thumbnailUrl for images/videos
      thumbUrl: String
    }
  ],
  createdAt: { type: Date, default: Date.now }
}, { _id: true });

const conversationSchema = new mongoose.Schema({
  participants: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }],
  messages: [messageSchema],
  // cache last message for quick listing
  lastMessage: {
    text: String,
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    createdAt: Date
  }
}, { timestamps: true });

conversationSchema.index({ participants: 1 }); // helpful for queries

module.exports = mongoose.model('Conversation', conversationSchema);