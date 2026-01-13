# Proof of Spend - MVP Roadmap

Simple MVP to validate the concept of using API credit burn + useful data annotation as sybil-resistance.

**Key twist:** Instead of wasting tokens on a simple code verification, users spend tokens on actual data annotation tasks. Win-win: you get sybil-resistance + valuable training data.

## Phase 1: Core Verification Engine ✅ COMPLETE

- [x] **Annotation task generation** - Seeded with 17 task examples
- [x] **Task delivery** - Random task selection implemented
- [x] **LLM task execution** - User calls their own LLM API
- [x] **Response validation** - Backend validates responses
- [x] **Provider adapters** - Support for OpenAI, Anthropic, OpenRouter
- [x] **Task result storage** - SQLite database with Drizzle ORM

## Phase 2: OAuth 2.0 Server ✅ COMPLETE

- [x] **OAuth 2.0 API** - RFC 6749 + RFC 7636 (PKCE) compliant
- [x] **Database** - SQLite with 4 new OAuth tables
- [x] **Client registration** - Self-service OAuth client setup
- [x] **Authorization flow** - Authorization endpoint + code generation
- [x] **Token exchange** - Code → JWT token endpoint
- [x] **Token management** - Verify, revoke, list operations
- [x] **Embeddable widget** - React component for verification

## Phase 3: Testing & Hardening 🔄 IN PROGRESS

**Backend Tests:**
- [ ] OAuth authorization code flow test
- [ ] Token exchange + PKCE validation test
- [ ] Client registration test
- [ ] Token revocation test
- [ ] Security: replay attack prevention
- [ ] Security: redirect URI validation

**Widget Tests:**
- [ ] Component rendering + state machine
- [ ] Provider selection
- [ ] Task fetching + submission
- [ ] Error handling
- [ ] Theme customization

**Quality Hardening:**
- [ ] **Rate limiting** - Per-client and per-IP limits
- [ ] **Task expiry** - Tasks valid for 15 min to prevent sharing
- [ ] **Response quality checks** - Detect low-effort annotations
- [ ] **Duplicate detection** - Flag copy-paste responses
- [ ] **Quality scoring** - Track per-user accuracy
- [ ] **Confidence metadata** - Results include quality score

## Phase 4: Deployment & Scaling ⏳ PENDING

- [ ] **Docker support** - Container image for easy deployment
- [ ] **Rate limiting** - Production-ready rate limits
- [ ] **Admin dashboard** - View stats, manage tasks, monitor users
- [ ] **Cost tiers** - Configurable verification levels ($0.01 - $1.00)
- [ ] **CDN deployment** - Widget on jsDelivr or unpkg
- [ ] **Monitoring** - Logging, error tracking, metrics
- [ ] **Load testing** - Validate performance under load

## Phase 5: Monetization

- [ ] **Customer API** - Endpoint for buyers to query annotations with quality filters
- [ ] **Pricing dashboard** - Show pricing by task type, confidence threshold, volume discounts
- [ ] **Bulk export** - CSV/JSON export of annotations with metadata for customers
- [ ] **User dashboard** - Labelers see their accuracy scores, earnings, leaderboard rank
- [ ] **Payment system** - Pay top labelers small rewards ($0.01-$0.05 per annotation)
- [ ] **Customer onboarding** - Docs for data labeling customers (AI trainers, content mods, etc.)
- [ ] **Quality guarantees** - Offer SLA: "95%+ accuracy or money back"

---

## Tech Stack

| Component | Choice | Rationale |
|-----------|--------|-----------|
| Backend | TypeScript + Hono | Lightweight, type-safe |
| Database | SQLite + Drizzle | Simple, portable |
| Hosting | Cloudflare Workers | Edge, low latency |
| Frontend | React/Solid | Quick demo UI |

---

## MVP Success Criteria

1. User can verify identity by spending ~$0.05 completing an annotation task
2. Annotation results are stored and usable (sentiment labels, classifications, etc.)
3. Works with at least 2 LLM providers
4. Demo app shows end-to-end verification + annotation flow
5. Collected 100+ useful annotations from test users
6. Clear that verification is hard to fake (requires actual LLM API spend + reasonable response)

---

---

## Example Annotation Tasks for MVP

These are simple, quick tasks that are useful for training data but easy for a human + LLM to complete:

```
1. Sentiment Classification
   "Label the sentiment of this review as positive, negative, or neutral:
    'The product broke after one day, absolutely terrible.'"
   Expected: negative

2. Entity Recognition
   "Extract all company names from: 'Apple, Google, and Microsoft are tech giants.'"
   Expected: Apple, Google, Microsoft

3. Paraphrase
   "Paraphrase this in simpler terms: 'The methodology employed was multifaceted.'"
   Expected: [various reasonable simplifications]

4. Summarization
   "Summarize in 1 sentence: [paragraph about climate change]"
   Expected: [concise summary]

5. Toxic Content Flagging
   "Is this text toxic? Yes/No: '[example text]'"
   Expected: yes/no with reasoning
```

**Why this works for verification:**
- Hard for bots (requires actual reasoning, not just pattern matching)
- Requires real API spend (can't fake)
- Produces useful training data
- Easy to validate quality (correct labels, reasonable responses)

---

## Open Questions

1. **Response quality** - How strictly should we validate annotation correctness?
2. **Refund attacks** - What if someone disputes the charge after verification?
3. **Key sharing** - Multiple people sharing one API key?
4. **Provider collusion** - What if the API provider is the attacker?
5. **Initial task pool** - Where do we source the initial 100-500 annotation tasks?
