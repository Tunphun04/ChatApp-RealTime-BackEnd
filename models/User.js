const mongoose = require('mongoose');
const userSchema = new mongoose.Schema({
   
  username: { type: String, required: true, trim: true, unique: true, index: true },
  displayName: { type: String, trim: true },
  avatar: { type: String, default: '' },
  email: { type: String, trim: true, lowercase: true, unique: true, sparse: true },
  password:{type: String, required: true},
  friends:[{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);