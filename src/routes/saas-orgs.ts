import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import { db } from "../db/index.ts";
import { orgs, orgUsers, saasUsers, saasSessions, projects } from "../db/schema.ts";
import { eq, and } from "drizzle-orm";
import { nanoid } from "nanoid";
import { createHash } from "crypto";

const saasOrgs = new Hono();

// Helper to hash session tokens
function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// Middleware to get authenticated user
async function getAuthUser(c: any) {
  const token = getCookie(c, "pos_session");
  if (!token) return null;

  const sessions = await db
    .select()
    .from(saasSessions)
    .where(eq(saasSessions.tokenHash, hashToken(token)))
    .limit(1);

  if (sessions.length === 0 || sessions[0].expiresAt < new Date()) {
    return null;
  }

  const users = await db
    .select()
    .from(saasUsers)
    .where(eq(saasUsers.id, sessions[0].userId))
    .limit(1);

  return users.length > 0 ? users[0] : null;
}

// Helper to check org membership
async function getOrgMembership(userId: string, orgId: string) {
  const memberships = await db
    .select()
    .from(orgUsers)
    .where(and(eq(orgUsers.userId, userId), eq(orgUsers.orgId, orgId)))
    .limit(1);
  return memberships.length > 0 ? memberships[0] : null;
}

// GET /api/saas/orgs - List user's orgs
saasOrgs.get("/", async (c) => {
  const user = await getAuthUser(c);
  if (!user) {
    return c.json({ error: "Not authenticated" }, 401);
  }

  const userOrgs = await db
    .select({
      id: orgs.id,
      name: orgs.name,
      slug: orgs.slug,
      billingTier: orgs.billingTier,
      storageUsedBytes: orgs.storageUsedBytes,
      role: orgUsers.role,
      createdAt: orgs.createdAt,
    })
    .from(orgUsers)
    .innerJoin(orgs, eq(orgUsers.orgId, orgs.id))
    .where(eq(orgUsers.userId, user.id));

  return c.json({ orgs: userOrgs });
});

// POST /api/saas/orgs - Create new org
saasOrgs.post("/", async (c) => {
  const user = await getAuthUser(c);
  if (!user) {
    return c.json({ error: "Not authenticated" }, 401);
  }

  const body = await c.req.json();
  const { name } = body;

  if (!name) {
    return c.json({ error: "name is required" }, 400);
  }

  // Generate slug
  let slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .substring(0, 50);

  const existingSlugs = await db.select().from(orgs).where(eq(orgs.slug, slug));
  if (existingSlugs.length > 0) {
    slug = `${slug}-${nanoid(6)}`;
  }

  const orgId = nanoid();
  const membershipId = nanoid();

  // Create org
  await db.insert(orgs).values({
    id: orgId,
    name,
    slug,
  });

  // Add user as owner
  await db.insert(orgUsers).values({
    id: membershipId,
    orgId,
    userId: user.id,
    role: "owner",
    joinedAt: new Date(),
  });

  return c.json({
    org: { id: orgId, name, slug },
  });
});

// GET /api/saas/orgs/:slug - Get org details
saasOrgs.get("/:slug", async (c) => {
  const user = await getAuthUser(c);
  if (!user) {
    return c.json({ error: "Not authenticated" }, 401);
  }

  const { slug } = c.req.param();

  const orgResults = await db.select().from(orgs).where(eq(orgs.slug, slug)).limit(1);

  if (orgResults.length === 0) {
    return c.json({ error: "Org not found" }, 404);
  }

  const org = orgResults[0];

  // Check membership
  const membership = await getOrgMembership(user.id, org.id);
  if (!membership) {
    return c.json({ error: "Not a member of this org" }, 403);
  }

  // Get org members
  const members = await db
    .select({
      id: saasUsers.id,
      email: saasUsers.email,
      name: saasUsers.name,
      role: orgUsers.role,
      joinedAt: orgUsers.joinedAt,
    })
    .from(orgUsers)
    .innerJoin(saasUsers, eq(orgUsers.userId, saasUsers.id))
    .where(eq(orgUsers.orgId, org.id));

  // Get project count
  const projectList = await db
    .select()
    .from(projects)
    .where(eq(projects.orgId, org.id));

  return c.json({
    org: {
      id: org.id,
      name: org.name,
      slug: org.slug,
      billingTier: org.billingTier,
      storageUsedBytes: org.storageUsedBytes,
      createdAt: org.createdAt,
    },
    members,
    projectCount: projectList.length,
    userRole: membership.role,
  });
});

// PUT /api/saas/orgs/:slug - Update org
saasOrgs.put("/:slug", async (c) => {
  const user = await getAuthUser(c);
  if (!user) {
    return c.json({ error: "Not authenticated" }, 401);
  }

  const { slug } = c.req.param();
  const body = await c.req.json();

  const orgResults = await db.select().from(orgs).where(eq(orgs.slug, slug)).limit(1);

  if (orgResults.length === 0) {
    return c.json({ error: "Org not found" }, 404);
  }

  const org = orgResults[0];

  // Check membership - must be owner or admin
  const membership = await getOrgMembership(user.id, org.id);
  if (!membership || (membership.role !== "owner" && membership.role !== "admin")) {
    return c.json({ error: "Must be owner or admin" }, 403);
  }

  // Update allowed fields
  const updates: any = {};
  if (body.name) updates.name = body.name;

  if (Object.keys(updates).length > 0) {
    await db.update(orgs).set(updates).where(eq(orgs.id, org.id));
  }

  return c.json({ success: true });
});

// DELETE /api/saas/orgs/:slug - Delete org (owner only)
saasOrgs.delete("/:slug", async (c) => {
  const user = await getAuthUser(c);
  if (!user) {
    return c.json({ error: "Not authenticated" }, 401);
  }

  const { slug } = c.req.param();

  const orgResults = await db.select().from(orgs).where(eq(orgs.slug, slug)).limit(1);

  if (orgResults.length === 0) {
    return c.json({ error: "Org not found" }, 404);
  }

  const org = orgResults[0];

  // Check membership - must be owner
  const membership = await getOrgMembership(user.id, org.id);
  if (!membership || membership.role !== "owner") {
    return c.json({ error: "Must be owner to delete org" }, 403);
  }

  // Delete org (cascades to projects, tasks, etc via foreign keys or manual cleanup)
  // For now, just delete the org and memberships
  await db.delete(orgUsers).where(eq(orgUsers.orgId, org.id));
  await db.delete(orgs).where(eq(orgs.id, org.id));

  return c.json({ success: true });
});

// POST /api/saas/orgs/:slug/invite - Invite user to org
saasOrgs.post("/:slug/invite", async (c) => {
  const user = await getAuthUser(c);
  if (!user) {
    return c.json({ error: "Not authenticated" }, 401);
  }

  const { slug } = c.req.param();
  const body = await c.req.json();
  const { email, role } = body;

  if (!email) {
    return c.json({ error: "email is required" }, 400);
  }

  const validRoles = ["admin", "member"];
  if (role && !validRoles.includes(role)) {
    return c.json({ error: "role must be admin or member" }, 400);
  }

  const orgResults = await db.select().from(orgs).where(eq(orgs.slug, slug)).limit(1);

  if (orgResults.length === 0) {
    return c.json({ error: "Org not found" }, 404);
  }

  const org = orgResults[0];

  // Check membership - must be owner or admin
  const membership = await getOrgMembership(user.id, org.id);
  if (!membership || (membership.role !== "owner" && membership.role !== "admin")) {
    return c.json({ error: "Must be owner or admin to invite" }, 403);
  }

  // Check if user exists
  const inviteeResults = await db
    .select()
    .from(saasUsers)
    .where(eq(saasUsers.email, email.toLowerCase()))
    .limit(1);

  if (inviteeResults.length === 0) {
    return c.json({ error: "User not found. They must sign up first." }, 404);
  }

  const invitee = inviteeResults[0];

  // Check if already a member
  const existingMembership = await getOrgMembership(invitee.id, org.id);
  if (existingMembership) {
    return c.json({ error: "User is already a member" }, 409);
  }

  // Add to org
  await db.insert(orgUsers).values({
    id: nanoid(),
    orgId: org.id,
    userId: invitee.id,
    role: role || "member",
    joinedAt: new Date(),
  });

  return c.json({ success: true, invitedUser: { email: invitee.email, role: role || "member" } });
});

// DELETE /api/saas/orgs/:slug/members/:userId - Remove member
saasOrgs.delete("/:slug/members/:userId", async (c) => {
  const user = await getAuthUser(c);
  if (!user) {
    return c.json({ error: "Not authenticated" }, 401);
  }

  const { slug, userId: targetUserId } = c.req.param();

  const orgResults = await db.select().from(orgs).where(eq(orgs.slug, slug)).limit(1);

  if (orgResults.length === 0) {
    return c.json({ error: "Org not found" }, 404);
  }

  const org = orgResults[0];

  // Check membership - must be owner or admin (or removing self)
  const membership = await getOrgMembership(user.id, org.id);
  if (!membership) {
    return c.json({ error: "Not a member of this org" }, 403);
  }

  const isRemovingSelf = user.id === targetUserId;
  const canRemoveOthers = membership.role === "owner" || membership.role === "admin";

  if (!isRemovingSelf && !canRemoveOthers) {
    return c.json({ error: "Must be owner or admin to remove others" }, 403);
  }

  // Can't remove the owner
  const targetMembership = await getOrgMembership(targetUserId, org.id);
  if (targetMembership?.role === "owner" && !isRemovingSelf) {
    return c.json({ error: "Cannot remove the owner" }, 403);
  }

  // Remove membership
  await db
    .delete(orgUsers)
    .where(and(eq(orgUsers.orgId, org.id), eq(orgUsers.userId, targetUserId)));

  return c.json({ success: true });
});

export default saasOrgs;
