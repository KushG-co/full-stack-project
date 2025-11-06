// server/utils/stateManager.js
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');

// In-memory store for OAuth state (in production, use Redis)
const stateStore = new Map();
const NONCE_STORE = new Map();

// Cleanup expired states every 10 minutes
setInterval(() => {
  const now = Date.now();
  for (const [key, value] of stateStore.entries()) {
    if (value.expiresAt < now) {
      stateStore.delete(key);
    }
  }
  for (const [key, value] of NONCE_STORE.entries()) {
    if (value.expiresAt < now) {
      NONCE_STORE.delete(key);
    }
  }
}, 10 * 60 * 1000);

/**
 * Generate and store OAuth state
 * @param {string} provider - OAuth provider name
 * @param {string} redirectUri - Optional redirect URI
 * @returns {string} - State token
 */
function generateState(provider, redirectUri = null) {
  const state = crypto.randomBytes(32).toString('hex');
  const correlationId = uuidv4();
  
  stateStore.set(state, {
    provider,
    redirectUri,
    correlationId,
    createdAt: Date.now(),
    expiresAt: Date.now() + 10 * 60 * 1000 // 10 minutes
  });

  return state;
}

/**
 * Verify and consume OAuth state
 * @param {string} state - State token to verify
 * @returns {Object|null} - State data or null if invalid
 */
function verifyState(state) {
  const stateData = stateStore.get(state);
  
  if (!stateData) {
    return null;
  }

  if (stateData.expiresAt < Date.now()) {
    stateStore.delete(state);
    return null;
  }

  // Consume state (one-time use)
  stateStore.delete(state);
  return stateData;
}

/**
 * Generate and store nonce for ID token validation
 * @param {string} state - Associated state
 * @returns {string} - Nonce value
 */
function generateNonce(state) {
  const nonce = crypto.randomBytes(16).toString('base64url');
  
  NONCE_STORE.set(nonce, {
    state,
    createdAt: Date.now(),
    expiresAt: Date.now() + 10 * 60 * 1000 // 10 minutes
  });

  return nonce;
}

/**
 * Verify and consume nonce
 * @param {string} nonce - Nonce to verify
 * @param {string} expectedState - Expected state
 * @returns {boolean} - True if valid
 */
function verifyNonce(nonce, expectedState) {
  const nonceData = NONCE_STORE.get(nonce);
  
  if (!nonceData) {
    return false;
  }

  if (nonceData.expiresAt < Date.now()) {
    NONCE_STORE.delete(nonce);
    return false;
  }

  if (nonceData.state !== expectedState) {
    NONCE_STORE.delete(nonce);
    return false;
  }

  // Consume nonce (one-time use)
  NONCE_STORE.delete(nonce);
  return true;
}

module.exports = {
  generateState,
  verifyState,
  generateNonce,
  verifyNonce
};

