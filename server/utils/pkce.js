// server/utils/pkce.js
const crypto = require('crypto');

/**
 * Generate PKCE code verifier and challenge
 * @returns {Object} { codeVerifier, codeChallenge, codeChallengeMethod }
 */
function generatePKCE() {
  // Generate a random code verifier (43-128 characters)
  const codeVerifier = crypto
    .randomBytes(32)
    .toString('base64url')
    .slice(0, 43);

  // Generate code challenge using SHA256
  const codeChallenge = crypto
    .createHash('sha256')
    .update(codeVerifier)
    .digest('base64url');

  return {
    codeVerifier,
    codeChallenge,
    codeChallengeMethod: 'S256'
  };
}

/**
 * Verify code verifier against code challenge
 * @param {string} codeVerifier - The code verifier
 * @param {string} codeChallenge - The stored code challenge
 * @returns {boolean} - True if verifier matches challenge
 */
function verifyPKCE(codeVerifier, codeChallenge) {
  const computedChallenge = crypto
    .createHash('sha256')
    .update(codeVerifier)
    .digest('base64url');
  
  return computedChallenge === codeChallenge;
}

module.exports = {
  generatePKCE,
  verifyPKCE
};

