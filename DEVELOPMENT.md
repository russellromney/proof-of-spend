# Development Setup

## Prerequisites

- [Bun](https://bun.sh/) (v1.0+)
- Node.js 18+ (for TypeScript)

## Quick Start

1. **Install dependencies**
   ```bash
   bun install
   ```

2. **Setup environment**
   ```bash
   cp .env.example .env.local
   # Edit .env.local with your API keys
   ```

3. **Initialize database and seed tasks**
   ```bash
   make migrate
   make seed
   ```

4. **Start development server**
   ```bash
   make up
   ```

Server runs on `http://localhost:3000`

## Available Commands

```bash
make up          # Start dev server (auto-reload with --watch)
make test        # Run tests
make build       # Compile TypeScript
make migrate     # Run database migrations
make seed        # Populate initial annotation tasks
make clean       # Remove build artifacts and database
```

## Project Structure

```
src/
├── server.ts           # Main Hono app
├── db/
│   ├── schema.ts       # Drizzle ORM schema
│   ├── index.ts        # Database connection
│   ├── migrate.ts      # Migration runner
│   └── seed.ts         # Initial data seeding
├── lib/
│   └── types.ts        # TypeScript interfaces
├── routes/             # API endpoints (TODO)
│   ├── annotations.ts
│   ├── verification.ts
│   └── admin.ts
└── services/           # Business logic (TODO)
    ├── verification.ts
    └── quality.ts
```

## Database

- **Type**: SQLite via better-sqlite3
- **ORM**: Drizzle ORM
- **File**: `proof-of-spend.db` (git-ignored)
- **Migrations**: Generated via `drizzle-kit`

## API Overview (WIP)

### Verification Flow

```
POST /api/verify/challenge
  └─ User gets random annotation task

POST /api/verify/submit
  └─ User submits annotation + LLM API proof
  └─ Returns verification status + user ID
```

### Annotation Retrieval

```
GET /api/annotations
  └─ Query annotations by task type, accuracy, etc.
```

## Environment Variables

See `.env.example` for all available options:

- `PORT` - Server port (default: 3000)
- `DATABASE_URL` - SQLite database file path
- `OPENROUTER_API_KEY` - For verifying OpenRouter calls
- `ADMIN_API_KEY` - Admin endpoint authentication

## Next Steps

1. ✓ Database schema and seed data
2. ✓ Basic server setup
3. → Implement verification routes
4. → Implement annotation routes
5. → Add LLM provider validation
6. → Add response quality scoring
7. → Add customer API endpoints
