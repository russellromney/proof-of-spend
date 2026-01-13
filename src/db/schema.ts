import { sqliteTable, text, integer, real, index } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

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
