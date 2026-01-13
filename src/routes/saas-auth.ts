import { Hono } from "hono";
import { setCookie, getCookie, deleteCookie } from "hono/cookie";
import { db } from "../db/index.ts";
import { saasUsers, saasSessions, orgs, orgUsers } from "../db/schema.ts";
import { eq, and } from "drizzle-orm";
import { nanoid } from "nanoid";
import * as bcrypt from "bcryptjs";
import { createHash, randomBytes } from "crypto";

const saasAuth = new Hono();

// Helper to hash session tokens
function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// Helper to generate slug from name
function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .substring(0, 50);
}

// POST /api/saas/auth/signup
// Creates user + org + org_user in one transaction
saasAuth.post("/signup", async (c) => {
  const body = await c.req.json();
  const { email, password, name, orgName } = body;

  if (!email || !password || !orgName) {
    return c.json({ error: "email, password, and orgName are required" }, 400);
  }

  if (password.length < 8) {
    return c.json({ error: "Password must be at least 8 characters" }, 400);
  }

  // Check if email exists
  const existing = await db
    .select()
    .from(saasUsers)
    .where(eq(saasUsers.email, email.toLowerCase()))
    .limit(1);

  if (existing.length > 0) {
    return c.json({ error: "Email already registered" }, 409);
  }

  // Generate IDs
  const userId = nanoid();
  const orgId = nanoid();
  const orgUserid = nanoid();
  const sessionId = nanoid();
  const sessionToken = randomBytes(32).toString("hex");

  // Hash password
  const passwordHash = await bcrypt.hash(password, 12);

  // Generate unique org slug
  let slug = slugify(orgName);
  const existingSlugs = await db.select().from(orgs).where(eq(orgs.slug, slug));
  if (existingSlugs.length > 0) {
    slug = `${slug}-${nanoid(6)}`;
  }

  // Create user
  await db.insert(saasUsers).values({
    id: userId,
    email: email.toLowerCase(),
    passwordHash,
    name: name || null,
  });

  // Create org
  await db.insert(orgs).values({
    id: orgId,
    name: orgName,
    slug,
  });

  // Link user to org as owner
  await db.insert(orgUsers).values({
    id: orgUserid,
    orgId,
    userId,
    role: "owner",
    joinedAt: new Date(),
  });

  // Create session
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days
  await db.insert(saasSessions).values({
    id: sessionId,
    userId,
    tokenHash: hashToken(sessionToken),
    expiresAt,
  });

  // Set cookie
  setCookie(c, "pos_session", sessionToken, {
    path: "/",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "Lax",
    expires: expiresAt,
  });

  return c.json({
    user: { id: userId, email: email.toLowerCase(), name: name || null },
    org: { id: orgId, name: orgName, slug },
  });
});

// POST /api/saas/auth/login
saasAuth.post("/login", async (c) => {
  const body = await c.req.json();
  const { email, password } = body;

  if (!email || !password) {
    return c.json({ error: "email and password are required" }, 400);
  }

  // Find user
  const users = await db
    .select()
    .from(saasUsers)
    .where(eq(saasUsers.email, email.toLowerCase()))
    .limit(1);

  if (users.length === 0) {
    return c.json({ error: "Invalid credentials" }, 401);
  }

  const user = users[0];

  // Verify password
  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    return c.json({ error: "Invalid credentials" }, 401);
  }

  // Update last login
  await db
    .update(saasUsers)
    .set({ lastLoginAt: new Date() })
    .where(eq(saasUsers.id, user.id));

  // Create session
  const sessionId = nanoid();
  const sessionToken = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  await db.insert(saasSessions).values({
    id: sessionId,
    userId: user.id,
    tokenHash: hashToken(sessionToken),
    expiresAt,
  });

  setCookie(c, "pos_session", sessionToken, {
    path: "/",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "Lax",
    expires: expiresAt,
  });

  // Get user's orgs
  const userOrgs = await db
    .select({
      id: orgs.id,
      name: orgs.name,
      slug: orgs.slug,
      role: orgUsers.role,
    })
    .from(orgUsers)
    .innerJoin(orgs, eq(orgUsers.orgId, orgs.id))
    .where(eq(orgUsers.userId, user.id));

  return c.json({
    user: { id: user.id, email: user.email, name: user.name },
    orgs: userOrgs,
  });
});

// POST /api/saas/auth/logout
saasAuth.post("/logout", async (c) => {
  const token = getCookie(c, "pos_session");

  if (token) {
    // Delete session from DB
    await db
      .delete(saasSessions)
      .where(eq(saasSessions.tokenHash, hashToken(token)));
  }

  deleteCookie(c, "pos_session", { path: "/" });

  return c.json({ success: true });
});

// GET /api/saas/auth/me
// Returns current user + orgs
saasAuth.get("/me", async (c) => {
  const token = getCookie(c, "pos_session");

  if (!token) {
    return c.json({ error: "Not authenticated" }, 401);
  }

  // Find session
  const sessions = await db
    .select()
    .from(saasSessions)
    .where(eq(saasSessions.tokenHash, hashToken(token)))
    .limit(1);

  if (sessions.length === 0 || sessions[0].expiresAt < new Date()) {
    deleteCookie(c, "pos_session", { path: "/" });
    return c.json({ error: "Session expired" }, 401);
  }

  const session = sessions[0];

  // Get user
  const users = await db
    .select()
    .from(saasUsers)
    .where(eq(saasUsers.id, session.userId))
    .limit(1);

  if (users.length === 0) {
    return c.json({ error: "User not found" }, 404);
  }

  const user = users[0];

  // Get user's orgs
  const userOrgs = await db
    .select({
      id: orgs.id,
      name: orgs.name,
      slug: orgs.slug,
      role: orgUsers.role,
    })
    .from(orgUsers)
    .innerJoin(orgs, eq(orgUsers.orgId, orgs.id))
    .where(eq(orgUsers.userId, user.id));

  return c.json({
    user: { id: user.id, email: user.email, name: user.name },
    orgs: userOrgs,
  });
});

export default saasAuth;
