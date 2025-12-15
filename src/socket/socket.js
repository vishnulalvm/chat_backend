const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const User = require('../models/user.model');
const Message = require('../models/message.model');
const { JWT_SECRET } = require('../config/env');

// Store online users: { userId: socketId }
const onlineUsers = new Map();

const initializeSocket = (server) => {
  const io = new Server(server, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST']
    }
  });

  // Authentication middleware
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token;
      if (!token) {
        return next(new Error('Authentication error'));
      }

      const decoded = jwt.verify(token, JWT_SECRET);
      const user = await User.findById(decoded.id).select('-password');

      if (!user) {
        return next(new Error('User not found'));
      }

      socket.userId = user._id.toString();
      socket.user = user;
      next();
    } catch (error) {
      next(new Error('Authentication error'));
    }
  });

  io.on('connection', (socket) => {
    console.log(`User connected: ${socket.user.username} (${socket.userId})`);

    // Add user to online users
    onlineUsers.set(socket.userId, socket.id);

    // Update user status to online
    User.findByIdAndUpdate(socket.userId, { status: 'online' }).then(() => {
      // Notify all clients about user coming online
      io.emit('user-status-change', {
        userId: socket.userId,
        status: 'online'
      });
    });

    // Send online users list to the connected user
    socket.emit('online-users', Array.from(onlineUsers.keys()));

    // Handle sending messages
    socket.on('send-message', async (data) => {
      try {
        const { receiverId, content } = data;

        // Create message in database
        const message = await Message.create({
          sender: socket.userId,
          receiver: receiverId,
          content,
          read: false
        });

        // Populate sender and receiver info
        const populatedMessage = await Message.findById(message._id)
          .populate('sender', 'username avatar')
          .populate('receiver', 'username avatar');

        // Send to receiver if online
        const receiverSocketId = onlineUsers.get(receiverId);
        if (receiverSocketId) {
          io.to(receiverSocketId).emit('receive-message', populatedMessage);
        }

        // Send confirmation back to sender
        socket.emit('message-sent', populatedMessage);
      } catch (error) {
        socket.emit('error', { message: error.message });
      }
    });

    // Handle marking messages as read
    socket.on('mark-as-read', async (data) => {
      try {
        const { messageIds } = data;

        // Update messages as read
        await Message.updateMany(
          { _id: { $in: messageIds }, receiver: socket.userId },
          { read: true, readAt: new Date() }
        );

        // Notify sender about read status
        const messages = await Message.find({ _id: { $in: messageIds } });
        messages.forEach((msg) => {
          const senderSocketId = onlineUsers.get(msg.sender.toString());
          if (senderSocketId) {
            io.to(senderSocketId).emit('messages-read', {
              messageIds,
              readBy: socket.userId
            });
          }
        });

        socket.emit('marked-as-read', { messageIds });
      } catch (error) {
        socket.emit('error', { message: error.message });
      }
    });

    // Handle typing indicator
    socket.on('typing', (data) => {
      const { receiverId } = data;
      const receiverSocketId = onlineUsers.get(receiverId);
      if (receiverSocketId) {
        io.to(receiverSocketId).emit('user-typing', {
          userId: socket.userId,
          username: socket.user.username
        });
      }
    });

    // Handle stop typing
    socket.on('stop-typing', (data) => {
      const { receiverId } = data;
      const receiverSocketId = onlineUsers.get(receiverId);
      if (receiverSocketId) {
        io.to(receiverSocketId).emit('user-stop-typing', {
          userId: socket.userId
        });
      }
    });

    // Handle disconnect
    socket.on('disconnect', async () => {
      console.log(`User disconnected: ${socket.user.username} (${socket.userId})`);

      // Remove from online users
      onlineUsers.delete(socket.userId);

      // Update user status to offline
      await User.findByIdAndUpdate(socket.userId, { status: 'offline' });

      // Notify all clients about user going offline
      io.emit('user-status-change', {
        userId: socket.userId,
        status: 'offline'
      });
    });
  });

  return io;
};

module.exports = initializeSocket;
