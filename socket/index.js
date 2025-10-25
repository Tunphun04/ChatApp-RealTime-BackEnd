// socket/index.js
const jwt = require('jsonwebtoken');
const User = require('../models/User');

/**
 * initSocket(io)
 * - io: socket.io server object
 *
 * Behavior:
 * - verify token from socket.handshake.auth.token
 * - maintain onlineUsers Map<userId, socketId>
 * - when a user connects, notify all of their friends that this user is online:
 *     io.to(friendSocketId).emit('friend-online', { userId, username })
 * - on disconnect, notify friends with 'friend-offline'
 */
// socket/index.js (giữ nguyên toàn bộ, chỉ thêm listener mới)
function initSocket(io) {
  // Map userId -> socketId (1 socket per user approach)
  const onlineUsers = new Map();
  io.onlineUsers = onlineUsers;
  io.on('connection', socket => {
    // token expected in handshake: socket = io({ auth: { token } })
    const token = socket.handshake.auth && socket.handshake.auth.token;
    if (!token) {
      // refuse connection (optional)
      socket.emit('error', { message: 'No token provided' });
      socket.disconnect(true);
      return;
    }

    let payload;
    try {
      payload = jwt.verify(token, process.env.JWT_SECRET);
    } catch (err) {
      socket.emit('error', { message: 'Invalid token' });
      socket.disconnect(true);
      return;
    }

    const userId = String(payload._id || payload.userId || payload.id);
    if (!userId) {
      socket.emit('error', { message: 'Invalid token payload' });
      socket.disconnect(true);
      return;
    }

    // save socketId
    onlineUsers.set(userId, socket.id);
    socket.data.userId = userId;

    // optional: you can update DB flag online: true (if you want persistent)
    // await User.findByIdAndUpdate(userId, { online: true }).catch(()=>{});

    // fetch user's friends to notify them
    (async () => {
      try {
        const me = await User.findById(userId).select('friends username').lean();
        const username = me?.username || null;

        if (me && Array.isArray(me.friends)) {
          me.friends.forEach(fid => {
            const fsid = onlineUsers.get(String(fid));
            if (fsid) {
              // notify friend socket that userId is online
              io.to(fsid).emit('friend-online', { userId, username });
            }
          });
        }
      } catch (err) {
        console.error('socket notify online err', err);
      }
    })();

    // Optionally send initial list of online friends to this user
    (async () => {
      try {
        const me = await User.findById(userId).select('friends').lean();
        const onlineFriendIds = [];
        if (me && Array.isArray(me.friends)) {
          me.friends.forEach(fid => {
            if (onlineUsers.has(String(fid))) onlineFriendIds.push(String(fid));
          });
        }
        // send array of online friend ids
        socket.emit('online-friends', onlineFriendIds);
      } catch (err) {
        console.error('socket online-friends err', err);
      }
    })();

    // === PHẦN MỚI: INSERT NGAY ĐÂY ===
    socket.on('request-online-friends', async () => {
      try {
        const userId = socket.data.userId; // Đã set từ trước
        if (!userId) return;

        const me = await User.findById(userId).select('friends').lean();
        const onlineFriendIds = [];
        if (me && Array.isArray(me.friends)) {
          me.friends.forEach(fid => {
            if (onlineUsers.has(String(fid))) onlineFriendIds.push(String(fid));
          });
        }
        // Emit lại current online friends (reuse logic từ initial)
        socket.emit('online-friends', onlineFriendIds);
      } catch (err) {
        console.error('socket request-online-friends err', err);
      }
    });
    // === KẾT THÚC PHẦN MỚI ===

    // handle disconnect
    socket.on('disconnect', reason => {
      // remove mapping
      onlineUsers.delete(userId);

      // notify friends offline
      (async () => {
        try {
          const me = await User.findById(userId).select('friends username').lean();
          const username = me?.username || null;
          if (me && Array.isArray(me.friends)) {
            me.friends.forEach(fid => {
              const fsid = onlineUsers.get(String(fid));
              if (fsid) {
                io.to(fsid).emit('friend-offline', { userId, username });
              }
            });
          }
          // optional: update DB online flag
          // await User.findByIdAndUpdate(userId, { online: false });
        } catch (err) {
          console.error('socket notify offline err', err);
        }
      })();
    });

    // you can add more event handlers here (message, typing, etc.)
  });

  // return a function to access onlineUsers for debugging if needed
  return {
    getOnlineUsers: () => new Map(onlineUsers)
  };
}

module.exports = initSocket;