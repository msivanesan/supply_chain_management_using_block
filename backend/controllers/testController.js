// backend/controllers/testController.js
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');

// Protected whoami route
router.get('/whoami', authMiddleware, (req, res) => {
  // authMiddleware should populate req.user
  return res.json({ ok: true, user: req.user || null });
});

module.exports = router;
