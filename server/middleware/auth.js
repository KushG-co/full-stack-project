// server/middleware/auth.js
const { verifyToken, isTokenBlacklisted } = require('../utils/tokens');
const logger = require('../utils/logger');

module.exports = async function(req, res, next) {
  // Get token from cookie
  const accessToken = req.cookies.accessToken;
  const refreshToken = req.cookies.refreshToken;

  // Check if no token
  if (!accessToken && !refreshToken) {
    return res.status(401).json({ error: 'No token, authorization denied' });
  }

  try {
    let token = accessToken;
    let decoded = verifyToken(accessToken);

    // If access token is invalid/expired, try refresh token
    if (!decoded && refreshToken) {
      const refreshDecoded = verifyToken(refreshToken);
      if (refreshDecoded && refreshDecoded.type === 'refresh') {
        // Check if refresh token is blacklisted
        if (await isTokenBlacklisted(refreshToken)) {
          return res.status(401).json({ error: 'Token has been revoked' });
        }
        decoded = refreshDecoded;
        token = refreshToken;
      }
    }

    if (!decoded) {
      return res.status(401).json({ error: 'Token is not valid' });
    }

    // Check if token is blacklisted
    if (await isTokenBlacklisted(token)) {
      logger.logSecurityEvent('blacklisted_token_attempt', {
        ip: req.ip,
        userAgent: req.get('user-agent'),
        userId: decoded.id
      });
      return res.status(401).json({ error: 'Token has been revoked' });
    }

    // Add user id and token info to request
    req.userId = decoded.id;
    req.tokenId = decoded.tokenId;
    req.tokenType = decoded.type;
    next();
  } catch (err) {
    logger.logSecurityEvent('token_verification_error', {
      ip: req.ip,
      userAgent: req.get('user-agent'),
      error: err.message
    });
    res.status(401).json({ error: 'Token is not valid' });
  }
};