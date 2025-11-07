// backend/middleware/authMiddleware.js
const { verifyAccessToken } = require('../auth/tokens');
const User = require('../models/User');

module.exports = async function authMiddleware(req, res, next) {
  try {
    // read access token from cookie named 'accessToken'
    const token = req.cookies?.accessToken;
    if (!token) {
      // no token -> not authenticated
      return res.status(401).json({ error: 'not authenticated (no access token)' });
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch (err) {
      // token invalid or expired
      console.warn('authMiddleware: access token invalid/expired', err.message || err);
      return res.status(401).json({ error: 'invalid or expired access token' });
    }

    // payload must contain userId
    const userId = payload?.userId || payload?.sub || payload?.id;
    if (!userId) {
      console.warn('authMiddleware: token payload missing userId', payload);
      return res.status(401).json({ error: 'invalid access token (no user id)' });
    }

    // load user from DB (full doc) so we can check role/hdIndex etc.
    const user = await User.findById(userId).lean();

    if (!user) {
      console.warn('authMiddleware: user not found in DB for id', userId);
      return res.status(401).json({ error: 'user not found' });
    }

    // normalize req.user to a stable minimal shape for controllers
    req.user = {
      id: user._id.toString(),
      username: user.username,
      role: user.role,
      walletAddress: user.walletAddress,
      hdIndex: user.hdIndex
    };

    // debug logs (remove after verifying)
    console.log('authMiddleware: payload.userId ->', userId);
    console.log('authMiddleware: req.user ->', req.user);

    return next();
  } catch (err) {
    console.error('authMiddleware unexpected error:', err);
    return res.status(500).json({ error: 'authentication error' });
  }
};
