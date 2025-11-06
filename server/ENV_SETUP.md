# Environment Variables Setup

Create a `.env` file in the `server` directory with the following variables:

```env
# Server Configuration
NODE_ENV=development
PORT=5000
CLIENT_URL=http://localhost:5173

# Database
MONGO_URI=mongodb://localhost:27017/oauth_db

# JWT Configuration
JWT_SECRET=your_jwt_secret_key_change_in_production_min_32_chars
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d

# Session Configuration
SESSION_SECRET=your_session_secret_key_change_in_production_min_32_chars

# Google OAuth
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
GOOGLE_REDIRECT_URI=http://localhost:5000/api/auth/google/callback

# Facebook OAuth (Optional - add when ready)
FACEBOOK_APP_ID=your_facebook_app_id
FACEBOOK_APP_SECRET=your_facebook_app_secret
FACEBOOK_REDIRECT_URI=http://localhost:5000/api/auth/facebook/callback

# Security
CSRF_SECRET=your_csrf_secret_key
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100
```

## Important Notes:

1. **JWT_SECRET** and **SESSION_SECRET**: Generate strong random strings (minimum 32 characters). You can use:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

2. **Google OAuth Redirect URI**: Make sure this exact URI is added in your Google Cloud Console OAuth credentials:
   - Go to [Google Cloud Console](https://console.cloud.google.com/)
   - Navigate to APIs & Services > Credentials
   - Edit your OAuth 2.0 Client ID
   - Add `http://localhost:5000/api/auth/google/callback` to Authorized redirect URIs

3. **MongoDB**: Ensure MongoDB is running locally or use MongoDB Atlas connection string.

4. **Production**: In production, change:
   - `NODE_ENV=production`
   - Update `CLIENT_URL` to your production frontend URL
   - Update all redirect URIs to production URLs
   - Use strong, unique secrets
   - Enable HTTPS (secure cookies will work)

