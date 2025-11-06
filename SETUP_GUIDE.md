# OAuth2 Social Login - Complete Setup Guide

## Overview

This is a comprehensive OAuth2 social login implementation for MERN stack with:
- ✅ Authorization Code flow with state validation
- ✅ Secure JWT tokens (access + refresh) in httpOnly cookies
- ✅ PKCE support (ready for implementation)
- ✅ Account linking/unlinking
- ✅ CSRF protection
- ✅ Rate limiting
- ✅ Structured logging
- ✅ Token blacklisting
- ✅ Security hardening

## Prerequisites

- Node.js >= 18.0.0
- npm >= 9.0.0
- MongoDB >= 5.0 (local or Atlas)

## Quick Start

### 1. Backend Setup

```bash
cd server
npm install
```

Create `.env` file (see `server/ENV_SETUP.md` for details):

```env
NODE_ENV=development
PORT=5000
CLIENT_URL=http://localhost:5173
MONGO_URI=mongodb://localhost:27017/oauth_db
JWT_SECRET=<generate_strong_secret>
SESSION_SECRET=<generate_strong_secret>
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
GOOGLE_REDIRECT_URI=http://localhost:5000/api/auth/google/callback
```

### 2. Frontend Setup

```bash
cd client
npm install
```

Create `.env` file:

```env
VITE_API_URL=http://localhost:5000/api
```

### 3. Start MongoDB

```bash
# Local MongoDB
mongod

# Or use Docker
docker run -d -p 27017:27017 mongo
```

### 4. Run the Application

**Backend:**
```bash
cd server
npm run dev
```

**Frontend:**
```bash
cd client
npm run dev
```

### 5. Configure Google OAuth

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Navigate to **APIs & Services** > **Credentials**
3. Find your OAuth 2.0 Client ID
4. Add to **Authorized redirect URIs**:
   - `http://localhost:5000/api/auth/google/callback`
5. For production, add your production callback URL

## Features Implemented

### Security Features

1. **State Parameter Validation**
   - Prevents CSRF attacks
   - One-time use tokens
   - 10-minute expiration

2. **JWT Token Strategy**
   - Short-lived access tokens (15 minutes)
   - Long-lived refresh tokens (7 days)
   - httpOnly cookies (XSS protection)
   - SameSite: lax (CSRF protection)

3. **Token Blacklisting**
   - Secure logout
   - Token revocation
   - Automatic cleanup

4. **Rate Limiting**
   - General API: 100 requests/15 minutes
   - Auth endpoints: 5 requests/15 minutes
   - OAuth callbacks: 10 requests/15 minutes

5. **CSRF Protection**
   - csurf middleware
   - Exempts OAuth callbacks (uses state instead)

6. **Security Headers**
   - Helmet.js configured
   - Content Security Policy
   - XSS protection

7. **Input Validation**
   - express-validator
   - Input sanitization
   - Profile update validation

### OAuth Flow

1. User clicks "Continue with Google/Facebook"
2. Backend generates state and nonce
3. Redirects to OAuth provider
4. User authorizes
5. Callback validates state
6. Creates/updates user account
7. Generates JWT token pair
8. Sets httpOnly cookies
9. Redirects to frontend

### Account Management

- **First-time signup**: Creates new user
- **Returning user**: Updates last login
- **Account linking**: Links provider to existing account
- **Provider unlinking**: Removes provider (if not last)

### Logging & Observability

- Structured JSON logs
- Correlation IDs for tracing
- Authentication metrics
- Security event logging

## API Endpoints

### Authentication

- `GET /api/auth/google` - Initiate Google OAuth
- `GET /api/auth/google/callback` - Google callback
- `GET /api/auth/facebook` - Initiate Facebook OAuth
- `GET /api/auth/facebook/callback` - Facebook callback
- `POST /api/auth/refresh` - Refresh access token
- `POST /api/auth/logout` - Logout (blacklist tokens)
- `GET /api/auth/status` - Check auth status
- `GET /api/auth/metrics` - Get auth metrics (admin)

### User (Protected)

- `GET /api/user/profile` - Get user profile
- `PUT /api/user/profile` - Update profile
- `DELETE /api/user/provider/:provider` - Unlink provider

## Frontend Integration

The frontend automatically:
- Handles token refresh on 401 errors
- Manages authentication state
- Shows error messages
- Redirects on logout

## Production Deployment

### Backend Checklist

1. Set `NODE_ENV=production`
2. Update `CLIENT_URL` to production URL
3. Update OAuth redirect URIs in provider consoles
4. Use strong, unique secrets
5. Enable HTTPS
6. Use MongoDB Atlas or secure database
7. Configure reverse proxy (nginx)
8. Set up monitoring and logging

### Environment Variables (Production)

```env
NODE_ENV=production
PORT=5000
CLIENT_URL=https://yourdomain.com
MONGO_URI=mongodb+srv://...
JWT_SECRET=<strong_secret>
SESSION_SECRET=<strong_secret>
GOOGLE_REDIRECT_URI=https://yourdomain.com/api/auth/google/callback
```

## Troubleshooting

### "Redirect URI mismatch"
- Verify exact URI in Google Cloud Console
- Check `GOOGLE_REDIRECT_URI` in `.env`

### CORS Errors
- Verify `CLIENT_URL` in backend `.env`
- Check `VITE_API_URL` in frontend `.env`
- Ensure `withCredentials: true` in axios

### Session Not Persisting
- Check cookie settings
- Verify `httpOnly` and `sameSite` settings
- Check browser cookie settings

### MongoDB Connection Failed
- Verify MongoDB is running
- Check `MONGO_URI` in `.env`
- Test connection: `mongosh <MONGO_URI>`

## Security Best Practices

1. **Never commit `.env` files**
2. **Use strong secrets** (32+ characters)
3. **Enable HTTPS in production**
4. **Regular security updates**
5. **Monitor authentication logs**
6. **Implement account lockout** (future)
7. **Add 2FA** (future)

## Architecture

```
Frontend (React)
    ↓
Backend (Express)
    ↓
Passport.js (OAuth Strategies)
    ↓
MongoDB (User Data, Token Blacklist)
```

## Next Steps

- [ ] Add GitHub OAuth provider
- [ ] Implement email/password fallback
- [ ] Add two-factor authentication
- [ ] Create admin dashboard
- [ ] Add role-based permissions
- [ ] Implement activity logs
- [ ] Add email verification

## Support

For issues or questions, check:
- Server logs: `server/` directory
- Frontend console: Browser DevTools
- Authentication metrics: `GET /api/auth/metrics`

