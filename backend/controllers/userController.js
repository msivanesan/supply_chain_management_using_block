// backend/controllers/userController.js
const express = require('express');
const router = express.Router();
const User = require('../models/User');
const authMiddleware = require('../middleware/authMiddleware');

/**
 * GET /api/users/assignees
 * Protected route (authMiddleware).
 *
 * Query params:
 *   q        - optional text search (matches username or walletAddress)
 *   role     - optional comma-separated roles to include (e.g. "distributor,retailer")
 *   page     - default 1
 *   limit    - default 50, max 200
 *
 * Returns:
 * {
 *   meta: { total, page, limit, totalPages },
 *   data: [ { _id, username, role, walletAddress } ]
 * }
 *
 * NOTE: This endpoint excludes users with role === 'manufacturer' by default.
 */
router.get('/assignees', authMiddleware, async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit || '50', 10)));
    const skip = (page - 1) * limit;

    // base filter: exclude manufacturers
    const baseFilter = { role: { $ne: 'manufacturer' } };

    // optional role whitelist (e.g., role=distributor or role=distributor,retailer)
    if (req.query.role) {
      const want = String(req.query.role).split(',').map(s => s.trim()).filter(Boolean);
      if (want.length > 0) {
        baseFilter.role = { $in: want };
      }
    }

    // optional search q => match username OR walletAddress (case-insensitive)
    if (req.query.q) {
      const q = req.query.q.trim();
      baseFilter.$or = [
        { username: { $regex: q, $options: 'i' } },
        { walletAddress: { $regex: q, $options: 'i' } }
      ];
    }

    // select only the fields needed by frontend
    const projection = { username: 1, walletAddress: 1, role: 1 };

    const [total, users] = await Promise.all([
      User.countDocuments(baseFilter),
      User.find(baseFilter).select(projection).sort({ username: 1 }).skip(skip).limit(limit).lean()
    ]);

    const totalPages = Math.ceil(total / limit);

    // Normalize output (ensure walletAddress exists)
    const data = users.map(u => ({
      _id: u._id,
      username: u.username,
      role: u.role,
      walletAddress: u.walletAddress || null
    }));

    return res.json({ meta: { total, page, limit, totalPages }, data });
  } catch (err) {
    console.error('GET /api/users/assignees error:', err);
    return res.status(500).json({ error: 'failed to fetch assignees', details: err.message });
  }
});

module.exports = router;
