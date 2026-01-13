# Proof of Spend - Next Session Prompt

## Status Summary

**Phase 1-2: COMPLETE** ✅
- OAuth 2.0 authorization code flow (RFC 6749 + PKCE RFC 7636)
- React widget with dual distribution (npm + iframe)
- Database schema with OAuth tables
- Type-safe TypeScript throughout
- Complete documentation (README, ARCHITECTURE, IMPLEMENTATION_GUIDE)
- License: BSL 1.1 (converts to MIT Jan 12, 2029)

**Phase 3: IN PROGRESS** 🔄 - **CRITICAL PRIORITY**
- Backend OAuth integration tests
- Widget component tests with Vitest
- Quality hardening features (optional)

**Phase 4: PENDING** ⏳
- Docker support
- Admin dashboard
- Production rate limiting
- Load testing

---

## Immediate Work: Phase 3 (Testing & Hardening)

### Part 1: Backend OAuth Integration Tests

**File to create:** `proof-of-spend/tests/integration/oauth-flow.test.ts`

**Scope:** Full OAuth 2.0 authorization code flow test suite

**Required test cases:**
```
✓ Client registration with valid credentials
✓ Client secret hashing and verification
✓ Authorization endpoint validation (redirect_uri, client_id)
✓ PKCE challenge generation and validation (S256)
✓ Authorization code generation and TTL enforcement
✓ Authorization code single-use enforcement (replay prevention)
✓ Code exchange for JWT token with PKCE verification
✓ JWT token contains correct claims (user_id, verified, accuracy_score, etc)
✓ Token revocation marks token as revoked
✓ Revoked token fails verification
✓ Expired authorization codes are rejected
✓ Rate limiting on token endpoint (100 requests/hour per client)
✓ Redirect URI exact matching (no wildcards)
✓ HTTPS enforcement (except localhost)
✓ Invalid client_secret rejection
```

**Implementation notes:**
- Use Bun's built-in test framework
- Create fixtures for test data (clients, codes, users)
- Use in-memory SQLite (`:memory:`)
- Test both happy path and error cases
- Verify JWT signature with HS256

**Key classes/functions to test:**
- `validateRedirectUri()` - exact match, HTTPS
- `validatePKCE()` - S256 challenge/verifier
- `generateAuthorizationCode()` - code generation + TTL
- `/oauth/authorize` endpoint - auth code generation
- `/oauth/token` endpoint - code exchange with PKCE
- `/oauth/token/verify` endpoint - token validation
- `/oauth/token/revoke` endpoint - revocation

### Part 2: Backend OAuth Admin Tests

**File to create:** `proof-of-spend/tests/integration/oauth-admin.test.ts`

**Scope:** Client registration and management

**Required test cases:**
```
✓ Register new OAuth client with name + email
✓ Generate unique client_id (pos_client_*)
✓ Generate client_secret (returned once only)
✓ Hash client_secret with bcrypt
✓ List clients by owner_email
✓ Update client (redirect_uris, name)
✓ Delete client (soft delete, mark inactive)
✓ Rotate client_secret (old secret invalidated)
✓ Validate redirect_uris array
✓ Validate email format
✓ Rate limit checks (per-client token limits)
```

### Part 3: Widget Component Tests

**File to create:** `proof-of-spend-widget/tests/ProofOfSpendWidget.test.tsx`

**Scope:** Component rendering, state transitions, user interactions

**Required test cases:**
```
✓ Component renders with required props
✓ Initial state is 'loading'
✓ Fetches annotation task on mount
✓ Displays task once loaded
✓ Provider selection UI (OpenAI, Anthropic, OpenRouter)
✓ Clicking provider updates selectedProvider state
✓ Copyable prompt box (copy button functionality)
✓ Response submit form
✓ Submitting response transitions to 'submitting' state
✓ onVerified callback called with token on success
✓ onError callback called on API error
✓ Error state displays error message
✓ Reset button clears state and fetches new task
✓ Theme customization applied
✓ Theme CSS variables updated correctly
```

**Testing setup:**
- Vitest + React Testing Library
- MSW (Mock Service Worker) for API mocking
- Mock annotation tasks and API responses
- Test accessibility: ARIA labels, keyboard navigation

### Part 4: Widget Hooks Tests

**File to create:** `proof-of-spend-widget/tests/useProofOfSpend.test.ts`

**Scope:** State machine and hook logic

**Required test cases:**
```
✓ Hook initializes with 'loading' state
✓ selectProvider() updates provider state
✓ fetchNewTask() fetches task from API
✓ Task loaded transitions state to 'task-ready'
✓ submitResponse() transitions to 'submitting'
✓ Successful submission transitions to 'verified'
✓ API error transitions to 'error' with error message
✓ reset() clears all state
✓ State transitions follow state machine
✓ Retries on network error
✓ Debounces rapid submissions
```

### Part 5: API Client Tests

**File to create:** `proof-of-spend-widget/tests/api.test.ts`

**Scope:** API communication

**Required test cases:**
```
✓ fetchTask() returns AnnotationTask
✓ submitAnnotation() sends response to backend
✓ Error handling with proper error messages
✓ Headers include API key
✓ Base URL configuration
✓ Timeout handling
```

---

## Test Infrastructure

### Backend (Bun Test)

**Setup file:** `proof-of-spend/tests/fixtures/db.ts`
```typescript
// In-memory SQLite for tests
import Database from 'better-sqlite3';
export function createTestDb() {
  return new Database(':memory:');
}
```

**Fixtures file:** `proof-of-spend/tests/fixtures/oauth-clients.ts`
```typescript
// Create test OAuth clients, codes, tokens
```

**Test runner:** `make test`

### Frontend (Vitest + RTL)

**Config:** Already in `proof-of-spend-widget/vite.config.ts`

**Mock setup:** Create `proof-of-spend-widget/tests/setup.ts`
```typescript
// MSW server setup for all tests
import { setupServer } from 'msw/node';
```

**Test runner:** `npm run test` in proof-of-spend-widget/

---

## Coverage Requirements

**Target:**
- Backend OAuth: > 85% line coverage
- Widget: > 75% line coverage
- Critical paths (token exchange, verification): 100%

**Generate coverage:**
```bash
# Backend
cd proof-of-spend
make test -- --coverage

# Widget
cd proof-of-spend-widget
npm run test -- --coverage
```

---

## Known Architecture Decisions

1. **JWT Signing:** HS256 (symmetric) for simplicity - can add RS256 later
2. **Authorization Code TTL:** 5 minutes (short-lived, single-use)
3. **Rate Limiting:** Per-client on token endpoint (100/hour)
4. **PKCE:** Required for public clients, optional for confidential clients
5. **Redirect URI:** Exact match (no wildcards), HTTPS in production
6. **Widget State Machine:** Single source of truth in useProofOfSpend hook
7. **Build Output:** Dual (ESM + UMD) for maximum compatibility

---

## Current TODOs

### High Priority
- [ ] Write backend OAuth flow integration test (covers auth + token exchange)
- [ ] Write backend OAuth admin test (client registration + management)
- [ ] Write widget component test (rendering, state transitions)
- [ ] Write widget hooks test (state machine)
- [ ] Run all tests: `make test` + `npm run test`

### Medium Priority
- [ ] Task expiry validation (15 min TTL per task)
- [ ] Response quality checks (detect low-effort annotations)
- [ ] Duplicate detection (flag copy-paste responses)
- [ ] Quality scoring (track per-user accuracy)

### Lower Priority
- [ ] Docker support (Dockerfile + docker-compose)
- [ ] Admin dashboard (view stats, manage tasks)
- [ ] Bulk export (CSV/JSON annotations)
- [ ] User dashboard (accuracy scores, leaderboard)

---

## Running the System

### Backend Development
```bash
cd proof-of-spend
make up          # Start server on :3000
make test        # Run all tests
make migrate     # Run migrations
make seed        # Seed test data
```

### Widget Development
```bash
cd proof-of-spend-widget
npm run dev      # Dev server with HMR
npm run test     # Run tests
npm run build    # Build for npm
```

### Integration Testing
1. Start backend: `make up`
2. In another terminal, start widget dev server: `npm run dev`
3. Test OAuth flow:
   - Register OAuth client via `POST /oauth/clients/register`
   - Redirect to `/oauth/authorize` with client_id + PKCE challenge
   - Complete annotation task (select provider, submit response)
   - Exchange code for JWT via `/oauth/token`
   - Verify JWT contains user data

---

## Key Files Reference

### Backend Core
- `proof-of-spend/src/routes/oauth.ts` - OAuth endpoints (400 lines)
- `proof-of-spend/src/lib/oauth-utils.ts` - PKCE, JWT, validation
- `proof-of-spend/src/middleware/oauth-auth.ts` - Auth middleware
- `proof-of-spend/src/db/schema.ts` - Database schema

### Widget Core
- `proof-of-spend-widget/src/components/ProofOfSpendWidget.tsx` - Main component
- `proof-of-spend-widget/src/hooks/useProofOfSpend.ts` - State machine
- `proof-of-spend-widget/src/lib/api.ts` - API client

### Documentation
- `proof-of-spend/README-IMPLEMENTATION.md` - Complete setup guide
- `proof-of-spend/ARCHITECTURE.md` - System design
- `proof-of-spend/ROADMAP.md` - Phase tracking

---

## Common Issues to Watch

1. **PKCE Base64URL encoding:** Must handle padding correctly
2. **JWT expiry:** Check token hasn't expired before using
3. **Redirect URI matching:** Must be exact match (case-sensitive, no query params)
4. **Authorization code reuse:** Mark as used immediately to prevent replay
5. **Widget state:** Ensure state transitions follow state machine (no invalid transitions)
6. **API mocking in tests:** MSW must intercept all API calls (use rest.get/post/etc)

---

## Success Criteria for Phase 3

- [ ] Backend OAuth tests pass (integration flow)
- [ ] Backend admin tests pass (client management)
- [ ] Widget component tests pass (UI + interactions)
- [ ] Widget hook tests pass (state machine)
- [ ] Coverage > 75% for both backend and frontend
- [ ] Critical paths (token exchange, verification) at 100%
- [ ] All tests run via `make test` + `npm run test`

---

## Questions / Notes

- **Refresh tokens:** Currently not implemented (scope: optional, disabled by default)
- **WebSocket support:** Not in current scope (stateless HTTP)
- **Rate limiting:** Basic per-client on token endpoint; can be expanded
- **Admin dashboard:** Design pending user requirements

---

## Next Step After Tests

Once Phase 3 is complete:

1. **Phase 4 (Deployment):**
   - Docker Dockerfile + docker-compose
   - Production rate limiting config
   - Admin dashboard (CRUD tasks, stats)
   - Load testing

2. **Phase 5 (Monetization):**
   - Customer API for querying annotations
   - Quality tiers + pricing
   - User earnings dashboard
   - Payment integration

---

Generated for session continuation. All code is in `/Users/russellromney/Documents/Github/personal-website/` within the `proof-of-spend/` and `proof-of-spend-widget/` directories.
