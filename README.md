# Proof of Spend

**Sybil-resistant verification using API credit burn + useful data annotation.**

Instead of wasting tokens on simple code verification, users complete annotation tasks (sentiment labeling, entity recognition, etc.) while proving they're willing to spend API credits. You get verified users + valuable training data.

[![License: BSL-1.1](https://img.shields.io/badge/License-BSL%201.1-lightgrey.svg)](LICENSE)
![Status](https://img.shields.io/badge/Status-MVP-brightgreen)

## Quick Start

### Backend (OAuth Server)

```bash
cd proof-of-spend
bun install
cp .env.example .env.local

# Start dev server
make up

# Server runs on http://localhost:3000
```

### React Widget

```bash
cd proof-of-spend-widget
npm install
npm run dev

# Or install from npm
npm install @proof-of-spend/widget
```

**Use in React:**
```tsx
import { ProofOfSpendWidget } from '@proof-of-spend/widget';
import '@proof-of-spend/widget/styles.css';

<ProofOfSpendWidget
  apiUrl="https://api.proof-of-spend.com"
  apiKey="pk_live_abc123"
  onVerified={(token) => {
    // User is verified! Token contains verification data
    console.log(token.user_id, token.verified, token.accuracy_score);
  }}
/>
```

## What's Built

### ✅ Phase 1-2: MVP Complete

- **Backend OAuth 2.0** - RFC 6749 + RFC 7636 (PKCE) compliant
- **React Widget** - Embeddable component for verification flow
- **Data Annotation** - 17 seeded tasks (sentiment, entity, summarization, toxicity, paraphrase)
- **Type Safety** - Full TypeScript implementation
- **Security** - Bcrypt secrets, JWT tokens, PKCE validation

### 🔐 Security Features

- ✅ OAuth 2.0 Authorization Code Flow
- ✅ PKCE support (required for public clients)
- ✅ JWT token signing + revocation
- ✅ Single-use authorization codes (5 min TTL)
- ✅ Bcrypt client secret hashing
- ✅ Redirect URI validation (exact match, HTTPS)
- ✅ Replay attack prevention

### 📦 Integration Options

**1. OAuth Redirect Flow** (Server-to-Server)
```
Developer App → /oauth/authorize → User verifies → Authorization code → JWT token
```

**2. React Widget** (Client-Side)
```
npm install @proof-of-spend/widget
<ProofOfSpendWidget apiUrl="..." onVerified={...} />
```

**3. Iframe Embedding** (Vanilla JS)
```html
<iframe src="https://cdn.proof-of-spend.com/widget/iframe.html"></iframe>
```

## How It Works

### User Flow

1. **Select Provider** - Choose OpenAI, Anthropic, or OpenRouter
2. **Get Task** - Random annotation task (sentiment, entity recognition, etc.)
3. **Copy Prompt** - Copy the LLM prompt to run with user's API key
4. **Execute** - User calls their LLM provider with their credits
5. **Submit Response** - Paste the response back
6. **Verify** - Backend validates response quality & token burn
7. **Receive Token** - Get JWT token proving verification

### Annotation Tasks Included

- **Sentiment Classification** - Label positive/negative/neutral
- **Entity Recognition** - Extract names, companies, locations
- **Summarization** - Condense text to 1 sentence
- **Toxicity Detection** - Flag harmful content
- **Paraphrasing** - Simplify complex text

Each task is validated and stored for your training data.

## Economics

At **$0.05 per verification**:
- 1,000 fake accounts = $50 cost to attacker
- 100,000 fake accounts = $5,000 cost to attacker
- Makes farming economically unviable

**Benefit for you:**
- Real, verified users (not bots)
- Quality training data (annotation responses)
- Privacy-preserving (no phone, email, ID)

## Use Cases

1. **AI Tool Signups** - Verify developers before access
2. **API Gating** - Prove paid API customer
3. **Community Access** - Discord/Slack for builders
4. **Beta Programs** - Filter serious users
5. **Content Moderation** - Rate limit by verified identity
6. **Dataset Collection** - Gather annotations while verifying

## Architecture

See [ARCHITECTURE.md](./ARCHITECTURE.md) for full system design.

**Backend Stack:**
- Bun + Hono (lightweight web server)
- SQLite + Drizzle ORM
- TypeScript (strict mode)
- JWT + bcrypt for security

**Widget Stack:**
- React 18/19
- Vite (ESM + UMD builds)
- Vitest + React Testing Library
- CSS custom properties (themeable)

## Documentation

- [README-IMPLEMENTATION.md](./README-IMPLEMENTATION.md) - Complete implementation guide
- [ARCHITECTURE.md](./ARCHITECTURE.md) - System design & flow diagrams
- [DEVELOPMENT.md](./DEVELOPMENT.md) - Setup & development commands
- [ROADMAP.md](./ROADMAP.md) - Feature roadmap & phases

## API Endpoints

**OAuth:**
- `POST /oauth/clients/register` - Register app
- `GET /oauth/authorize` - Authorization endpoint
- `POST /oauth/token` - Exchange code for JWT
- `POST /oauth/token/verify` - Verify token
- `POST /oauth/token/revoke` - Revoke token
- `GET/PUT/DELETE /oauth/clients/:id` - Manage apps

**Annotations:**
- `GET /api/annotation-task` - Get random task
- `POST /api/submit-annotation` - Submit response

See [README-IMPLEMENTATION.md](./README-IMPLEMENTATION.md#api-endpoints) for full docs.

## Development

### Running Tests

```bash
cd proof-of-spend
make test          # Backend tests

cd proof-of-spend-widget
npm run test       # Widget tests
npm run test:watch # Watch mode
```

### Building

```bash
# Backend
cd proof-of-spend
make build

# Widget
cd proof-of-spend-widget
npm run build      # Build for npm
```

## Philosophy

**Open Source + Sustainable Business Model**

This project is licensed under **BSL 1.1** (Business Source License):
- ✅ Code is public and auditable
- ✅ You can read, modify, and deploy it
- ✅ Commercial use restricted until 2029
- ✅ Converts to MIT on January 12, 2029
- ✅ Allows you to benefit from early adoption

We believe in transparency (open source) + sustainability (temporary commercial rights).

## Prior Art

- Bitcoin's Proof of Work (energy burn as sybil-resistance)
- Hashcash (computational cost for email anti-spam)
- Token curated registries (stake to participate)
- reCAPTCHA (useful work for verification)

## Contributing

This project uses **Bun** for the backend and **npm** for the widget.

```bash
# Backend contributions
cd proof-of-spend
make up
make test
# Make changes, write tests

# Widget contributions
cd proof-of-spend-widget
npm run dev
npm run test
# Make changes, write tests
```

## Open Questions

1. **Refund attacks**: What if someone disputes the charge?
2. **Key sharing**: Multiple people sharing one API key?
3. **Provider collusion**: What if the API provider is the attacker?
4. **Response quality**: How strictly should we validate annotations?

## Status

**MVP - Phase 1-2 Complete:**
- ✅ OAuth 2.0 server
- ✅ React widget
- ✅ Annotation system
- ✅ Database schema
- 🔄 Integration tests (in progress)
- 🔄 Widget tests (in progress)
- ⏳ Deployment & scaling
- ⏳ Admin dashboard

## License

**Business Source License 1.1** (converts to MIT on January 12, 2029)

See [LICENSE](./LICENSE) for full terms.

---

Made with ❤️ for the AI builder community. [Join us →](https://github.com/russellromney/personal-website)
