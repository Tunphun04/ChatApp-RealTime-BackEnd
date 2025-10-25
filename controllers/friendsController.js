// controllers/friendsController.js
const User = require('../models/User');

const Search = async (req, res) => {
  try {
    const q = (req.query.q || req.query.query || '').trim(); // chấp nhận cả q hoặc query
    const currentUserId = req.user && req.user._id; // nếu có auth middleware
    if (!q) return res.json([]);

    const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');

    const users = await User.find(
      { username: re, _id: { $ne: currentUserId } },
      { password: 0 }
    ).limit(20).lean();

    let friendSet = new Set();
    if (currentUserId) {
      const me = await User.findById(currentUserId).select('friends').lean();
      if (me && Array.isArray(me.friends)) me.friends.forEach(f => friendSet.add(String(f)));
    }

    const result = users.map(u => ({
      _id: u._id,
      username: u.username,
      displayName: u.displayName || null,
      avatar: u.avatar || null,
      added: friendSet.has(String(u._id))
    }));

    return res.json(result);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error' });
  }
};

const Add = async (req, res) => {
  try {
    const { friendId } = req.body;
    const currentUserId = req.user && req.user._id;
    if (!currentUserId) return res.status(401).json({ message: 'Unauthorized' });
    if (!friendId) return res.status(400).json({ message: 'friendId required' });
    if (String(friendId) === String(currentUserId)) return res.status(400).json({ message: 'Cannot add yourself' });

    const friend = await User.findById(friendId);
    if (!friend) return res.status(404).json({ message: 'User not found' });

    await User.updateOne({ _id: currentUserId }, { $addToSet: { friends: friendId } });

    return res.status(200).json({ success: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error' });
  }
};

// thêm function List
const List = async (req, res) => {
  try {
    const currentUserId = req.user && req.user._id;
    if (!currentUserId) return res.status(401).json({ message: 'Unauthorized' });

    // populate friends (chỉ trả các field cần thiết)
    const me = await User.findById(currentUserId).select('friends').populate({
      path: 'friends',
      select: '_id username displayName avatar'
    }).lean();

    const friends = (me && me.friends) ? me.friends.map(f => ({
      _id: f._id,
      username: f.username,
      displayName: f.displayName || f.username,
      avatar: f.avatar || null
    })) : [];

    return res.json(friends);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error' });
  }
};

const Remove = async (req, res) => {
  try {
    const { friendId } = req.body;
    const currentUserId = req.user && req.user._id;
    if (!currentUserId) return res.status(401).json({ message: 'Unauthorized' });
    if (!friendId) return res.status(400).json({ message: 'friendId required' });
    if (String(friendId) === String(currentUserId)) return res.status(400).json({ message: 'Cannot remove yourself' });

    // make sure friend exists
    const friend = await User.findById(friendId);
    if (!friend) return res.status(404).json({ message: 'User not found' });

    // Remove friendId from current user's friends AND remove currentUserId from friend's friends
    // two atomic updates (not transactional here) — good enough for many apps
    await User.updateOne({ _id: currentUserId }, { $pull: { friends: friendId } });
    await User.updateOne({ _id: friendId }, { $pull: { friends: currentUserId } });

    // Emit socket event to the removed user if they are online
    try {
      // get io from app (set in server.js as app.set('io', io))
      const io = req.app && req.app.get && req.app.get('io');
      if (io && io.onlineUsers) {
        const removedSocketId = io.onlineUsers.get(String(friendId));
        if (removedSocketId) {
          io.to(removedSocketId).emit('friend-removed', { userId: currentUserId });
        }
      }
    } catch (emitErr) {
      console.error('emit friend-removed error', emitErr);
    }

    return res.status(200).json({ success: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error' });
  }
};


module.exports = { Search, Add, List, Remove }; // export List
