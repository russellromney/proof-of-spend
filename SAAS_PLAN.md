# Proof of Spend SaaS Platform

Multi-tenant labeling SaaS where verification work does useful content classification.

## Stack

**Cloudflare everything:**
- Workers - API backend
- D1 - SQLite database
- R2 - Content storage (images, video frames)
- Pages - Admin dashboard (React)
- KV - Sessions, rate limiting

## Data Model

```
orgs
├── id, name, slug, created_at
├── billing_tier (free_beta | stake)
├── stake_balance_cents (for future)
└── storage_used_bytes

users
├── id, email, password_hash, created_at
└── role (owner | admin | member)

org_users
├── org_id, user_id, role, invited_at, joined_at

projects
├── id, org_id, name, slug, created_at
├── webhook_url, webhook_secret
├── labels_required (default: 3)
├── auto_delete_after_labels (bool)
└── classification_prompt

task_pool
├── id, project_id, created_at
├── content_type (image | text | video_frame)
├── content_url (R2 presigned or external)
├── content_hash (dedup)
├── status (pending | in_progress | labeled | deleted)
├── labels_count
└── consensus_label (after threshold)

labels
├── id, task_id, created_at
├── label_value (the classification result)
├── provider (openai | anthropic | google)
├── token_cost_cents
└── verification_proof_hash

webhooks_log
├── id, project_id, task_id, created_at
├── payload, status_code, attempts
└── next_retry_at
```

## User Flows

### 1. Org Signup
```
1. User visits /signup
2. Enters email, password, org name
3. Creates org + user + org_user (owner role)
4. Redirects to dashboard
```

### 2. Create Project
```
1. From dashboard, click "New Project"
2. Enter project name, classification prompt
3. Optionally set webhook URL + secret
4. Set labels_required threshold (default 3)
5. Toggle auto_delete_after_labels
6. Project created, shows upload interface
```

### 3. Invite Team Members
```
1. Org settings > Team
2. Enter email, select role (admin | member)
3. Sends invite email with magic link
4. Invitee clicks link, creates account or links existing
5. Added to org_users
```

### 4. Upload Content
```
1. Project dashboard > Upload
2. Drag/drop images or paste URLs
3. For images: upload to R2, create task_pool entries
4. For URLs: validate accessible, create task_pool entries
5. Show upload progress, task count
```

### 5. Bulk Upload via API
```
POST /api/v1/projects/:id/tasks
Authorization: Bearer <project_api_key>
Content-Type: application/json

{
  "tasks": [
    { "content_url": "https://...", "content_type": "image" },
    { "content_url": "https://...", "content_type": "image" }
  ]
}

Response: { "created": 100, "duplicates_skipped": 5 }
```

### 6. Verification Flow (User-Facing)
```
1. User needs to verify on some site using Proof of Spend
2. Widget calls GET /api/v1/tasks/random
3. Backend selects random task from any project's pool
4. Returns: { task_id, content_url, prompt }
5. User makes API call with prompt + content
6. User submits receipt to POST /api/v1/tasks/:id/label
7. Backend verifies receipt, extracts label, stores result
8. If labels_count >= labels_required:
   - Calculate consensus (majority vote)
   - Fire webhook to project owner
   - If auto_delete: remove from R2, mark deleted
9. User gets verification token
```

### 7. View Results
```
1. Project dashboard > Results
2. Table: task_id, content_thumb, labels[], consensus, status
3. Filter by: status, date range, consensus label
4. Export as CSV/JSON
```

### 8. Webhook Delivery
```
POST <project.webhook_url>
X-Webhook-Secret: <hmac_signature>
Content-Type: application/json

{
  "event": "task.labeled",
  "task_id": "...",
  "content_url": "...",
  "labels": ["safe", "safe", "unsafe"],
  "consensus": "safe",
  "confidence": 0.67,
  "timestamp": "..."
}

Retry: 3 attempts, exponential backoff
```

### 9. API Key Management
```
1. Project settings > API Keys
2. Generate new key (shown once)
3. List active keys, last used
4. Revoke keys
```

## API Endpoints

### Auth
- POST /api/v1/auth/signup
- POST /api/v1/auth/login
- POST /api/v1/auth/logout
- POST /api/v1/auth/forgot-password
- POST /api/v1/auth/reset-password

### Orgs
- GET /api/v1/orgs (list user's orgs)
- POST /api/v1/orgs (create org)
- GET /api/v1/orgs/:id
- PUT /api/v1/orgs/:id
- DELETE /api/v1/orgs/:id

### Org Users
- GET /api/v1/orgs/:id/users
- POST /api/v1/orgs/:id/users/invite
- DELETE /api/v1/orgs/:id/users/:user_id

### Projects
- GET /api/v1/orgs/:id/projects
- POST /api/v1/orgs/:id/projects
- GET /api/v1/projects/:id
- PUT /api/v1/projects/:id
- DELETE /api/v1/projects/:id

### Tasks (Project Owner)
- GET /api/v1/projects/:id/tasks
- POST /api/v1/projects/:id/tasks (bulk upload)
- DELETE /api/v1/projects/:id/tasks/:task_id

### Tasks (Verification Flow)
- GET /api/v1/tasks/random (public, gets task from pool)
- POST /api/v1/tasks/:id/label (submit verification + label)

### Results
- GET /api/v1/projects/:id/results
- GET /api/v1/projects/:id/results/export

### Webhooks
- GET /api/v1/projects/:id/webhooks/logs
- POST /api/v1/projects/:id/webhooks/test

## Admin Dashboard Pages

```
/login
/signup
/forgot-password

/dashboard (org selector if multiple)

/orgs/:slug/projects (project list)
/orgs/:slug/projects/new
/orgs/:slug/projects/:id (project dashboard)
/orgs/:slug/projects/:id/upload
/orgs/:slug/projects/:id/results
/orgs/:slug/projects/:id/settings
/orgs/:slug/projects/:id/api-keys
/orgs/:slug/projects/:id/webhooks

/orgs/:slug/settings
/orgs/:slug/team
/orgs/:slug/billing (future)

/account (user settings)
```

## Billing (Future Roadmap)

### Free Beta
- Unlimited orgs/projects
- 10,000 labels/month
- 1 GB R2 storage
- No SLA

### Label by Stake
```
1. Org deposits $X (Stripe)
2. Converts to stake_balance_cents
3. Storage: $0.015/GB/month (at cost from R2)
4. Platform fee: 25% of verification token costs
5. Dashboard shows: balance, burn rate, projected runway
6. Alert at 20% remaining
7. Auto-pause at $0 (no new tasks served)
```

### Usage Tracking
- Track token_cost_cents per label (from receipt)
- Track storage_used_bytes per org
- Monthly rollup for invoicing
- Usage dashboard with charts

## Security

- Passwords: Argon2 hashing
- Sessions: JWT in httpOnly cookies
- API keys: random 32-byte, hashed in DB
- Webhooks: HMAC-SHA256 signature
- R2: presigned URLs with expiry
- Rate limiting: per-IP and per-org via KV
- Content: auto-delete policy, no long-term storage of user content

## Implementation Order

### Phase 1: Core Backend
1. [ ] D1 schema + migrations
2. [ ] Auth routes (signup, login, logout)
3. [ ] Org CRUD
4. [ ] Project CRUD
5. [ ] Task upload (single + bulk)
6. [ ] Random task endpoint
7. [ ] Label submission + verification

### Phase 2: Dashboard MVP
1. [ ] SvelteKit + Tailwind setup
2. [ ] Auth pages (login, signup)
3. [ ] Org/project list views
4. [ ] Project dashboard (stats)
5. [ ] Upload interface (drag/drop)
6. [ ] Results table + export

### Phase 3: Webhooks + Polish
1. [ ] Webhook delivery + retry logic
2. [ ] Webhook logs UI
3. [ ] API key management UI
4. [ ] Team invite flow
5. [ ] Email notifications (Resend)

### Phase 4: Billing (Later)
1. [ ] Stripe integration
2. [ ] Stake deposit flow
3. [ ] Usage metering
4. [ ] Billing dashboard

## Decisions

1. **Content ownership**: Platform keeps all photos + labels. We train models on them. That's the business model - free labeling in exchange for training data rights.

2. **Task distribution**: Random for now. Priority queue for paid tiers in roadmap.

3. **Consensus algorithm**: Simple majority vote. Add confidence scoring later.

4. **Video frames**: Not supported. Roadmap item. Users can extract frames themselves and upload as images.

5. **Content moderation**: TOS only. We never look at photos. Illegal content being labeled as harmful is actually a feature - that's the whole point.

6. **Image size**: 500KB max. Keeps storage cheap, forces reasonable sizes.
   - 500KB avg = ~2,000 images per GB
   - At $0.015/GB/mo = $0.0000075/image/month (basically free)

7. **Frontend**: Svelte (not React). Lighter, faster, less boilerplate.
