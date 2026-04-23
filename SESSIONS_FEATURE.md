# User Session Management Feature

## Overview
This feature allows admins to view all active login sessions for any user and remotely logout specific sessions or all sessions for a user. Each session is uniquely identified with device information, IP address, and login details.

## Architecture

### Backend Components

#### 1. Session Model (`backend/model/Session.js`)
Stores all session information with the following fields:

```javascript
{
  user: ObjectId,                    // User ID
  sessionId: String (unique),        // Unique session identifier
  tokenHash: String (unique),        // SHA-256 hash of JWT token
  ipAddress: String,                 // Client IP address
  userAgent: String,                 // Browser/client user agent
  deviceInfo: {
    browser: String,                 // e.g., "Chrome", "Safari"
    os: String,                       // e.g., "Windows 10", "iOS"
    platform: String,                 // "desktop", "mobile", "tablet"
  },
  location: {
    country: String,                 // IP-based geolocation (optional)
    city: String,                    // IP-based geolocation (optional)
    approximate: Boolean,             // true if estimated from IP
  },
  loginAt: Date,                     // Session creation timestamp
  lastActivityAt: Date,              // Last activity timestamp
  expiresAt: Date,                   // JWT token expiration (auto-cleanup)
  isRevoked: Boolean,                // true if invalidated
  revokedAt: Date,                   // Revocation timestamp
  revokedBy: ObjectId,               // Admin user ID who revoked
  revokeReason: String,              // Reason for revocation
}
```

**Features:**
- TTL index: Sessions auto-delete 7 days after creation
- Compound indexes for efficient queries
- Methods: `revoke()`, `isValid()`, `getActiveSessions()`, `revokeAllUserSessions()`

#### 2. Session Service (`backend/utils/sessionService.js`)
Utility functions for session management:

- `createSession(userId, token, tokenExpirySeconds, req)` - Creates session on login
- `isSessionValid(token, userId)` - Validates session (non-critical)
- `revokeSessionByToken(token)` - Revokes session by token
- `updateSessionActivity(token)` - Updates last activity
- `parseDeviceInfo(userAgent)` - Parses browser/OS info using `ua-parser-js`
- `getClientIp(req)` - Extracts IP from request headers
- `hashToken(token)` - Creates SHA-256 hash of JWT

#### 3. Session Routes (`backend/routes/session.routes.js`)
API endpoints:

| Endpoint | Method | Auth | Purpose |
|----------|--------|------|---------|
| `/api/sessions/user/:userId` | GET | Admin | Get all active sessions for a user |
| `/api/sessions/my-sessions` | GET | Authenticated | Get own active sessions |
| `/api/sessions/revoke/:sessionId` | POST | Admin | Revoke specific session |
| `/api/sessions/revoke-all/:userId` | POST | Admin | Revoke all sessions for user |
| `/api/sessions/revoke-all-mine` | POST | Authenticated | Revoke all own sessions (except current) |
| `/api/sessions/logout/:sessionId` | DELETE | Authenticated | User logout own session |
| `/api/sessions/count/:userId` | GET | Admin | Count active sessions |
| `/api/sessions/cleanup` | POST | Admin | Cleanup expired sessions |

#### 4. Auth Route Integration
Login endpoints now create sessions:
- `POST /api/login` - Creates session after password login
- `POST /api/verify-otp` - Creates session after OTP verification

### Frontend Components

#### 1. User Session Management (`Frontend/admin/src/components/UserSessions.jsx`)
Main UI component with features:

- **User Search**: Enter user ID to view their sessions
- **Session Display**: Grid of session cards showing:
  - Browser & OS info
  - Login time & last activity
  - IP address
  - Expiration time
  - Device platform (mobile/desktop indicator)
  
- **Session Actions**:
  - Individual logout button on each session
  - "Logout All Sessions" button for mass logout
  
- **Expandable Details**:
  - Full device information
  - Location (if available)
  - Session ID

#### 2. Styling (`Frontend/admin/src/components/UserSessions.css`)
Professional styling with:
- Responsive grid layout
- Hover effects
- Status badges
- Loading states
- Alert messages

### Integration

#### 1. Sidebar Integration
Added to `app-sidebar.jsx`:
```javascript
{
  title: "Settings",
  icon: Settings,
  children: [
    // ... other items
    { title: "User Sessions", icon: Shield },
  ],
}
```

#### 2. Dashboard Integration
Added routing to `Dashboard.jsx`:
```javascript
case "User Sessions":
  return <UserSessionManagement />;
```

## API Usage

### Get User Sessions (Admin)
```bash
curl -X GET http://localhost:5000/api/sessions/user/USER_ID \
  -H "Authorization: Bearer ADMIN_TOKEN"
```

Response:
```json
{
  "success": true,
  "data": {
    "user": {
      "_id": "user_id",
      "email": "user@example.com",
      "name": "John Doe",
      "phone": "+1234567890"
    },
    "sessions": [
      {
        "_id": "session_id",
        "sessionId": "abc123def456...",
        "loginAt": "2026-04-23T10:30:00Z",
        "lastActivityAt": "2026-04-23T14:45:30Z",
        "expiresAt": "2026-04-30T10:30:00Z",
        "ipAddress": "192.168.1.100",
        "deviceInfo": {
          "browser": "Chrome",
          "os": "Windows 10",
          "platform": "desktop"
        },
        "location": {
          "country": "",
          "city": "",
          "approximate": true
        }
      }
    ],
    "totalActiveSessions": 1
  }
}
```

### Revoke Specific Session (Admin)
```bash
curl -X POST http://localhost:5000/api/sessions/revoke/SESSION_ID \
  -H "Authorization: Bearer ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"reason": "admin_logout"}'
```

### Revoke All Sessions (Admin)
```bash
curl -X POST http://localhost:5000/api/sessions/revoke-all/USER_ID \
  -H "Authorization: Bearer ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"reason": "security_breach"}'
```

### User Logout Own Session
```bash
curl -X DELETE http://localhost:5000/api/sessions/logout/SESSION_ID \
  -H "Authorization: Bearer USER_TOKEN"
```

## Security Features

1. **Unique Session IDs**: Generated cryptographically
2. **Token Hashing**: JWT tokens hashed with SHA-256 for storage
3. **Admin-Only Access**: Session revocation requires admin role
4. **Audit Trail**: Tracks admin who revoked session and reason
3. **Auto-Logout on Password Change** (✅ FIXED - Apr 23, 2026)
   - When admin changes password in Settings → Admin Security
   - ALL sessions are revoked immediately (including current session)
   - Frontend clears the stored auth token and redirects to login
   - Backend `protect` middleware now validates that sessions are not revoked
   - Revoked tokens are rejected with "Your session has been revoked" error
   - This prevents old developer access even if they have the old token
4. **Session Validation**: Every API request now validates token against revoked sessions

## Usage Instructions

### For Admins

1. **Navigate to User Sessions**:
   - Go to Settings → User Sessions in admin panel

2. **Search for a User**:
   - Enter the user's ID or Email
   - Click "Search Sessions"

3. **View Sessions**:
   - See all active sessions in card format
   - Each card shows device, browser, OS, login time, IP address
   - Click "Show Details" to see full session information

4. **Logout a Specific Session**:
   - Click the red logout button on the session card
   - Confirm the action
   - Session is immediately invalidated

5. **Logout All Sessions**:
   - Click "Logout All Sessions" button
   - Confirm to revoke all active sessions for this user
   - User must log in again on all devices

### For Users

1. **View Your Sessions**:
   - Use `/api/sessions/my-sessions` endpoint
   - Integrate into user settings page

2. **Logout a Session**:
   - Call `DELETE /api/sessions/logout/:sessionId`
   - Useful for "logout from other devices" feature

3. **Auto-Logout on Password Change** (Admins only):
   - When admin changes password in Settings → Admin Security
   - All other active sessions are automatically revoked
   - Current session remains active until admin logs out
   - User is redirected to login page after password change
   - Backend endpoint: `POST /api/sessions/revoke-all-mine` (called automatically)

## Environment Setup

### Install Dependencies
```bash
cd backend
npm install ua-parser-js
```

### Environment Variables
No new env variables required. Uses existing:
- `NODE_ENV`: "production" or "development"
- `JWT_SECRET`: For token generation and verification

## Database

### Indexes
```javascript
// Automatic TTL cleanup
{ ttl: 604800 }

// Active sessions lookup
{ user: 1, isRevoked: 1, expiresAt: 1 }

// Last activity tracking
{ user: 1, lastActivityAt: -1 }
```

### Migration (First Run)
MongoDB will create indexes automatically on first use.

## Error Handling

| Error | Status | Message |
|-------|--------|---------|
| User not found | 404 | "User not found" |
| Session not found | 404 | "Session not found" |
| Already revoked | 400 | "Session is already revoked" |
| Unauthorized | 403 | "Unauthorized" |
| Server error | 500 | "Failed to [action]" |

## Performance Considerations

1. **Indexes**: Compound index on (user, isRevoked, expiresAt) ensures fast queries
2. **TTL Index**: Automatic cleanup prevents unbounded growth
3. **Lean Queries**: Uses `.lean()` for read-only operations
4. **Pagination**: Currently returns all sessions; add pagination if needed for high-activity users

## Future Enhancements

1. **Geolocation**: Integrate with MaxMind or IPStack for accurate location
2. **Pagination**: Add limit/skip for users with many sessions
3. **Filters**: Filter by device type, browser, OS, date range
4. **Activity Timeline**: Show detailed activity log within session
5. **Device Naming**: Allow users to name devices ("Work Laptop", "Mobile Phone")
6. **Suspicious Activity Alerts**: Detect unusual login patterns
7. **Session Limits**: Enforce max concurrent sessions per user
8. **Session PIN**: Require PIN to revoke sessions for users

## Testing

### Test Scenarios

1. **Create Session**
   - Login with credentials
   - Verify session created in database
   - Check device info parsed correctly

2. **List Sessions**
   - Admin fetches user sessions
   - Verify all active sessions displayed
   - Check filtering of revoked/expired

3. **Revoke Session**
   - Logout specific session
   - Verify token no longer valid
   - Check isRevoked flag set

4. **Revoke All**
   - Logout all sessions
   - Verify all marked as revoked
   - Test user must re-login everywhere

5. **Permission Check**
   - Non-admin cannot revoke other user's sessions
   - Users can only logout their own sessions

## Files Modified/Created

### New Files
- `backend/model/Session.js` - Session schema and methods
- `backend/routes/session.routes.js` - Session APIs
- `backend/utils/sessionService.js` - Session utilities
- `Frontend/admin/src/components/UserSessions.jsx` - Admin UI component
- `Frontend/admin/src/components/UserSessions.css` - Component styling

### Modified Files
- `backend/package.json` - Added `ua-parser-js` dependency
- `backend/routes/authRoutes.js` - Added session creation on login
- `backend/index.js` - Added session routes middleware
- `Frontend/admin/src/components/app-sidebar.jsx` - Added User Sessions menu item
- `Frontend/admin/src/pages/Dashboard.jsx` - Added session component routing

## Deployment Checklist

- [ ] Run `npm install ua-parser-js` in backend
- [ ] Test session creation on login
- [ ] Verify admin can fetch user sessions
- [ ] Test individual session logout
- [ ] Test revoke all sessions
- [ ] Verify indexing is correct
- [ ] Test error handling
- [ ] Deploy to production

