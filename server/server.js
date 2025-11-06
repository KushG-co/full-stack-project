// server/server.js
const express = require('express');
const mongoose = require('mongoose');
const passport = require('passport');
const session = require('express-session');
const MongoStore = require('connect-mongo');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
require('dotenv').config();

// Import routes
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/user');

// Import middleware
const { apiLimiter } = require('./middleware/rateLimiter');
const { csrfProtection, csrfErrorHandler } = require('./middleware/csrf');
const { sanitizeInput } = require('./middleware/validator');
const logger = require('./utils/logger');

// Import passport config
require('./config/passport')(passport);

const app = express();

// Trust proxy (for rate limiting behind reverse proxy)
app.set('trust proxy', 1);

// MongoDB Connection
mongoose.connect(process.env.MONGO_URI, {
  useNewUrlParser: true,
  useUnifiedTopology: true,
})
.then(() => {
  console.log('✅ MongoDB Connected');
  // Cleanup expired blacklisted tokens on startup
  const TokenBlacklist = require('./models/TokenBlacklist');
  TokenBlacklist.cleanup().catch(console.error);
})
.catch(err => console.error('❌ MongoDB Error:', err));

// Security Headers with Helmet
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"],
    },
  },
  crossOriginEmbedderPolicy: false,
}));

// CORS - Allow credentials from frontend
app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:5173',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

// Middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: false, limit: '10mb' }));
app.use(cookieParser());
app.use(sanitizeInput);

// Express Session
app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  store: MongoStore.create({
    mongoUrl: process.env.MONGO_URI,
    ttl: 10 * 60 // 10 minutes (for OAuth flow)
  }),
  cookie: {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 10 * 60 * 1000 // 10 minutes
  },
  name: 'oauth.sid' // Custom session name
}));

// Passport Middleware
app.use(passport.initialize());
app.use(passport.session());

// Rate limiting (apply to all routes except OAuth callbacks)
app.use('/api/', apiLimiter);

// CSRF Protection (skip for OAuth callbacks and certain auth endpoints)
app.use((req, res, next) => {
  // Skip CSRF for OAuth callbacks and public auth endpoints
  if (
    req.path.startsWith('/api/auth/google/callback') ||
    req.path.startsWith('/api/auth/facebook/callback') ||
    req.path.startsWith('/api/auth/google') ||
    req.path.startsWith('/api/auth/facebook') ||
    req.path === '/api/auth/status' ||
    req.path === '/api/auth/logout' ||
    req.path === '/api/auth/refresh' ||
    req.method === 'GET'
  ) {
    return next();
  }
  csrfProtection(req, res, next);
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/user', userRoutes);

// Health Check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

// CSRF Error Handler
app.use(csrfErrorHandler);

// Global Error Handler
app.use((err, req, res, next) => {
  const correlationId = logger.generateCorrelationId();
  
  logger.logAuthEvent('server_error', {
    correlationId,
    ip: req.ip,
    userAgent: req.get('user-agent'),
    success: false,
    error: err.message,
    stack: process.env.NODE_ENV === 'development' ? err.stack : undefined
  });

  res.status(err.status || 500).json({
    error: err.message || 'Internal Server Error',
    correlationId: process.env.NODE_ENV === 'development' ? correlationId : undefined
  });
});

// 404 Handler
app.use((req, res) => {
  res.status(404).json({
    error: 'Route not found'
  });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📝 Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`🔗 Client URL: ${process.env.CLIENT_URL || 'http://localhost:5173'}`);
});