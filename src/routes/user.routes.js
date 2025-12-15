const express = require('express');
const router = express.Router();
const { getUsers, getUserProfile, updateUserStatus } = require('../controllers/user.controller');
const { protect } = require('../middlewares/auth.middleware');

router.get('/', protect, getUsers);
router.get('/profile', protect, getUserProfile);
router.put('/status', protect, updateUserStatus);

module.exports = router;
