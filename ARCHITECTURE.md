# Proof of Spend - Architecture

## System Overview

```
┌─────────────┐         ┌──────────────┐         ┌─────────────┐
│   User      │         │  LLM API     │         │  PoS Server │
│  (has API   │────────▶│  Provider    │────────▶│  (verifies  │
│   credits)  │         │  (OpenAI,    │         │   proof)    │
└─────────────┘         │  Anthropic)  │         └─────────────┘
                        └──────────────┘                │
                                                       │
                                    ┌──────────────────┘
                                    │
                                    ▼
                           ┌──────────────────┐
                           │  SQLite Database │
                           │  - Users         │
                           │  - Tasks         │
                           │  - Annotations   │
                           └──────────────────┘
```

## Request Flow

### 1. Challenge Generation
```
User → POST /api/verify/challenge
  ├─ Server picks random annotation task
  ├─ Creates verification challenge (UUID)
  ├─ Stores in database with expiry
  └─ Returns task + prompt to user
```

### 2. User Executes Task
```
User → Calls their LLM provider with:
  {
    prompt: "Label the sentiment of: 'Great product!'",
    metadata: { challenge_id, expected_output_format }
  }
  └─ User pays for API call with their own credits
```

### 3. Response Submission
```
User → POST /api/verify/submit
  {
    challenge_id: "...",
    response: "positive",
    api_provider: "openai"
  }
  ├─ Server validates challenge isn't expired
  ├─ Validates response quality
  ├─ Calculates confidence score
  ├─ Marks user as verified
  └─ Returns user_id + verification token
```

## Data Model

### Users
```
users {
  id: UUID
  apiKey: API key for consuming services
  verifiedAt: timestamp
  verificationProvider: which LLM they used
  accuracyScore: 0-100 (aggregate of all annotations)
  annotationCount: total verified annotations
}
```

### Annotation Tasks
```
annotationTasks {
  id: UUID
  category: "sentiment" | "entity" | "toxicity" | "summarization" | "paraphrase"
  prompt: "Label the sentiment of: \"{text}\""
  exampleText: "I love this!"
  expectedAnswer: "positive" (for test tasks)
  difficulty: "easy" | "medium" | "hard"
  isTestTask: boolean (used for accuracy calibration)
}
```

### Verification Challenges
```
verificationChallenges {
  id: UUID
  userId: FK to users
  taskId: FK to annotationTasks
  challengeCode: UUID (for uniqueness)
  status: "pending" | "submitted" | "verified" | "expired"
  provider: "openai" | "openrouter" | "anthropic"
  expiresAt: timestamp (15 min default)
}
```

### Annotations (Responses)
```
annotations {
  id: UUID
  userId: FK to users
  taskId: FK to annotationTasks
  challengeId: FK to verificationChallenges
  response: "user's annotation text"
  isCorrect: boolean (for test tasks)
  qualityScore: 0-100
  createdAt: timestamp
}
```

## Quality Scoring

For each annotation, we calculate a **confidence score**:

### For Test Tasks (ground truth known)
```
if (response matches expectedAnswer) {
  score = 100
} else {
  score = semantic_similarity(response, expectedAnswer)
}
```

### For Production Tasks (consensus scoring)
```
When 3+ users annotate same task:
  - Calculate agreement ratio
  - Those with majority answer get higher score
  - Score = (agreement_count / total_count) * 100
```

### Per-User Accuracy
```
user.accuracyScore = average(all_annotation_scores)
```

## LLM Provider Validation

For each provider, we need to:

1. **OpenAI/Anthropic**: Validate API call through their webhook logs (if available)
2. **OpenRouter**: Query their API audit logs by transaction ID
3. **Cost verification**: Ensure stated cost matches actual API usage

## API Endpoints (Phase 2)

### Verification
```
POST /api/verify/challenge
  └─ Get random annotation task

POST /api/verify/submit
  └─ Submit annotation + verify

GET /api/verify/status/:userId
  └─ Check verification status
```

### Annotations (Internal)
```
GET /api/annotations
  Query params:
    - ?category=sentiment
    - ?difficulty=medium
    - ?minAccuracy=0.8
    - ?limit=100
```

### Admin
```
POST /api/admin/tasks
  └─ Add new annotation task

PUT /api/admin/tasks/:id
  └─ Update task

DELETE /api/admin/tasks/:id
  └─ Remove task

GET /api/admin/stats
  └─ Collection stats, accuracy distribution, etc.
```

### Customer API (Phase 5)
```
GET /api/customer/annotations
  Query params:
    - ?category=toxicity
    - ?minAccuracy=0.95
    - ?since=2024-01-01
  Returns: Annotated data ready for use
```

## Security Considerations

1. **API Keys**: Store hashed, never in logs
2. **Rate Limiting**: Per-user challenge limits (e.g., 5/hour)
3. **Task Expiry**: Challenges expire in 15 min
4. **Duplicate Detection**: Flag identical responses
5. **Admin Auth**: All admin endpoints require ADMIN_API_KEY header
6. **Customer Isolation**: Each customer sees only their own data

## Deployment (Phase 3+)

**Recommended**: Cloudflare Workers + D1 SQLite

```
wrangler.toml:
[env.production]
database_binding = "DB"
vars = { VERIFICATION_COST = "5" }
```

**Alternative**: Node.js + Railway/Render
```
src/
├── server.ts → runs on port 3000
└── Dockerfile → bun image
```
