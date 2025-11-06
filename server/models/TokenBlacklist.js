// server/models/TokenBlacklist.js
const mongoose = require('mongoose');

const tokenBlacklistSchema = new mongoose.Schema({
  tokenId: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    index: true
  },
  expiresAt: {
    type: Date,
    required: true,
    index: { expireAfterSeconds: 0 }
  },
  reason: {
    type: String,
    enum: ['logout', 'revoked', 'security'],
    default: 'logout'
  }
}, {
  timestamps: true
});

// Method to check if token is blacklisted
tokenBlacklistSchema.statics.isBlacklisted = async function(tokenId) {
  const blacklisted = await this.findOne({ tokenId });
  return !!blacklisted;
};

// Method to blacklist a token
tokenBlacklistSchema.statics.blacklistToken = async function(tokenId, userId, reason = 'logout') {
  // Get token expiration from JWT (approximate)
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days default
  
  await this.create({
    tokenId,
    userId,
    expiresAt,
    reason
  });
};

// Cleanup old blacklisted tokens
tokenBlacklistSchema.statics.cleanup = async function() {
  await this.deleteMany({ expiresAt: { $lt: new Date() } });
};

module.exports = mongoose.model('TokenBlacklist', tokenBlacklistSchema);

