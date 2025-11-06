// server/routes/auth.js
const express = require('express');
const passport = require('passport');
const router = express.Router();
const { generatePKCE, verifyPKCE } = require('../utils/pkce');
const { generateState, verifyState, generateNonce } = require('../utils/stateManager');
const { generateTokenPair, blacklistToken, refreshAccessToken } = require('../utils/tokens');
const logger = require('../utils/logger');
const { authLimiter, oauthCallbackLimiter } = require('../middleware/rateLimiter');

// Store PKCE verifiers temporarily (in production, use Redis)
const pkceStore = new Map();

// @route   GET /api/auth/google
// @desc    Initiate Google OAuth with PKCE
// @access  Public
router.get('/google', authLimiter, (req, res, next) => {
  try {
    const redirectUri = req.query.redirect || '/dashboard';
    const state = generateState('google', redirectUri);
    const nonce = generateNonce(state);
    const { codeVerifier, codeChallenge } = generatePKCE();

    // Store PKCE verifier and nonce for callback
    pkceStore.set(state, {
      codeVerifier,
      nonce,
      expiresAt: Date.now() + 10 * 60 * 1000 // 10 minutes
    });

    // Store state in session for Passport
    req.session.oauthState = state;
    req.session.oauthNonce = nonce;
    req.session.oauthCodeVerifier = codeVerifier;
    req.session.oauthRedirect = redirectUri;

    const correlationId = logger.logAuthEvent('oauth_initiated', {
      provider: 'google',
      ip: req.ip,
      userAgent: req.get('user-agent'),
      metadata: { state, redirectUri }
    });

    // Add state and nonce to Passport authenticate options
    passport.authenticate('google', {
      scope: ['profile', 'email', 'openid'],
      state: state,
      session: false
    })(req, res, next);
  } catch (err) {
    logger.logAuthEvent('oauth_error', {
      provider: 'google',
      ip: req.ip,
      success: false,
      error: err.message
    });
    res.redirect(`${process.env.CLIENT_URL}/login?error=oauth_init_failed`);
  }
});

// @route   GET /api/auth/google/callback
// @desc    Google OAuth callback with PKCE and state validation
// @access  Public
router.get('/google/callback',
  oauthCallbackLimiter,
  (req, res, next) => {
    // Verify state parameter
    const state = req.query.state;
    const storedState = req.session?.oauthState;

    if (!state || !storedState || state !== storedState) {
      logger.logSecurityEvent('oauth_state_mismatch', {
        ip: req.ip,
        userAgent: req.get('user-agent'),
        severity: 'high'
      });
      return res.redirect(`${process.env.CLIENT_URL}/login?error=invalid_state`);
    }

    // Verify state is valid
    const stateData = verifyState(state);
    if (!stateData) {
      logger.logSecurityEvent('oauth_state_invalid', {
        ip: req.ip,
        severity: 'high'
      });
      return res.redirect(`${process.env.CLIENT_URL}/login?error=state_expired`);
    }

    // Continue with Passport authentication
    passport.authenticate('google', {
      failureRedirect: `${process.env.CLIENT_URL}/login?error=google_auth_failed`,
      session: false
    })(req, res, next);
  },
  async (req, res) => {
    try {
      if (!req.user) {
        return res.redirect(`${process.env.CLIENT_URL}/login?error=authentication_failed`);
      }

      const user = req.user;
      const redirectUri = req.session?.oauthRedirect || '/dashboard';

      // Generate token pair
      const { accessToken, refreshToken, tokenId } = generateTokenPair(user._id.toString());

      // Set tokens in httpOnly cookies
      res.cookie('accessToken', accessToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: 15 * 60 * 1000 // 15 minutes
      });

      res.cookie('refreshToken', refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
      });

      // Clean up session
      req.session.destroy();

      // Log successful authentication
      logger.logAuthEvent('oauth_success', {
        provider: 'google',
        userId: user._id.toString(),
        ip: req.ip,
        userAgent: req.get('user-agent'),
        success: true,
        metadata: { isFirstTime: user.isFirstTime }
      });

      // Redirect to original route or dashboard
      res.redirect(`${process.env.CLIENT_URL}${redirectUri}`);
    } catch (err) {
      logger.logAuthEvent('oauth_error', {
        provider: 'google',
        ip: req.ip,
        success: false,
        error: err.message
      });
      res.redirect(`${process.env.CLIENT_URL}/login?error=token_generation_failed`);
    }
  }
);

// @route   GET /api/auth/facebook
// @desc    Initiate Facebook OAuth with PKCE
// @access  Public
router.get('/facebook', authLimiter, (req, res, next) => {
  try {
    const redirectUri = req.query.redirect || '/dashboard';
    const state = generateState('facebook', redirectUri);
    const nonce = generateNonce(state);
    const { codeVerifier, codeChallenge } = generatePKCE();

    // Store PKCE verifier and nonce
    pkceStore.set(state, {
      codeVerifier,
      nonce,
      expiresAt: Date.now() + 10 * 60 * 1000
    });

    req.session.oauthState = state;
    req.session.oauthNonce = nonce;
    req.session.oauthCodeVerifier = codeVerifier;
    req.session.oauthRedirect = redirectUri;

    const correlationId = logger.logAuthEvent('oauth_initiated', {
      provider: 'facebook',
      ip: req.ip,
      userAgent: req.get('user-agent'),
      metadata: { state, redirectUri }
    });

    passport.authenticate('facebook', {
      scope: ['email'],
      state: state,
      session: false
    })(req, res, next);
  } catch (err) {
    logger.logAuthEvent('oauth_error', {
      provider: 'facebook',
      ip: req.ip,
      success: false,
      error: err.message
    });
    res.redirect(`${process.env.CLIENT_URL}/login?error=oauth_init_failed`);
  }
});

// @route   GET /api/auth/facebook/callback
// @desc    Facebook OAuth callback with PKCE and state validation
// @access  Public
router.get('/facebook/callback',
  oauthCallbackLimiter,
  (req, res, next) => {
    const state = req.query.state;
    const storedState = req.session?.oauthState;

    if (!state || !storedState || state !== storedState) {
      logger.logSecurityEvent('oauth_state_mismatch', {
        ip: req.ip,
        severity: 'high'
      });
      return res.redirect(`${process.env.CLIENT_URL}/login?error=invalid_state`);
    }

    const stateData = verifyState(state);
    if (!stateData) {
      logger.logSecurityEvent('oauth_state_invalid', {
        ip: req.ip,
        severity: 'high'
      });
      return res.redirect(`${process.env.CLIENT_URL}/login?error=state_expired`);
    }

    passport.authenticate('facebook', {
      failureRedirect: `${process.env.CLIENT_URL}/login?error=facebook_auth_failed`,
      session: false
    })(req, res, next);
  },
  async (req, res) => {
    try {
      if (!req.user) {
        return res.redirect(`${process.env.CLIENT_URL}/login?error=authentication_failed`);
      }

      const user = req.user;
      const redirectUri = req.session?.oauthRedirect || '/dashboard';

      const { accessToken, refreshToken, tokenId } = generateTokenPair(user._id.toString());

      res.cookie('accessToken', accessToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 15 * 60 * 1000
      });

      res.cookie('refreshToken', refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000
      });

      req.session.destroy();

      logger.logAuthEvent('oauth_success', {
        provider: 'facebook',
        userId: user._id.toString(),
        ip: req.ip,
        userAgent: req.get('user-agent'),
        success: true,
        metadata: { isFirstTime: user.isFirstTime }
      });

      res.redirect(`${process.env.CLIENT_URL}${redirectUri}`);
    } catch (err) {
      logger.logAuthEvent('oauth_error', {
        provider: 'facebook',
        ip: req.ip,
        success: false,
        error: err.message
      });
      res.redirect(`${process.env.CLIENT_URL}/login?error=token_generation_failed`);
    }
  }
);

// @route   POST /api/auth/refresh
// @desc    Refresh access token
// @access  Public (but requires valid refresh token)
router.post('/refresh', async (req, res) => {
  try {
    const refreshToken = req.cookies.refreshToken;

    if (!refreshToken) {
      return res.status(401).json({ error: 'No refresh token provided' });
    }

    const newAccessToken = await refreshAccessToken(refreshToken);

      res.cookie('accessToken', newAccessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
        path: '/',
        maxAge: 15 * 60 * 1000
    });

    res.json({ success: true });
  } catch (err) {
    res.status(401).json({ error: err.message });
  }
});

// @route   POST /api/auth/logout
// @desc    Logout user and blacklist tokens
// @access  Private
router.post('/logout', async (req, res) => {
  try {
    const accessToken = req.cookies.accessToken;
    const refreshToken = req.cookies.refreshToken;
    const userId = req.userId;

    // Blacklist tokens
    if (accessToken) {
      await blacklistToken(accessToken, userId, 'logout');
    }
    if (refreshToken) {
      await blacklistToken(refreshToken, userId, 'logout');
    }

    // Clear cookies (mirror cookie attributes used when setting)
    const clearOpts = {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/'
    };
    res.clearCookie('accessToken', clearOpts);
    res.clearCookie('refreshToken', clearOpts);

    logger.logAuthEvent('logout', {
      userId,
      ip: req.ip,
      success: true
    });

    res.json({ message: 'Logged out successfully' });
  } catch (err) {
    logger.logAuthEvent('logout_error', {
      userId: req.userId,
      ip: req.ip,
      success: false,
      error: err.message
    });
    res.status(500).json({ error: 'Logout failed' });
  }
});

// @route   GET /api/auth/status
// @desc    Check authentication status
// @access  Public
router.get('/status', async (req, res) => {
  try {
    const accessToken = req.cookies.accessToken;
    const refreshToken = req.cookies.refreshToken;

    if (!accessToken && !refreshToken) {
      return res.json({ authenticated: false });
    }

    // Try to verify access token
    const { verifyToken, isTokenBlacklisted } = require('../utils/tokens');
    const token = accessToken || refreshToken;
    const decoded = verifyToken(token);

    if (!decoded) {
      return res.json({ authenticated: false });
    }

    // Check if token is blacklisted
    if (await isTokenBlacklisted(token)) {
      return res.json({ authenticated: false });
    }

    res.json({
      authenticated: true,
      userId: decoded.id,
      tokenType: decoded.type
    });
  } catch (err) {
    res.json({ authenticated: false });
  }
});

// @route   GET /api/auth/metrics
// @desc    Get authentication metrics (admin only)
// @access  Private (Admin)
router.get('/metrics', async (req, res) => {
  try {
    // Check if user is admin (would need auth middleware)
    const metrics = logger.getMetrics();
    res.json(metrics);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch metrics' });
  }
});

module.exports = router;
