import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import "dotenv/config";

// Import OAuth routes
import oauthRoutes from "./routes/oauth.ts";
import oauthAdminRoutes from "./routes/oauth-admin.ts";

const app = new Hono();

// Middleware
app.use(logger());
app.use(
  cors({
    origin: "*",
    allowMethods: ["GET", "POST", "PUT", "DELETE"],
    allowHeaders: ["Content-Type", "Authorization"],
  })
);

// Health check
app.get("/health", (c) => {
  return c.json({ status: "ok", timestamp: new Date().toISOString() });
});

// Register OAuth routes
app.route("/api/oauth", oauthRoutes);
app.route("/api/oauth", oauthAdminRoutes);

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
