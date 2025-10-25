// models/Group.js
const mongoose = require('mongoose');

const memberSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  displayName: { type: String, trim: true }, // snapshot của username/display name khi họ được thêm
  joinedAt: { type: Date, default: Date.now },
  role: { type: String, enum: ['member', 'moderator', 'admin'], default: 'member' }, // role per-group
  mutedUntil: { type: Date, default: null } // nếu muốn hỗ trợ mute
}, { _id: false });

const groupSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  description: { type: String, trim: true, default: '' },
  avatar: { type: String, default: '' }, // url or file id
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }, // người tạo nhóm
  admins: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], // danh sách admin tiện tra cứu nhanh
  members: [memberSchema], // danh sách thành viên (embedded docs)
  isPrivate: { type: Boolean, default: true }, // private = cần invite / public = anyone can join
  inviteCode: { type: String, index: true, sparse: true }, // optional invite code
  settings: { // nhóm-level settings
    allowFileSharing: { type: Boolean, default: true },
    allowMemberInvite: { type: Boolean, default: true },
    maxMembers: { type: Number, default: 200 }
  },
  membersCount: { type: Number, default: 0 }, // cached count để query nhanh
  lastMessageAt: { type: Date, default: null }, // để sắp xếp nhóm theo active
  metadata: { type: mongoose.Schema.Types.Mixed } // mở để lưu các dữ liệu tuỳ biến
}, { timestamps: true });

// index để tránh trùng tên nhóm cùng owner (nếu bạn muốn ngăn duplicate name per owner)
groupSchema.index({ owner: 1, name: 1 }, { unique: true });

// pre save để cập nhật membersCount tự động
groupSchema.pre('save', function(next) {
  this.membersCount = Array.isArray(this.members) ? this.members.length : 0;
  next();
});

// helper methods
groupSchema.methods.isMember = function(userId) {
  return this.members.some(m => m.user.equals(userId));
};

groupSchema.methods.addMember = function(userId, displayName = null, role = 'member') {
  if (this.isMember(userId)) return this; // không thêm duplicate
  this.members.push({ user: userId, displayName, role });
  if (role === 'admin') {
    // ensure admins array sync
    if (!this.admins.some(a => a.equals(userId))) this.admins.push(userId);
  }
  this.membersCount = this.members.length;
  return this;
};

groupSchema.methods.removeMember = function(userId) {
  this.members = this.members.filter(m => !m.user.equals(userId));
  this.admins = this.admins.filter(a => !a.equals(userId));
  if (this.owner && this.owner.equals(userId)) {
    // nếu owner rời nhóm — cần xử lý ngoài (transfer ownership) => không tự xoá owner
  }
  this.membersCount = this.members.length;
  return this;
};

module.exports = mongoose.model('Group', groupSchema);
