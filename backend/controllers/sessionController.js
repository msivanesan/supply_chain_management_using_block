// backend/controllers/sessionController.js
const express = require('express');
const router = express.Router();
const User = require('../models/User');
const { signAccessToken, signRefreshToken, verifyRefreshToken } = require('../auth/tokens');
const bcrypt = require('bcrypt');

// cookie options
const cookieOpts = {
  httpOnly: true,
  sameSite: 'lax',
  // secure: true, // enable in production with HTTPS
  // domain: process.env.COOKIE_DOMAIN || undefined,
  path: '/',
};

router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (!username || !password) return res.status(400).json({ error: 'username and password required' });

    const user = await User.findOne({ username });
    if (!user) return res.status(401).json({ error: 'invalid credentials' });

    const ok = await user.verifyPassword(password);
    if (!ok) return res.status(401).json({ error: 'invalid credentials' });

    // build payload
    const payload = { userId: user._id.toString(), role: user.role, walletAddress: user.walletAddress };

    const accessToken = signAccessToken(payload);
    const refreshToken = signRefreshToken({ userId: user._id.toString() });

    // store refresh token in DB (simple single-token approach)
    user.refreshToken = refreshToken;
    await user.save();

    // set cookies
    res.cookie('accessToken', accessToken, { ...cookieOpts, maxAge: 15 * 60 * 1000 }); // 15m
    res.cookie('refreshToken', refreshToken, { ...cookieOpts, maxAge: 7 * 24 * 60 * 60 * 1000 }); // 7d

    // return minimal user info
    const safeUser = {
      id: user._id,
      username: user.username,
      email: user.email,
      role: user.role,
      walletAddress: user.walletAddress
    };

    return res.json({ message: 'logged in', user: safeUser });
  } catch (err) {
    console.error('login error', err);
    return res.status(500).json({ error: 'login failed' });
  }
});

router.post('/refresh', async (req, res) => {
  try {
    const token = req.cookies?.refreshToken;
    if (!token) return res.status(401).json({ error: 'no refresh token' });

    let payload;
    try {
      payload = verifyRefreshToken(token);
    } catch (err) {
      return res.status(401).json({ error: 'invalid refresh token' });
    }

    const user = await User.findById(payload.userId);
    if (!user || !user.refreshToken || user.refreshToken !== token) {
      return res.status(401).json({ error: 'invalid refresh token (not found)' });
    }

    const newAccess = signAccessToken({ userId: user._id.toString(), role: user.role, walletAddress: user.walletAddress });
    // optionally rotate refresh token:
    const newRefresh = signRefreshToken({ userId: user._id.toString() });
    user.refreshToken = newRefresh;
    await user.save();

    res.cookie('accessToken', newAccess, { ...cookieOpts, maxAge: 15 * 60 * 1000 });
    res.cookie('refreshToken', newRefresh, { ...cookieOpts, maxAge: 7 * 24 * 60 * 60 * 1000 });

    return res.json({ message: 'token refreshed' });
  } catch (err) {
    console.error('refresh error', err);
    return res.status(500).json({ error: 'refresh failed' });
  }
});

router.post('/logout', async (req, res) => {
  try {
    const token = req.cookies?.refreshToken;
    if (token) {
      try {
        const payload = verifyRefreshToken(token);
        const user = await User.findById(payload.userId);
        if (user) {
          user.refreshToken = undefined;
          await user.save();
        }
      } catch (e) {
        // ignore invalid token
      }
    }
    // clear cookies
    res.clearCookie('accessToken', { path: '/' });
    res.clearCookie('refreshToken', { path: '/' });
    return res.json({ message: 'logged out' });
  } catch (err) {
    console.error('logout error', err);
    return res.status(500).json({ error: 'logout failed' });
  }
});

module.exports = router;
