// server/middleware/csrf.js
const csrf = require('csurf');

// CSRF protection for cookie-based authentication
// Skip CSRF for OAuth callback routes (they use state parameter instead)
const csrfProtection = csrf({
  cookie: {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax'
  }
});

// CSRF error handler
const csrfErrorHandler = (err, req, res, next) => {
  if (err.code !== 'EBADCSRFTOKEN') {
    return next(err);
  }

  res.status(403).json({
    error: 'Invalid CSRF token',
    message: 'Please refresh the page and try again'
  });
};

module.exports = {
  csrfProtection,
  csrfErrorHandler
};

