const Message = require('../models/message.model');

// @desc    Get messages between current user and another user (with cursor-based pagination)
// @route   GET /api/chat/:userId?cursor=messageId&limit=50
// @access  Private
const getMessages = async (req, res) => {
  try {
    const { userId } = req.params;
    const { cursor, limit = 50 } = req.query;

    // Build query
    const query = {
      $or: [
        { sender: req.user._id, receiver: userId },
        { sender: userId, receiver: req.user._id }
      ]
    };

    // Add cursor for pagination (load older messages)
    if (cursor) {
      query._id = { $lt: cursor };
    }

    const messages = await Message.find(query)
      .populate('sender', 'username avatar')
      .populate('receiver', 'username avatar')
      .sort({ createdAt: -1 })
      .limit(parseInt(limit));

    // Reverse to show oldest first
    const reversedMessages = messages.reverse();

    res.json({
      messages: reversedMessages,
      hasMore: messages.length === parseInt(limit),
      nextCursor: messages.length > 0 ? messages[messages.length - 1]._id : null
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = { getMessages };
