// server/config/passport.js
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const FacebookStrategy = require('passport-facebook').Strategy;
const User = require('../models/User');
const logger = require('../utils/logger');
const { verifyNonce } = require('../utils/stateManager');

module.exports = function(passport) {
  
  // Serialize user for session
  passport.serializeUser((user, done) => {
    done(null, user.id);
  });

  // Deserialize user from session
  passport.deserializeUser(async (id, done) => {
    try {
      const user = await User.findById(id);
      done(null, user);
    } catch (err) {
      done(err, null);
    }
  });

  // Google OAuth Strategy
  passport.use(new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: process.env.GOOGLE_REDIRECT_URI || '/api/auth/google/callback',
    scope: ['profile', 'email', 'openid']
  },
  async (accessToken, refreshToken, profile, done) => {
    const correlationId = profile._json?.correlationId || logger.generateCorrelationId();
    
    try {
      const email = profile.emails[0]?.value;
      if (!email) {
        logger.logAuthEvent('oauth_error', {
          correlationId,
          provider: 'google',
          success: false,
          error: 'No email provided'
        });
        return done(new Error('No email provided by Google'), null);
      }

      const providerId = profile.id;
      const isFirstTime = false;

      // Check if user exists with this provider
      let user = await User.findOne({
        'providers.provider': 'google',
        'providers.providerId': providerId
      });

      if (user) {
        // Update profile info and last login
        user.name = profile.displayName || user.name;
        user.avatar = profile.photos[0]?.value || user.avatar;
        user.lastLogin = new Date();
        await user.save();
        
        logger.logAuthEvent('oauth_login', {
          correlationId,
          provider: 'google',
          userId: user._id.toString(),
          success: true
        });
        
        return done(null, { ...user.toObject(), isFirstTime: false });
      }

      // Check if user exists with same email (link accounts)
      user = await User.findOne({ email });

      if (user) {
        // Check if Google provider already linked
        const hasGoogle = user.providers.some(p => p.provider === 'google');
        if (hasGoogle) {
          logger.logAuthEvent('oauth_error', {
            correlationId,
            provider: 'google',
            userId: user._id.toString(),
            success: false,
            error: 'Provider already linked'
          });
          return done(new Error('Provider already linked'), null);
        }

        // Add Google provider to existing user
        user.providers.push({
          provider: 'google',
          providerId,
          email,
          connectedAt: new Date()
        });
        user.name = profile.displayName || user.name;
        user.avatar = profile.photos[0]?.value || user.avatar;
        user.lastLogin = new Date();
        await user.save();
        
        logger.logAuthEvent('oauth_account_linked', {
          correlationId,
          provider: 'google',
          userId: user._id.toString(),
          success: true
        });
        
        return done(null, { ...user.toObject(), isFirstTime: false });
      }

      // Create new user
      user = await User.create({
        email,
        name: profile.displayName,
        avatar: profile.photos[0]?.value || '',
        providers: [{
          provider: 'google',
          providerId,
          email,
          connectedAt: new Date()
        }],
        role: 'user',
        lastLogin: new Date()
      });

      logger.logAuthEvent('oauth_signup', {
        correlationId,
        provider: 'google',
        userId: user._id.toString(),
        success: true
      });

      done(null, { ...user.toObject(), isFirstTime: true });
    } catch (err) {
      logger.logAuthEvent('oauth_error', {
        correlationId,
        provider: 'google',
        success: false,
        error: err.message
      });
      done(err, null);
    }
  }));

  // Facebook OAuth Strategy (only if credentials provided)
  if (process.env.FACEBOOK_APP_ID && process.env.FACEBOOK_APP_SECRET) {
    passport.use(new FacebookStrategy({
      clientID: process.env.FACEBOOK_APP_ID,
      clientSecret: process.env.FACEBOOK_APP_SECRET,
      callbackURL: process.env.FACEBOOK_REDIRECT_URI || '/api/auth/facebook/callback',
      profileFields: ['id', 'emails', 'name', 'picture.type(large)']
    },
  async (accessToken, refreshToken, profile, done) => {
    const correlationId = logger.generateCorrelationId();
    
    try {
      const email = profile.emails?.[0]?.value;
      if (!email) {
        logger.logAuthEvent('oauth_error', {
          correlationId,
          provider: 'facebook',
          success: false,
          error: 'No email provided'
        });
        return done(new Error('No email provided by Facebook'), null);
      }

      const providerId = profile.id;

      // Check if user exists with this provider
      let user = await User.findOne({
        'providers.provider': 'facebook',
        'providers.providerId': providerId
      });

      if (user) {
        // Update profile info and last login
        const fullName = `${profile.name?.givenName || ''} ${profile.name?.familyName || ''}`.trim();
        user.name = fullName || user.name;
        user.avatar = profile.photos?.[0]?.value || user.avatar;
        user.lastLogin = new Date();
        await user.save();
        
        logger.logAuthEvent('oauth_login', {
          correlationId,
          provider: 'facebook',
          userId: user._id.toString(),
          success: true
        });
        
        return done(null, { ...user.toObject(), isFirstTime: false });
      }

      // Check if user exists with same email (link accounts)
      user = await User.findOne({ email });

      if (user) {
        // Check if Facebook provider already linked
        const hasFacebook = user.providers.some(p => p.provider === 'facebook');
        if (hasFacebook) {
          logger.logAuthEvent('oauth_error', {
            correlationId,
            provider: 'facebook',
            userId: user._id.toString(),
            success: false,
            error: 'Provider already linked'
          });
          return done(new Error('Provider already linked'), null);
        }

        // Add Facebook provider to existing user
        const fullName = `${profile.name?.givenName || ''} ${profile.name?.familyName || ''}`.trim();
        user.providers.push({
          provider: 'facebook',
          providerId,
          email,
          connectedAt: new Date()
        });
        user.name = fullName || user.name;
        user.avatar = profile.photos?.[0]?.value || user.avatar;
        user.lastLogin = new Date();
        await user.save();
        
        logger.logAuthEvent('oauth_account_linked', {
          correlationId,
          provider: 'facebook',
          userId: user._id.toString(),
          success: true
        });
        
        return done(null, { ...user.toObject(), isFirstTime: false });
      }

      // Create new user
      const fullName = `${profile.name?.givenName || ''} ${profile.name?.familyName || ''}`.trim();
      user = await User.create({
        email,
        name: fullName,
        avatar: profile.photos?.[0]?.value || '',
        providers: [{
          provider: 'facebook',
          providerId,
          email,
          connectedAt: new Date()
        }],
        role: 'user',
        lastLogin: new Date()
      });

      logger.logAuthEvent('oauth_signup', {
        correlationId,
        provider: 'facebook',
        userId: user._id.toString(),
        success: true
      });

      done(null, { ...user.toObject(), isFirstTime: true });
    } catch (err) {
      logger.logAuthEvent('oauth_error', {
        correlationId,
        provider: 'facebook',
        success: false,
        error: err.message
      });
      done(err, null);
    }
  }));
  }
};