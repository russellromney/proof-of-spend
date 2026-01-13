import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import "dotenv/config";

// Import OAuth routes
import oauthRoutes from "./routes/oauth.ts";
import oauthAdminRoutes from "./routes/oauth-admin.ts";

// Import SaaS routes
import saasAuthRoutes from "./routes/saas-auth.ts";
import saasOrgsRoutes from "./routes/saas-orgs.ts";
import saasProjectsRoutes from "./routes/saas-projects.ts";
import saasPoolRoutes from "./routes/saas-pool.ts";

const app = new Hono();

// Middleware
app.use(logger());
// CORS: allow dashboard origins (set CORS_ORIGINS env var in production)
const allowedOrigins = process.env.CORS_ORIGINS?.split(",") || [
  "http://localhost:5173",
  "http://localhost:4173",
];
app.use(
  cors({
    origin: (origin) => {
      if (!origin || allowedOrigins.includes(origin)) return origin;
      return allowedOrigins[0];
    },
    allowMethods: ["GET", "POST", "PUT", "DELETE"],
    allowHeaders: ["Content-Type", "Authorization", "Cookie"],
    credentials: true,
  })
);

// Health check
app.get("/health", (c) => {
  return c.json({ status: "ok", timestamp: new Date().toISOString() });
});

// Register OAuth routes
app.route("/api/oauth", oauthRoutes);
app.route("/api/oauth", oauthAdminRoutes);

// Register SaaS routes
app.route("/api/saas/auth", saasAuthRoutes);
app.route("/api/saas/orgs", saasOrgsRoutes);
app.route("/api/saas", saasProjectsRoutes); // /api/saas/orgs/:slug/projects/*
app.route("/api/pool", saasPoolRoutes); // Public task pool endpoints

// 404 handler
app.notFound((c) => {
  return c.json({ error: "Not found" }, 404);
});

// Error handler
app.onError((err, c) => {
  console.error("Error:", err);
  return c.json(
    {
      error: "Internal server error",
      message: process.env.NODE_ENV === "development" ? err.message : undefined,
    },
    500
  );
});

const PORT = parseInt(process.env.PORT || "3000", 10);

console.log(`🚀 Proof of Spend server running on http://localhost:${PORT}`);

export default {
  port: PORT,
  fetch: app.fetch,
};
