import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import { db } from "../db/index.ts";
import {
  orgs,
  orgUsers,
  saasUsers,
  saasSessions,
  projects,
  projectApiKeys,
  taskPool,
  poolLabels,
} from "../db/schema.ts";
import { eq, and, sql } from "drizzle-orm";
import { nanoid } from "nanoid";
import { createHash, randomBytes } from "crypto";

const saasProjects = new Hono();

const MAX_IMAGE_SIZE = 500 * 1024; // 500KB

// Helper to hash tokens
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

// Helper to get org by slug
async function getOrgBySlug(slug: string) {
  const results = await db.select().from(orgs).where(eq(orgs.slug, slug)).limit(1);
  return results.length > 0 ? results[0] : null;
}

// Helper to get project by slug within org
async function getProjectBySlug(orgId: string, projectSlug: string) {
  const results = await db
    .select()
    .from(projects)
    .where(and(eq(projects.orgId, orgId), eq(projects.slug, projectSlug)))
    .limit(1);
  return results.length > 0 ? results[0] : null;
}

// Helper to generate slug
function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .substring(0, 50);
}

// GET /api/saas/orgs/:orgSlug/projects - List projects
saasProjects.get("/:orgSlug/projects", async (c) => {
  const user = await getAuthUser(c);
  if (!user) {
    return c.json({ error: "Not authenticated" }, 401);
  }

  const { orgSlug } = c.req.param();
  const org = await getOrgBySlug(orgSlug);

  if (!org) {
    return c.json({ error: "Org not found" }, 404);
  }

  const membership = await getOrgMembership(user.id, org.id);
  if (!membership) {
    return c.json({ error: "Not a member of this org" }, 403);
  }

  const projectList = await db
    .select({
      id: projects.id,
      name: projects.name,
      slug: projects.slug,
      labelsRequired: projects.labelsRequired,
      createdAt: projects.createdAt,
    })
    .from(projects)
    .where(eq(projects.orgId, org.id));

  // Get task counts for each project
  const projectsWithCounts = await Promise.all(
    projectList.map(async (p) => {
      const taskCounts = await db
        .select({
          status: taskPool.status,
          count: sql<number>`COUNT(*)`,
        })
        .from(taskPool)
        .where(eq(taskPool.projectId, p.id))
        .groupBy(taskPool.status);

      const counts = {
        pending: 0,
        labeled: 0,
        total: 0,
      };
      taskCounts.forEach((tc) => {
        const c = Number(tc.count);
        if (tc.status === "pending") counts.pending = c;
        if (tc.status === "labeled") counts.labeled = c;
        counts.total += c;
      });

      return { ...p, taskCounts: counts };
    })
  );

  return c.json({ projects: projectsWithCounts });
});

// POST /api/saas/orgs/:orgSlug/projects - Create project
saasProjects.post("/:orgSlug/projects", async (c) => {
  const user = await getAuthUser(c);
  if (!user) {
    return c.json({ error: "Not authenticated" }, 401);
  }

  const { orgSlug } = c.req.param();
  const org = await getOrgBySlug(orgSlug);

  if (!org) {
    return c.json({ error: "Org not found" }, 404);
  }

  const membership = await getOrgMembership(user.id, org.id);
  if (!membership) {
    return c.json({ error: "Not a member of this org" }, 403);
  }

  const body = await c.req.json();
  const { name, classificationPrompt, labelsRequired, autoDeleteAfterLabels, webhookUrl } = body;

  if (!name || !classificationPrompt) {
    return c.json({ error: "name and classificationPrompt are required" }, 400);
  }

  // Generate slug
  let slug = slugify(name);
  const existing = await getProjectBySlug(org.id, slug);
  if (existing) {
    slug = `${slug}-${nanoid(6)}`;
  }

  const projectId = nanoid();
  const webhookSecret = randomBytes(32).toString("hex");

  await db.insert(projects).values({
    id: projectId,
    orgId: org.id,
    name,
    slug,
    classificationPrompt,
    labelsRequired: labelsRequired || 3,
    autoDeleteAfterLabels: autoDeleteAfterLabels !== false,
    webhookUrl: webhookUrl || null,
    webhookSecret,
  });

  return c.json({
    project: {
      id: projectId,
      name,
      slug,
      webhookSecret, // Show once on creation
    },
  });
});

// GET /api/saas/orgs/:orgSlug/projects/:projectSlug - Get project details
saasProjects.get("/:orgSlug/projects/:projectSlug", async (c) => {
  const user = await getAuthUser(c);
  if (!user) {
    return c.json({ error: "Not authenticated" }, 401);
  }

  const { orgSlug, projectSlug } = c.req.param();
  const org = await getOrgBySlug(orgSlug);

  if (!org) {
    return c.json({ error: "Org not found" }, 404);
  }

  const membership = await getOrgMembership(user.id, org.id);
  if (!membership) {
    return c.json({ error: "Not a member of this org" }, 403);
  }

  const project = await getProjectBySlug(org.id, projectSlug);
  if (!project) {
    return c.json({ error: "Project not found" }, 404);
  }

  // Get task stats
  const taskCounts = await db
    .select({
      status: taskPool.status,
      count: sql<number>`COUNT(*)`,
    })
    .from(taskPool)
    .where(eq(taskPool.projectId, project.id))
    .groupBy(taskPool.status);

  const stats = {
    pending: 0,
    in_progress: 0,
    labeled: 0,
    deleted: 0,
    total: 0,
  };
  taskCounts.forEach((tc) => {
    const c = Number(tc.count);
    stats[tc.status as keyof typeof stats] = c;
    stats.total += c;
  });

  // Get total labels count
  const labelCount = await db
    .select({ count: sql<number>`COUNT(*)` })
    .from(poolLabels)
    .innerJoin(taskPool, eq(poolLabels.taskId, taskPool.id))
    .where(eq(taskPool.projectId, project.id));

  return c.json({
    project: {
      id: project.id,
      name: project.name,
      slug: project.slug,
      classificationPrompt: project.classificationPrompt,
      labelsRequired: project.labelsRequired,
      autoDeleteAfterLabels: project.autoDeleteAfterLabels,
      webhookUrl: project.webhookUrl,
      createdAt: project.createdAt,
    },
    stats: {
      ...stats,
      totalLabels: Number(labelCount[0]?.count || 0),
    },
  });
});

// PUT /api/saas/orgs/:orgSlug/projects/:projectSlug - Update project
saasProjects.put("/:orgSlug/projects/:projectSlug", async (c) => {
  const user = await getAuthUser(c);
  if (!user) {
    return c.json({ error: "Not authenticated" }, 401);
  }

  const { orgSlug, projectSlug } = c.req.param();
  const org = await getOrgBySlug(orgSlug);

  if (!org) {
    return c.json({ error: "Org not found" }, 404);
  }

  const membership = await getOrgMembership(user.id, org.id);
  if (!membership || membership.role === "member") {
    return c.json({ error: "Must be owner or admin" }, 403);
  }

  const project = await getProjectBySlug(org.id, projectSlug);
  if (!project) {
    return c.json({ error: "Project not found" }, 404);
  }

  const body = await c.req.json();
  const updates: any = {};

  if (body.name !== undefined) updates.name = body.name;
  if (body.classificationPrompt !== undefined) updates.classificationPrompt = body.classificationPrompt;
  if (body.labelsRequired !== undefined) updates.labelsRequired = body.labelsRequired;
  if (body.autoDeleteAfterLabels !== undefined) updates.autoDeleteAfterLabels = body.autoDeleteAfterLabels;
  if (body.webhookUrl !== undefined) updates.webhookUrl = body.webhookUrl;

  if (Object.keys(updates).length > 0) {
    await db.update(projects).set(updates).where(eq(projects.id, project.id));
  }

  return c.json({ success: true });
});

// DELETE /api/saas/orgs/:orgSlug/projects/:projectSlug - Delete project
saasProjects.delete("/:orgSlug/projects/:projectSlug", async (c) => {
  const user = await getAuthUser(c);
  if (!user) {
    return c.json({ error: "Not authenticated" }, 401);
  }

  const { orgSlug, projectSlug } = c.req.param();
  const org = await getOrgBySlug(orgSlug);

  if (!org) {
    return c.json({ error: "Org not found" }, 404);
  }

  const membership = await getOrgMembership(user.id, org.id);
  if (!membership || membership.role !== "owner") {
    return c.json({ error: "Must be owner to delete project" }, 403);
  }

  const project = await getProjectBySlug(org.id, projectSlug);
  if (!project) {
    return c.json({ error: "Project not found" }, 404);
  }

  // Delete in order: labels -> tasks -> api keys -> project
  await db.delete(poolLabels).where(
    sql`${poolLabels.taskId} IN (SELECT id FROM ${taskPool} WHERE project_id = ${project.id})`
  );
  await db.delete(taskPool).where(eq(taskPool.projectId, project.id));
  await db.delete(projectApiKeys).where(eq(projectApiKeys.projectId, project.id));
  await db.delete(projects).where(eq(projects.id, project.id));

  return c.json({ success: true });
});

// POST /api/saas/orgs/:orgSlug/projects/:projectSlug/tasks - Upload tasks (bulk)
saasProjects.post("/:orgSlug/projects/:projectSlug/tasks", async (c) => {
  const user = await getAuthUser(c);
  if (!user) {
    return c.json({ error: "Not authenticated" }, 401);
  }

  const { orgSlug, projectSlug } = c.req.param();
  const org = await getOrgBySlug(orgSlug);

  if (!org) {
    return c.json({ error: "Org not found" }, 404);
  }

  const membership = await getOrgMembership(user.id, org.id);
  if (!membership) {
    return c.json({ error: "Not a member of this org" }, 403);
  }

  const project = await getProjectBySlug(org.id, projectSlug);
  if (!project) {
    return c.json({ error: "Project not found" }, 404);
  }

  const body = await c.req.json();
  const { tasks } = body;

  if (!tasks || !Array.isArray(tasks) || tasks.length === 0) {
    return c.json({ error: "tasks array is required" }, 400);
  }

  if (tasks.length > 1000) {
    return c.json({ error: "Maximum 1000 tasks per request" }, 400);
  }

  let created = 0;
  let duplicatesSkipped = 0;
  let sizeExceeded = 0;

  for (const task of tasks) {
    const { contentUrl, contentType, contentSizeBytes } = task;

    if (!contentUrl) continue;

    // Check size limit
    if (contentSizeBytes && contentSizeBytes > MAX_IMAGE_SIZE) {
      sizeExceeded++;
      continue;
    }

    // Generate content hash for dedup
    const contentHash = hashToken(contentUrl);

    // Check for duplicate
    const existing = await db
      .select()
      .from(taskPool)
      .where(and(eq(taskPool.projectId, project.id), eq(taskPool.contentHash, contentHash)))
      .limit(1);

    if (existing.length > 0) {
      duplicatesSkipped++;
      continue;
    }

    // Insert task
    await db.insert(taskPool).values({
      id: nanoid(),
      projectId: project.id,
      contentType: contentType || "image",
      contentUrl,
      contentHash,
      contentSizeBytes: contentSizeBytes || null,
    });

    created++;
  }

  return c.json({
    created,
    duplicatesSkipped,
    sizeExceeded,
    total: tasks.length,
  });
});

// GET /api/saas/orgs/:orgSlug/projects/:projectSlug/tasks - List tasks
saasProjects.get("/:orgSlug/projects/:projectSlug/tasks", async (c) => {
  const user = await getAuthUser(c);
  if (!user) {
    return c.json({ error: "Not authenticated" }, 401);
  }

  const { orgSlug, projectSlug } = c.req.param();
  const org = await getOrgBySlug(orgSlug);

  if (!org) {
    return c.json({ error: "Org not found" }, 404);
  }

  const membership = await getOrgMembership(user.id, org.id);
  if (!membership) {
    return c.json({ error: "Not a member of this org" }, 403);
  }

  const project = await getProjectBySlug(org.id, projectSlug);
  if (!project) {
    return c.json({ error: "Project not found" }, 404);
  }

  const url = new URL(c.req.url);
  const status = url.searchParams.get("status");
  const limit = Math.min(parseInt(url.searchParams.get("limit") || "100"), 1000);
  const offset = parseInt(url.searchParams.get("offset") || "0");

  let query = db
    .select({
      id: taskPool.id,
      contentUrl: taskPool.contentUrl,
      contentType: taskPool.contentType,
      status: taskPool.status,
      labelsCount: taskPool.labelsCount,
      consensusLabel: taskPool.consensusLabel,
      consensusConfidence: taskPool.consensusConfidence,
      createdAt: taskPool.createdAt,
      labeledAt: taskPool.labeledAt,
    })
    .from(taskPool)
    .where(
      status
        ? and(eq(taskPool.projectId, project.id), eq(taskPool.status, status))
        : eq(taskPool.projectId, project.id)
    )
    .limit(limit)
    .offset(offset);

  const taskList = await query;

  return c.json({ tasks: taskList });
});

// GET /api/saas/orgs/:orgSlug/projects/:projectSlug/results - Export results
saasProjects.get("/:orgSlug/projects/:projectSlug/results", async (c) => {
  const user = await getAuthUser(c);
  if (!user) {
    return c.json({ error: "Not authenticated" }, 401);
  }

  const { orgSlug, projectSlug } = c.req.param();
  const org = await getOrgBySlug(orgSlug);

  if (!org) {
    return c.json({ error: "Org not found" }, 404);
  }

  const membership = await getOrgMembership(user.id, org.id);
  if (!membership) {
    return c.json({ error: "Not a member of this org" }, 403);
  }

  const project = await getProjectBySlug(org.id, projectSlug);
  if (!project) {
    return c.json({ error: "Project not found" }, 404);
  }

  // Get labeled tasks with their labels
  const labeledTasks = await db
    .select({
      taskId: taskPool.id,
      contentUrl: taskPool.contentUrl,
      consensusLabel: taskPool.consensusLabel,
      consensusConfidence: taskPool.consensusConfidence,
      labeledAt: taskPool.labeledAt,
    })
    .from(taskPool)
    .where(and(eq(taskPool.projectId, project.id), eq(taskPool.status, "labeled")));

  // Get individual labels for each task
  const results = await Promise.all(
    labeledTasks.map(async (task) => {
      const labels = await db
        .select({
          labelValue: poolLabels.labelValue,
          provider: poolLabels.provider,
          createdAt: poolLabels.createdAt,
        })
        .from(poolLabels)
        .where(eq(poolLabels.taskId, task.taskId));

      return {
        ...task,
        labels,
      };
    })
  );

  return c.json({ results });
});

export default saasProjects;
