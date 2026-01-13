# Proof of Spend - Next Session

## Completed This Session

- SvelteKit dashboard with Tailwind v4, deployed to Cloudflare Pages
- SaaS multi-tenant backend: auth, orgs, projects, task pool routes
- Fly.io app created (pos-api-dev) with autostop, OPENROUTER_API_KEY and CORS_ORIGINS secrets staged
- Dockerfile for Bun deployment
- Default dev user seeded: russellromney@gmail.com / test

## Current State

Dashboard: https://pos-dashboard-dev.pages.dev (deployed, needs backend)
Backend: pos-api-dev.fly.dev (created, not deployed yet)

## Next Steps

1. Deploy backend to Fly
   cd proof-of-spend
   fly deploy
   fly ssh console -C "bun run src/db/migrate.ts"
   fly ssh console -C "bun run src/db/seed.ts"

2. Update dashboard .env.dev with https://pos-api-dev.fly.dev and redeploy
   cd dashboard && npm run deploy:dev

3. Test login flow with seeded user

4. Integrate labeling widget with public pool endpoints
   GET /api/pool/tasks/random
   POST /api/pool/tasks/:id/labels

5. Run backend tests (tests/integration/*.test.ts exist but untested)

## Key Files

Backend routes: src/routes/saas-*.ts
Dashboard: dashboard/src/routes/
API client: dashboard/src/lib/api.ts
Fly config: fly.toml
CF Pages: dashboard/wrangler.toml
