// src/controllers/authController.js
const express = require('express');
const router = express.Router();
const User = require('../models/User'); // adjust path if your models directory differs
const { grantManufacturerRole, revokeManufacturerRole } = require('../blockchain/grantRole');
// POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const body = req.body || {};
    const { username, email, password, role, walletPassword } = body;
    if (!username || !email || !password || !role) {
      return res.status(400).json({ error: 'missing required fields' });
    }

    // check existing user first
    const exists = await User.findOne({ $or: [{ username }, { email }] }).lean();
    if (exists) return res.status(409).json({ error: 'username or email already exists' });

    const user = await User.createWithHdWallet({
      username, email, loginPassword: password, role, walletPassword
    });

    // enforce on-chain role parity
    try {
      if (role === 'manufacturer') {
        await grantManufacturerRole(user.walletAddress);
      } else {
        // ensure no leftover manufacturer role
        await revokeManufacturerRole(user.walletAddress);
      }
    } catch (err) {
      console.error('Blockchain role sync failed (grant/revoke):', err.message || err);
      // continue — do not fail registration
    }

    return res.status(201).json({ message: 'user created', user });
  } catch (err) {
    console.error('register error:', err);
    if (err.code === 11000) return res.status(409).json({ error: 'username or email already exists' });
    return res.status(500).json({ error: 'failed to create user', details: err.message });
  }
});

// Update user role and sync on-chain roles
router.put('/:id/role', async (req, res) => {
  try {
    const { id } = req.params;
    const { role } = req.body || {};
    if (!role || !['manufacturer','distributor','retailer','admin'].includes(role)) {
      return res.status(400).json({ error: 'invalid role' });
    }

    const user = await User.findById(id);
    if (!user) return res.status(404).json({ error: 'user not found' });

    const prevRole = user.role;
    if (prevRole === role) return res.status(200).json({ message: 'role unchanged', user });

    user.role = role;
    await user.save();

    // on-chain sync
    try {
      if (role === 'manufacturer') {
        await grantManufacturerRole(user.walletAddress);
      } else if (prevRole === 'manufacturer' && role !== 'manufacturer') {
        // if user was manufacturer before, revoke access now
        await revokeManufacturerRole(user.walletAddress);
      }
    } catch (err) {
      console.error('Blockchain role sync failed for role update:', err.message || err);
      // you may add retry logic / job queue here
    }

    return res.status(200).json({ message: 'role updated', user });
  } catch (err) {
    console.error('role update error:', err);
    return res.status(500).json({ error: 'failed to update role', details: err.message });
  }
});



module.exports = router;
