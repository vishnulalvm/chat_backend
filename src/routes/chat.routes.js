const express = require('express');
const router = express.Router();
const { getMessages } = require('../controllers/chat.controller');
const { protect } = require('../middlewares/auth.middleware');

// Only keep history endpoint - send/read handled by Socket.io
router.get('/:userId', protect, getMessages);

module.exports = router;
