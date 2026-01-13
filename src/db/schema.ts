import { sqliteTable, text, integer, real, index } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

// ============================================
// SaaS Platform Tables (Multi-tenant labeling)
// ============================================

// Organizations (tenants)
export const orgs = sqliteTable(
  "orgs",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    billingTier: text("billing_tier").default("free_beta"), // "free_beta" | "stake"
    stakeBalanceCents: integer("stake_balance_cents").default(0),
    storageUsedBytes: integer("storage_used_bytes").default(0),
    createdAt: integer("created_at", { mode: "timestamp" }).default(sql`(unixepoch())`),
  },
  (table) => ({
    slugIdx: index("orgs_slug_idx").on(table.slug),
  })
);

// SaaS users (dashboard users, not verification users)
export const saasUsers = sqliteTable(
  "saas_users",
  {
    id: text("id").primaryKey(),
    email: text("email").notNull().unique(),
    passwordHash: text("password_hash").notNull(),
    name: text("name"),
    createdAt: integer("created_at", { mode: "timestamp" }).default(sql`(unixepoch())`),
    lastLoginAt: integer("last_login_at", { mode: "timestamp" }),
  },
  (table) => ({
    emailIdx: index("saas_users_email_idx").on(table.email),
  })
);

// Org memberships (many-to-many: users <-> orgs)
export const orgUsers = sqliteTable(
  "org_users",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull().references(() => orgs.id),
    userId: text("user_id").notNull().references(() => saasUsers.id),
    role: text("role").notNull().default("member"), // "owner" | "admin" | "member"
    invitedAt: integer("invited_at", { mode: "timestamp" }).default(sql`(unixepoch())`),
    joinedAt: integer("joined_at", { mode: "timestamp" }),
  },
  (table) => ({
    orgIdx: index("org_users_org_idx").on(table.orgId),
    userIdx: index("org_users_user_idx").on(table.userId),
  })
);

// Projects (within orgs)
export const projects = sqliteTable(
  "projects",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id").notNull().references(() => orgs.id),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    classificationPrompt: text("classification_prompt").notNull(),
    labelsRequired: integer("labels_required").default(3),
    autoDeleteAfterLabels: integer("auto_delete_after_labels", { mode: "boolean" }).default(true),
    webhookUrl: text("webhook_url"),
    webhookSecret: text("webhook_secret"),
    createdAt: integer("created_at", { mode: "timestamp" }).default(sql`(unixepoch())`),
  },
  (table) => ({
    orgIdx: index("projects_org_idx").on(table.orgId),
    slugIdx: index("projects_slug_idx").on(table.orgId, table.slug),
  })
);

// Project API keys
export const projectApiKeys = sqliteTable(
  "project_api_keys",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id").notNull().references(() => projects.id),
    keyHash: text("key_hash").notNull(),
    keyPrefix: text("key_prefix").notNull(), // first 8 chars for display
    name: text("name").notNull(),
    lastUsedAt: integer("last_used_at", { mode: "timestamp" }),
    createdAt: integer("created_at", { mode: "timestamp" }).default(sql`(unixepoch())`),
    revokedAt: integer("revoked_at", { mode: "timestamp" }),
  },
  (table) => ({
    projectIdx: index("project_api_keys_project_idx").on(table.projectId),
    keyHashIdx: index("project_api_keys_hash_idx").on(table.keyHash),
  })
);

// Task pool (images to be labeled)
export const taskPool = sqliteTable(
  "task_pool",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id").notNull().references(() => projects.id),
    contentType: text("content_type").notNull().default("image"), // "image" | "text"
    contentUrl: text("content_url").notNull(), // R2 URL or external URL
    contentHash: text("content_hash"), // for deduplication
    contentSizeBytes: integer("content_size_bytes"),
    status: text("status").notNull().default("pending"), // "pending" | "in_progress" | "labeled" | "deleted"
    labelsCount: integer("labels_count").default(0),
    consensusLabel: text("consensus_label"),
    consensusConfidence: real("consensus_confidence"),
    createdAt: integer("created_at", { mode: "timestamp" }).default(sql`(unixepoch())`),
    labeledAt: integer("labeled_at", { mode: "timestamp" }),
    deletedAt: integer("deleted_at", { mode: "timestamp" }),
  },
  (table) => ({
    projectIdx: index("task_pool_project_idx").on(table.projectId),
    statusIdx: index("task_pool_status_idx").on(table.status),
    hashIdx: index("task_pool_hash_idx").on(table.contentHash),
  })
);

// Labels (individual classifications)
export const poolLabels = sqliteTable(
  "pool_labels",
  {
    id: text("id").primaryKey(),
    taskId: text("task_id").notNull().references(() => taskPool.id),
    labelValue: text("label_value").notNull(),
    provider: text("provider"), // "openai" | "anthropic" | "google"
    tokenCostCents: real("token_cost_cents"),
    verificationProofHash: text("verification_proof_hash"),
    createdAt: integer("created_at", { mode: "timestamp" }).default(sql`(unixepoch())`),
  },
  (table) => ({
    taskIdx: index("pool_labels_task_idx").on(table.taskId),
  })
);

// Webhook delivery log
export const webhooksLog = sqliteTable(
  "webhooks_log",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id").notNull().references(() => projects.id),
    taskId: text("task_id").references(() => taskPool.id),
    eventType: text("event_type").notNull(), // "task.labeled" | "task.deleted"
    payload: text("payload").notNull(), // JSON
    statusCode: integer("status_code"),
    attempts: integer("attempts").default(0),
    nextRetryAt: integer("next_retry_at", { mode: "timestamp" }),
    deliveredAt: integer("delivered_at", { mode: "timestamp" }),
    createdAt: integer("created_at", { mode: "timestamp" }).default(sql`(unixepoch())`),
  },
  (table) => ({
    projectIdx: index("webhooks_log_project_idx").on(table.projectId),
    taskIdx: index("webhooks_log_task_idx").on(table.taskId),
    retryIdx: index("webhooks_log_retry_idx").on(table.nextRetryAt),
  })
);

// SaaS sessions (for dashboard auth)
export const saasSessions = sqliteTable(
  "saas_sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => saasUsers.id),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp" }).default(sql`(unixepoch())`),
  },
  (table) => ({
    userIdx: index("saas_sessions_user_idx").on(table.userId),
    tokenIdx: index("saas_sessions_token_idx").on(table.tokenHash),
  })
);

// ============================================
// Original Proof-of-Spend Tables
// ============================================

// Users who have verified through proof-of-spend
export const users = sqliteTable(
  "users",
  {
    id: text("id").primaryKey(),
    apiKey: text("api_key").notNull().unique(),
    createdAt: integer("created_at", { mode: "timestamp" }).default(sql`(unixepoch())`),
    verifiedAt: integer("verified_at", { mode: "timestamp" }),
    // Provider that was used for verification
    verificationProvider: text("verification_provider"),
    // Overall accuracy score (0-100)
    accuracyScore: real("accuracy_score").default(0),
    // Number of annotations completed
    annotationCount: integer("annotation_count").default(0),
  },
  (table) => ({
    createdAtIdx: index("users_created_at_idx").on(table.createdAt),
    verifiedIdx: index("users_verified_idx").on(table.verifiedAt),
  })
);

// Annotation task templates
export const annotationTasks = sqliteTable(
  "annotation_tasks",
  {
    id: text("id").primaryKey(),
    category: text("category").notNull(), // "sentiment", "entity", "summarization", "toxicity", "paraphrase"
    prompt: text("prompt").notNull(),
    exampleText: text("example_text").notNull(),
    expectedAnswer: text("expected_answer"), // Ground truth for quality validation
    difficulty: text("difficulty").default("medium"), // "easy", "medium", "hard"
    isTestTask: integer("is_test_task", { mode: "boolean" }).default(false), // Used for accuracy scoring
    createdAt: integer("created_at", { mode: "timestamp" }).default(sql`(unixepoch())`),
    active: integer("active", { mode: "boolean" }).default(true),
  },
  (table) => ({
    categoryIdx: index("tasks_category_idx").on(table.category),
    activeIdx: index("tasks_active_idx").on(table.active),
  })
);

// Verification challenges in progress
export const verificationChallenges = sqliteTable(
  "verification_challenges",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    taskId: text("task_id")
      .notNull()
      .references(() => annotationTasks.id),
    challengeCode: text("challenge_code").notNull(),
    status: text("status").default("pending"), // "pending", "submitted", "verified", "expired"
    provider: text("provider"), // Which LLM provider they used
    createdAt: integer("created_at", { mode: "timestamp" }).default(sql`(unixepoch())`),
    expiresAt: integer("expires_at", { mode: "timestamp" }),
  },
  (table) => ({
    userIdIdx: index("challenges_user_id_idx").on(table.userId),
    statusIdx: index("challenges_status_idx").on(table.status),
  })
);

// User annotations (responses to tasks)
export const annotations = sqliteTable(
  "annotations",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    taskId: text("task_id")
      .notNull()
      .references(() => annotationTasks.id),
    challengeId: text("challenge_id")
      .notNull()
      .references(() => verificationChallenges.id),
    response: text("response").notNull(),
    isCorrect: integer("is_correct", { mode: "boolean" }), // Validation against expectedAnswer
    qualityScore: real("quality_score"), // 0-100 based on validation
    createdAt: integer("created_at", { mode: "timestamp" }).default(sql`(unixepoch())`),
  },
  (table) => ({
    userIdIdx: index("annotations_user_id_idx").on(table.userId),
    taskIdIdx: index("annotations_task_id_idx").on(table.taskId),
  })
);

// API keys for customers to access annotations
export const customerApiKeys = sqliteTable(
  "customer_api_keys",
  {
    id: text("id").primaryKey(),
    apiKey: text("api_key").notNull().unique(),
    customerName: text("customer_name").notNull(),
    minimumAccuracy: real("minimum_accuracy").default(0.8), // 0.8 = 80%
    rateLimit: integer("rate_limit").default(1000), // requests per day
    createdAt: integer("created_at", { mode: "timestamp" }).default(sql`(unixepoch())`),
    active: integer("active", { mode: "boolean" }).default(true),
  },
  (table) => ({
    activeIdx: index("customer_keys_active_idx").on(table.active),
  })
);

// OAuth clients (developer applications)
export const oauthClients = sqliteTable(
  "oauth_clients",
  {
    id: text("id").primaryKey(),
    clientId: text("client_id").notNull().unique(),
    clientSecretHash: text("client_secret_hash").notNull(), // bcrypt hashed
    clientName: text("client_name").notNull(),
    ownerEmail: text("owner_email").notNull(),
    redirectUris: text("redirect_uris").notNull(), // JSON array
    allowedScopes: text("allowed_scopes")
      .notNull()
      .default('["verify:basic"]'), // JSON array
    isPublic: integer("is_public", { mode: "boolean" }).default(false), // true for mobile/SPA
    rateLimit: integer("rate_limit").default(1000), // requests per hour
    active: integer("active", { mode: "boolean" }).default(true),
    createdAt: integer("created_at", { mode: "timestamp" }).default(sql`(unixepoch())`),
    updatedAt: integer("updated_at", { mode: "timestamp" }).default(sql`(unixepoch())`),
  },
  (table) => ({
    clientIdIdx: index("oauth_clients_client_id_idx").on(table.clientId),
    ownerIdx: index("oauth_clients_owner_idx").on(table.ownerEmail),
  })
);

// OAuth authorization codes (short-lived, single-use)
export const oauthAuthorizationCodes = sqliteTable(
  "oauth_authorization_codes",
  {
    id: text("id").primaryKey(),
    code: text("code").notNull().unique(),
    clientId: text("client_id")
      .notNull()
      .references(() => oauthClients.clientId),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    redirectUri: text("redirect_uri").notNull(),
    scope: text("scope").notNull(),
    codeChallenge: text("code_challenge"), // PKCE S256
    codeChallengeMethod: text("code_challenge_method"), // 'S256'
    expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
    used: integer("used", { mode: "boolean" }).default(false),
    createdAt: integer("created_at", { mode: "timestamp" }).default(sql`(unixepoch())`),
  },
  (table) => ({
    codeIdx: index("oauth_codes_code_idx").on(table.code),
    clientIdx: index("oauth_codes_client_idx").on(table.clientId),
    userIdx: index("oauth_codes_user_idx").on(table.userId),
    expiresIdx: index("oauth_codes_expires_idx").on(table.expiresAt),
  })
);

// OAuth access tokens (audit trail, tokens themselves are JWTs)
export const oauthAccessTokens = sqliteTable(
  "oauth_access_tokens",
  {
    id: text("id").primaryKey(),
    clientId: text("client_id")
      .notNull()
      .references(() => oauthClients.clientId),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    scope: text("scope").notNull(),
    jti: text("jti").notNull().unique(), // JWT ID for revocation
    expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
    revoked: integer("revoked", { mode: "boolean" }).default(false),
    createdAt: integer("created_at", { mode: "timestamp" }).default(sql`(unixepoch())`),
  },
  (table) => ({
    jtiIdx: index("oauth_tokens_jti_idx").on(table.jti),
    clientIdx: index("oauth_tokens_client_idx").on(table.clientId),
    userIdx: index("oauth_tokens_user_idx").on(table.userId),
    revokedIdx: index("oauth_tokens_revoked_idx").on(table.revoked),
  })
);

// OAuth refresh tokens (optional, for long-lived sessions)
export const oauthRefreshTokens = sqliteTable(
  "oauth_refresh_tokens",
  {
    id: text("id").primaryKey(),
    tokenHash: text("token_hash").notNull().unique(),
    clientId: text("client_id")
      .notNull()
      .references(() => oauthClients.clientId),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    scope: text("scope").notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
    revoked: integer("revoked", { mode: "boolean" }).default(false),
    createdAt: integer("created_at", { mode: "timestamp" }).default(sql`(unixepoch())`),
  },
  (table) => ({
    tokenHashIdx: index("oauth_refresh_tokens_hash_idx").on(table.tokenHash),
    clientIdx: index("oauth_refresh_tokens_client_idx").on(table.clientId),
    userIdx: index("oauth_refresh_tokens_user_idx").on(table.userId),
  })
);
