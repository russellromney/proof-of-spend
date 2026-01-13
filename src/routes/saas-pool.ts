import { Hono } from "hono";
import { db } from "../db/index.ts";
import { taskPool, poolLabels, projects, webhooksLog } from "../db/schema.ts";
import { eq, and, sql, ne } from "drizzle-orm";
import { nanoid } from "nanoid";
import { createHash, createHmac } from "crypto";

const saasPool = new Hono();

// Helper to calculate consensus from labels
function calculateConsensus(labels: string[]): { label: string; confidence: number } | null {
  if (labels.length === 0) return null;

  const counts: Record<string, number> = {};
  for (const label of labels) {
    counts[label] = (counts[label] || 0) + 1;
  }

  let maxLabel = "";
  let maxCount = 0;
  for (const [label, count] of Object.entries(counts)) {
    if (count > maxCount) {
      maxCount = count;
      maxLabel = label;
    }
  }

  return {
    label: maxLabel,
    confidence: maxCount / labels.length,
  };
}

// Helper to send webhook
async function sendWebhook(project: any, task: any, labels: any[]) {
  if (!project.webhookUrl) return;

  const consensus = calculateConsensus(labels.map((l) => l.labelValue));

  const payload = JSON.stringify({
    event: "task.labeled",
    taskId: task.id,
    contentUrl: task.contentUrl,
    labels: labels.map((l) => l.labelValue),
    consensus: consensus?.label,
    confidence: consensus?.confidence,
    timestamp: new Date().toISOString(),
  });

  // Create HMAC signature
  const signature = createHmac("sha256", project.webhookSecret || "")
    .update(payload)
    .digest("hex");

  // Log the webhook attempt
  const webhookId = nanoid();
  await db.insert(webhooksLog).values({
    id: webhookId,
    projectId: project.id,
    taskId: task.id,
    eventType: "task.labeled",
    payload,
    attempts: 1,
  });

  try {
    const response = await fetch(project.webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Webhook-Signature": signature,
      },
      body: payload,
    });

    await db
      .update(webhooksLog)
      .set({
        statusCode: response.status,
        deliveredAt: response.ok ? new Date() : null,
        nextRetryAt: response.ok ? null : new Date(Date.now() + 60000), // Retry in 1 min
      })
      .where(eq(webhooksLog.id, webhookId));
  } catch (error) {
    await db
      .update(webhooksLog)
      .set({
        statusCode: 0,
        nextRetryAt: new Date(Date.now() + 60000),
      })
      .where(eq(webhooksLog.id, webhookId));
  }
}

// GET /api/pool/task - Get a random task from the pool
// This is the public endpoint that verification flow uses
saasPool.get("/task", async (c) => {
  // Get a random pending task from any project
  // Using RANDOM() for SQLite - not perfectly efficient but works for moderate scale
  const tasks = await db
    .select({
      id: taskPool.id,
      contentUrl: taskPool.contentUrl,
      contentType: taskPool.contentType,
      projectId: taskPool.projectId,
    })
    .from(taskPool)
    .where(eq(taskPool.status, "pending"))
    .orderBy(sql`RANDOM()`)
    .limit(1);

  if (tasks.length === 0) {
    return c.json({ error: "No tasks available", code: "NO_TASKS" }, 404);
  }

  const task = tasks[0];

  // Get the project's classification prompt
  const projectResults = await db
    .select({
      classificationPrompt: projects.classificationPrompt,
    })
    .from(projects)
    .where(eq(projects.id, task.projectId))
    .limit(1);

  if (projectResults.length === 0) {
    return c.json({ error: "Project configuration error" }, 500);
  }

  // Mark task as in_progress (optional - prevents same task being served twice)
  // For now, we skip this to allow parallel labeling

  return c.json({
    taskId: task.id,
    contentUrl: task.contentUrl,
    contentType: task.contentType,
    prompt: projectResults[0].classificationPrompt,
  });
});

// POST /api/pool/label - Submit a label for a task
// This is called after verification with the API receipt
saasPool.post("/label", async (c) => {
  const body = await c.req.json();
  const { taskId, labelValue, provider, tokenCostCents, verificationProof } = body;

  if (!taskId || !labelValue) {
    return c.json({ error: "taskId and labelValue are required" }, 400);
  }

  // Get the task
  const taskResults = await db
    .select()
    .from(taskPool)
    .where(eq(taskPool.id, taskId))
    .limit(1);

  if (taskResults.length === 0) {
    return c.json({ error: "Task not found" }, 404);
  }

  const task = taskResults[0];

  // Don't accept labels for already-labeled or deleted tasks
  if (task.status === "labeled" || task.status === "deleted") {
    return c.json({ error: "Task already completed", code: "TASK_COMPLETED" }, 400);
  }

  // Get project for threshold
  const projectResults = await db
    .select()
    .from(projects)
    .where(eq(projects.id, task.projectId))
    .limit(1);

  if (projectResults.length === 0) {
    return c.json({ error: "Project not found" }, 500);
  }

  const project = projectResults[0];

  // Hash the verification proof if provided
  const proofHash = verificationProof
    ? createHash("sha256").update(JSON.stringify(verificationProof)).digest("hex")
    : null;

  // Insert the label
  await db.insert(poolLabels).values({
    id: nanoid(),
    taskId,
    labelValue,
    provider: provider || null,
    tokenCostCents: tokenCostCents || null,
    verificationProofHash: proofHash,
  });

  // Update task label count
  const newCount = (task.labelsCount || 0) + 1;
  await db
    .update(taskPool)
    .set({ labelsCount: newCount })
    .where(eq(taskPool.id, taskId));

  // Check if we've reached the threshold
  if (newCount >= (project.labelsRequired || 3)) {
    // Get all labels for this task
    const allLabels = await db
      .select()
      .from(poolLabels)
      .where(eq(poolLabels.taskId, taskId));

    // Calculate consensus
    const consensus = calculateConsensus(allLabels.map((l) => l.labelValue));

    // Update task as labeled
    await db
      .update(taskPool)
      .set({
        status: "labeled",
        consensusLabel: consensus?.label || null,
        consensusConfidence: consensus?.confidence || null,
        labeledAt: new Date(),
      })
      .where(eq(taskPool.id, taskId));

    // Send webhook
    await sendWebhook(project, task, allLabels);

    // Auto-delete if configured (just mark as deleted, actual file cleanup is separate)
    if (project.autoDeleteAfterLabels) {
      await db
        .update(taskPool)
        .set({
          status: "deleted",
          deletedAt: new Date(),
        })
        .where(eq(taskPool.id, taskId));
    }

    return c.json({
      success: true,
      taskCompleted: true,
      consensus: consensus?.label,
      confidence: consensus?.confidence,
    });
  }

  return c.json({
    success: true,
    taskCompleted: false,
    labelsCount: newCount,
    labelsRequired: project.labelsRequired,
  });
});

// GET /api/pool/stats - Public stats about the pool
saasPool.get("/stats", async (c) => {
  const pending = await db
    .select({ count: sql`COUNT(*)` })
    .from(taskPool)
    .where(eq(taskPool.status, "pending"));

  const labeled = await db
    .select({ count: sql`COUNT(*)` })
    .from(taskPool)
    .where(eq(taskPool.status, "labeled"));

  const totalLabels = await db.select({ count: sql`COUNT(*)` }).from(poolLabels);

  return c.json({
    tasksAvailable: Number(pending[0]?.count || 0),
    tasksCompleted: Number(labeled[0]?.count || 0),
    totalLabels: Number(totalLabels[0]?.count || 0),
  });
});

export default saasPool;
