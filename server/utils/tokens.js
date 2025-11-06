// server/utils/tokens.js
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const TokenBlacklist = require('../models/TokenBlacklist');

/**
 * Generate JWT token ID for blacklisting
 */
function generateTokenId() {
  return crypto.randomBytes(16).toString('hex');
}

/**
 * Generate access token (short-lived)
 */
function generateAccessToken(userId, tokenId) {
  return jwt.sign(
    {
      id: userId,
      tokenId,
      type: 'access'
    },
    process.env.JWT_SECRET,
    {
      expiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m'
    }
  );
}

/**
 * Generate refresh token (long-lived)
 */
function generateRefreshToken(userId, tokenId) {
  return jwt.sign(
    {
      id: userId,
      tokenId,
      type: 'refresh'
    },
    process.env.JWT_SECRET,
    {
      expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d'
    }
  );
}

/**
 * Generate token pair (access + refresh)
 */
function generateTokenPair(userId) {
  const tokenId = generateTokenId();
  
  return {
    accessToken: generateAccessToken(userId, tokenId),
    refreshToken: generateRefreshToken(userId, tokenId),
    tokenId
  };
}

/**
 * Verify and decode token
 */
function verifyToken(token) {
  try {
    return jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    return null;
  }
}

/**
 * Check if token is blacklisted
 */
async function isTokenBlacklisted(token) {
  const decoded = verifyToken(token);
  if (!decoded || !decoded.tokenId) {
    return true; // Invalid token is considered blacklisted
  }
  
  return await TokenBlacklist.isBlacklisted(decoded.tokenId);
}

/**
 * Blacklist a token
 */
async function blacklistToken(token, userId, reason = 'logout') {
  const decoded = verifyToken(token);
  if (!decoded || !decoded.tokenId) {
    return false;
  }
  
  await TokenBlacklist.blacklistToken(decoded.tokenId, userId, reason);
  return true;
}

/**
 * Refresh access token using refresh token
 */
async function refreshAccessToken(refreshToken) {
  const decoded = verifyToken(refreshToken);
  
  if (!decoded || decoded.type !== 'refresh') {
    throw new Error('Invalid refresh token');
  }

  // Check if refresh token is blacklisted
  if (await isTokenBlacklisted(refreshToken)) {
    throw new Error('Refresh token has been revoked');
  }

  // Generate new access token with same tokenId
  return generateAccessToken(decoded.id, decoded.tokenId);
}

module.exports = {
  generateTokenPair,
  verifyToken,
  isTokenBlacklisted,
  blacklistToken,
  refreshAccessToken
};

