# Proof of Spend - Implementation Guide

This directory contains the **backend API** for the Proof of Spend verification system. This guide covers setting up and using both the backend and the React widget.

## Quick Start

### Backend Setup

```bash
cd proof-of-spend
bun install
cp .env.example .env.local
# Edit .env.local with your settings

# Initialize database
make migrate
make seed

# Start development server
make up
```

Server runs on `http://localhost:3000`

### Widget Setup

```bash
cd proof-of-spend-widget
bun install

# Development
npm run dev

# Build library
npm run build
```

## Architecture

### Backend (proof-of-spend/)

**OAuth 2.0 Authorization Code Flow** for server-to-server integrations:

```
Developer App → Redirects to /oauth/authorize
  ↓
User completes annotation tasks
  ↓
Authorization code generated
  ↓
Developer exchanges code for JWT token
  ↓
JWT contains user verification data
```

**API Endpoints:**

- `POST /oauth/clients/register` - Register new OAuth client
- `GET /oauth/authorize` - Authorization endpoint
- `POST /oauth/authorize` - Generate auth code
- `POST /oauth/token` - Exchange code for JWT
- `POST /oauth/token/verify` - Verify token
- `POST /oauth/token/revoke` - Revoke token
- `GET /oauth/clients` - List clients
- `PUT /oauth/clients/:id` - Update client
- `DELETE /oauth/clients/:id` - Delete client
- `POST /oauth/clients/:id/rotate-secret` - Rotate secret

**Database:**

- `users` - Verified users
- `annotationTasks` - Task templates
- `verificationChallenges` - In-progress verifications
- `annotations` - User responses
- `oauthClients` - Registered applications
- `oauthAuthorizationCodes` - Short-lived codes (5 min)
- `oauthAccessTokens` - Token audit trail
- `oauthRefreshTokens` - Refresh token storage

### Widget (proof-of-spend-widget/)

**Embeddable React component** for client-side integrations:

```
npm install @proof-of-spend/widget
```

**React Integration:**

```typescript
import { ProofOfSpendWidget } from '@proof-of-spend/widget';
import '@proof-of-spend/widget/styles.css';

<ProofOfSpendWidget
  apiUrl="https://api.proof-of-spend.com"
  apiKey="pk_live_abc123"
  onVerified={(token) => console.log(token)}
  theme={{ primaryColor: '#3b82f6' }}
/>
```

**Iframe Integration:**

```html
<iframe src="https://cdn.proof-of-spend.com/widget/iframe.html"></iframe>

<script>
window.addEventListener('message', (event) => {
  if (event.data.type === 'PROOF_OF_SPEND_VERIFIED') {
    console.log('Verified!', event.data.token);
  }
});
</script>
```

## Development Workflow

### Backend Testing

```bash
cd proof-of-spend

# Run all tests
make test

# Run specific test file
bun test tests/integration/oauth-flow.test.ts

# Watch mode
bun test --watch
```

### Widget Testing

```bash
cd proof-of-spend-widget

# Run all tests
npm run test

# Watch mode
npm run test:watch

# Type check
npm run typecheck
```

### Building Widget

```bash
cd proof-of-spend-widget

# Build for npm package
npm run build

# Check before publishing
npm run build:check
```

## Security Considerations

### Backend

1. **PKCE Required** for public clients (mobile/SPA)
2. **JWT Signing** - HS256 with shared secret
3. **Authorization Code** - 5 minute TTL, single-use, tied to client_id + redirect_uri
4. **Client Secrets** - Bcrypt hashed (cost 12)
5. **Rate Limiting** - Per-client token limits
6. **Redirect URI** - Exact match, HTTPS only (except localhost)

### Widget

1. **API Key Handling** - Never expose sensitive keys in client code
2. **CORS** - Properly configure allowed origins
3. **XSS Prevention** - Sanitize all user input
4. **HTTPS** - Use only in production
5. **Iframe Sandboxing** - Use appropriate sandbox attributes

## Configuration

### Backend (.env)

```bash
# Server
PORT=3000
NODE_ENV=development

# Database
DATABASE_URL=proof-of-spend.db

# JWT
JWT_SECRET=your-secret-key-change-in-production

# LLM Providers (for verification)
OPENROUTER_API_KEY=
OPENAI_API_KEY=
ANTHROPIC_API_KEY=

# Verification
VERIFICATION_COST_CENTS=5
VERIFICATION_TIMEOUT_MINUTES=15
```

### Widget Props

```typescript
interface ProofOfSpendWidgetProps {
  // Required
  apiUrl: string;
  apiKey: string;

  // Callbacks
  onVerified: (token: VerificationToken) => void;
  onError?: (error: Error) => void;

  // Optional
  userId?: string;
  taskCategory?: 'sentiment' | 'entity' | 'summarization' | 'toxicity' | 'paraphrase';
  provider?: 'openai' | 'anthropic' | 'openrouter';
  theme?: { primaryColor?: string; ... };
  showHeader?: boolean;
  showInstructions?: boolean;
  compact?: boolean;
}
```

## Examples

### Register OAuth Client

```bash
curl -X POST http://localhost:3000/api/oauth/clients/register \
  -H "Content-Type: application/json" \
  -d '{
    "client_name": "My App",
    "owner_email": "dev@example.com",
    "redirect_uris": ["https://myapp.com/auth/callback"],
    "is_public": false
  }'
```

Response:
```json
{
  "client_id": "pos_client_abc123xyz",
  "client_secret": "pos_secret_def456uvw",
  "client_name": "My App",
  "redirect_uris": ["https://myapp.com/auth/callback"],
  "created_at": 1704988800
}
```

### Start OAuth Flow (Frontend)

```typescript
const state = generateRandomState();
const authUrl = new URL('http://localhost:3000/api/oauth/authorize');
authUrl.searchParams.set('response_type', 'code');
authUrl.searchParams.set('client_id', 'pos_client_abc123xyz');
authUrl.searchParams.set('redirect_uri', 'https://myapp.com/auth/callback');
authUrl.searchParams.set('state', state);

window.location.href = authUrl.toString();
```

### Exchange Code for Token (Backend)

```bash
curl -X POST http://localhost:3000/api/oauth/token \
  -H "Content-Type: application/json" \
  -d '{
    "grant_type": "authorization_code",
    "code": "code_xyz789",
    "redirect_uri": "https://myapp.com/auth/callback",
    "client_id": "pos_client_abc123xyz",
    "client_secret": "pos_secret_def456uvw"
  }'
```

Response:
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "token_type": "Bearer",
  "expires_in": 3600,
  "scope": "verify:basic",
  "user": {
    "user_id": "user_123",
    "verified": true,
    "accuracy_score": 0.87,
    "annotation_count": 15,
    "verified_at": 1704988800
  }
}
```

## Testing the System

### End-to-End Flow

1. Register OAuth client
2. Start authorization flow (redirect user)
3. User selects LLM provider
4. User completes annotation task
5. Backend generates authorization code
6. Developer exchanges code for JWT
7. Developer verifies user is verified
8. Grant access to protected features

### Debugging

**Enable verbose logging:**
```bash
DEBUG=proof-of-spend:* npm run dev
```

**Test PKCE validation:**
```bash
# Generate code verifier
VERIFIER=$(openssl rand -hex 32)

# Calculate S256 challenge
CHALLENGE=$(echo -n "$VERIFIER" | openssl dgst -sha256 -binary | base64url)

# Use in auth request
curl "http://localhost:3000/api/oauth/authorize?client_id=...&code_challenge=$CHALLENGE&code_challenge_method=S256"
```

## Deployment

### Heroku / Railway / Render

```bash
# Build
npm run build

# Start
npm run dev
```

### Docker

```bash
docker build -t proof-of-spend .
docker run -p 3000:3000 -e JWT_SECRET=secret proof-of-spend
```

### Cloudflare Workers

```bash
# Deploy widget to CDN
npm run build
wrangler publish
```

## Troubleshooting

### "Invalid redirect_uri"

- Check exact match with registered URIs
- Ensure HTTPS (except localhost)
- No query parameters in redirect_uri

### "Authorization code not found"

- Code expired (5 minute TTL)
- Code already used
- Check client_id matches

### "Token verification failed"

- Check JWT_SECRET is consistent
- Token may be expired
- Check signature algorithm (HS256)

## Contributing

This project is licensed under BSL 1.1. See [LICENSE](./LICENSE) for details.

Contributions welcome! Please:
1. Fork the repository
2. Create feature branch (`git checkout -b feat/your-feature`)
3. Write tests for new code
4. Submit pull request

## Support

- Documentation: See [ARCHITECTURE.md](./ARCHITECTURE.md), [DEVELOPMENT.md](./DEVELOPMENT.md)
- Issues: Report on GitHub
- Email: support@proof-of-spend.com

## License

Business Source License 1.1 (converts to MIT on January 12, 2029)
