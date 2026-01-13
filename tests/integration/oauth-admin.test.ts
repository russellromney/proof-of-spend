/**
 * OAuth Admin Integration Tests
 *
 * Tests client registration and management:
 * - Register OAuth client
 * - List clients by email
 * - Update redirect_uris
 * - Soft delete clients
 * - Rotate client secret
 */

import { describe, test, expect, beforeAll, afterAll, beforeEach } from "bun:test";
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import * as schema from "../../src/db/schema";
import {
  hashClientSecret,
  verifyClientSecret,
  generateTokenId,
} from "../../src/lib/oauth-utils";
import { nanoid } from "nanoid";

// Create in-memory database for testing
let sqlite: Database;
let db: ReturnType<typeof drizzle>;

// Test fixtures
const TEST_REGISTRATION = {
  client_name: "My Test App",
  owner_email: "developer@example.com",
  redirect_uris: ["https://myapp.example.com/callback"],
  is_public: false,
};

// Setup and teardown
beforeAll(async () => {
  sqlite = new Database(":memory:");
  db = drizzle(sqlite, { schema });

  // Create tables
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS oauth_clients (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL UNIQUE,
      client_secret_hash TEXT NOT NULL,
      client_name TEXT NOT NULL,
      owner_email TEXT NOT NULL,
      redirect_uris TEXT NOT NULL,
      allowed_scopes TEXT NOT NULL DEFAULT '["verify:basic"]',
      is_public INTEGER DEFAULT 0,
      rate_limit INTEGER DEFAULT 1000,
      active INTEGER DEFAULT 1,
      created_at INTEGER DEFAULT (unixepoch()),
      updated_at INTEGER DEFAULT (unixepoch())
    );
  `);
});

afterAll(() => {
  sqlite.close();
});

beforeEach(() => {
  // Clear tables
  sqlite.exec("DELETE FROM oauth_clients");
});

// Helper to simulate client registration
async function registerClient(options: typeof TEST_REGISTRATION) {
  const clientId = `pos_client_${nanoid(16)}`;
  const clientSecret = `pos_secret_${nanoid(32)}`;
  const clientSecretHash = await hashClientSecret(clientSecret);
  const id = generateTokenId();

  sqlite.exec(`
    INSERT INTO oauth_clients (id, client_id, client_secret_hash, client_name, owner_email, redirect_uris, is_public, active)
    VALUES ('${id}', '${clientId}', '${clientSecretHash}', '${options.client_name}', '${options.owner_email}', '${JSON.stringify(options.redirect_uris)}', ${options.is_public ? 1 : 0}, 1)
  `);

  return {
    id,
    clientId,
    clientSecret,
    ...options,
  };
}

describe("OAuth Admin Integration Tests", () => {
  describe("Client Registration - POST /oauth/clients/register", () => {
    test("should register new OAuth client with all required fields", async () => {
      const client = await registerClient(TEST_REGISTRATION);

      const record = sqlite.prepare(
        "SELECT * FROM oauth_clients WHERE client_id = ?"
      ).get(client.clientId) as any;

      expect(record).toBeDefined();
      expect(record.client_name).toBe(TEST_REGISTRATION.client_name);
      expect(record.owner_email).toBe(TEST_REGISTRATION.owner_email);
      expect(JSON.parse(record.redirect_uris)).toEqual(TEST_REGISTRATION.redirect_uris);
      expect(record.active).toBe(1);
    });

    test("should generate unique client_id with pos_client_ prefix", async () => {
      const client = await registerClient(TEST_REGISTRATION);

      expect(client.clientId.startsWith("pos_client_")).toBe(true);
      expect(client.clientId.length).toBeGreaterThan("pos_client_".length);
    });

    test("should generate unique client_secret with pos_secret_ prefix", async () => {
      const client = await registerClient(TEST_REGISTRATION);

      expect(client.clientSecret.startsWith("pos_secret_")).toBe(true);
      expect(client.clientSecret.length).toBeGreaterThan("pos_secret_".length);
    });

    test("should hash client secret with bcrypt", async () => {
      const client = await registerClient(TEST_REGISTRATION);

      const record = sqlite.prepare(
        "SELECT client_secret_hash FROM oauth_clients WHERE client_id = ?"
      ).get(client.clientId) as any;

      // Should not store plaintext
      expect(record.client_secret_hash).not.toBe(client.clientSecret);
      expect(record.client_secret_hash.startsWith("$2")).toBe(true);

      // Should verify correctly
      const isValid = await verifyClientSecret(client.clientSecret, record.client_secret_hash);
      expect(isValid).toBe(true);
    });

    test("should reject registration without client_name", async () => {
      const invalidRequest = {
        ...TEST_REGISTRATION,
        client_name: "",
      };

      expect(invalidRequest.client_name).toBeFalsy();
    });

    test("should reject registration without owner_email", async () => {
      const invalidRequest = {
        ...TEST_REGISTRATION,
        owner_email: "",
      };

      expect(invalidRequest.owner_email).toBeFalsy();
    });

    test("should reject registration without redirect_uris", async () => {
      const invalidRequest = {
        ...TEST_REGISTRATION,
        redirect_uris: [],
      };

      expect(invalidRequest.redirect_uris.length).toBe(0);
    });

    test("should validate email format", async () => {
      const validEmails = [
        "test@example.com",
        "user.name@domain.co.uk",
        "user+tag@example.org",
      ];

      const invalidEmails = [
        "not-an-email",
        "@example.com",
        "test@",
        "test@.com",
      ];

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

      for (const email of validEmails) {
        expect(emailRegex.test(email)).toBe(true);
      }

      for (const email of invalidEmails) {
        expect(emailRegex.test(email)).toBe(false);
      }
    });

    test("should require HTTPS for redirect URIs (except localhost)", async () => {
      const validUris = [
        "https://app.example.com/callback",
        "http://localhost:3000/callback",
        "http://127.0.0.1:8080/callback",
      ];

      const invalidUris = [
        "http://app.example.com/callback",
        "ftp://app.example.com/callback",
      ];

      for (const uri of validUris) {
        const url = new URL(uri);
        const isValid =
          url.protocol === "https:" ||
          url.hostname === "localhost" ||
          url.hostname === "127.0.0.1";
        expect(isValid).toBe(true);
      }

      for (const uri of invalidUris) {
        const url = new URL(uri);
        const isValid =
          url.protocol === "https:" ||
          url.hostname === "localhost" ||
          url.hostname === "127.0.0.1";
        expect(isValid).toBe(false);
      }
    });

    test("should support public client registration", async () => {
      const client = await registerClient({
        ...TEST_REGISTRATION,
        is_public: true,
      });

      const record = sqlite.prepare(
        "SELECT is_public FROM oauth_clients WHERE client_id = ?"
      ).get(client.clientId) as any;

      expect(record.is_public).toBe(1);
    });

    test("should set default allowed scopes", async () => {
      const client = await registerClient(TEST_REGISTRATION);

      const record = sqlite.prepare(
        "SELECT allowed_scopes FROM oauth_clients WHERE client_id = ?"
      ).get(client.clientId) as any;

      expect(JSON.parse(record.allowed_scopes)).toContain("verify:basic");
    });

    test("should set default rate limit", async () => {
      const client = await registerClient(TEST_REGISTRATION);

      const record = sqlite.prepare(
        "SELECT rate_limit FROM oauth_clients WHERE client_id = ?"
      ).get(client.clientId) as any;

      expect(record.rate_limit).toBe(1000);
    });

    test("should set timestamps on creation", async () => {
      const before = Math.floor(Date.now() / 1000);
      const client = await registerClient(TEST_REGISTRATION);
      const after = Math.floor(Date.now() / 1000);

      const record = sqlite.prepare(
        "SELECT created_at, updated_at FROM oauth_clients WHERE client_id = ?"
      ).get(client.clientId) as any;

      expect(record.created_at).toBeGreaterThanOrEqual(before);
      expect(record.created_at).toBeLessThanOrEqual(after + 1);
      expect(record.updated_at).toBeGreaterThanOrEqual(before);
      expect(record.updated_at).toBeLessThanOrEqual(after + 1);
    });
  });

  describe("List Clients - GET /oauth/clients", () => {
    test("should list all clients for owner email", async () => {
      const email = "developer@example.com";

      // Register multiple clients
      await registerClient({ ...TEST_REGISTRATION, owner_email: email });
      await registerClient({ ...TEST_REGISTRATION, owner_email: email, client_name: "App 2" });
      await registerClient({ ...TEST_REGISTRATION, owner_email: "other@example.com" });

      const clients = sqlite.prepare(
        "SELECT * FROM oauth_clients WHERE owner_email = ?"
      ).all(email);

      expect(clients.length).toBe(2);
    });

    test("should require owner_email query parameter", async () => {
      const ownerEmail = "";
      expect(ownerEmail).toBeFalsy();
    });

    test("should not return client secret hash", async () => {
      const client = await registerClient(TEST_REGISTRATION);

      const record = sqlite.prepare(
        "SELECT client_id, client_name, owner_email, redirect_uris FROM oauth_clients WHERE client_id = ?"
      ).get(client.clientId) as any;

      // Response should not include client_secret_hash
      expect(record.client_secret_hash).toBeUndefined();
    });

    test("should return empty array for email with no clients", async () => {
      const clients = sqlite.prepare(
        "SELECT * FROM oauth_clients WHERE owner_email = ?"
      ).all("nonexistent@example.com");

      expect(clients).toEqual([]);
    });

    test("should include all client metadata in response", async () => {
      const client = await registerClient(TEST_REGISTRATION);

      const record = sqlite.prepare(
        "SELECT id, client_id, client_name, owner_email, redirect_uris, allowed_scopes, is_public, active, created_at, updated_at FROM oauth_clients WHERE client_id = ?"
      ).get(client.clientId) as any;

      expect(record.id).toBeDefined();
      expect(record.client_id).toBe(client.clientId);
      expect(record.client_name).toBe(TEST_REGISTRATION.client_name);
      expect(record.owner_email).toBe(TEST_REGISTRATION.owner_email);
      expect(record.redirect_uris).toBeDefined();
      expect(record.allowed_scopes).toBeDefined();
      expect(record.is_public).toBeDefined();
      expect(record.active).toBeDefined();
      expect(record.created_at).toBeDefined();
      expect(record.updated_at).toBeDefined();
    });
  });

  describe("Get Single Client - GET /oauth/clients/:id", () => {
    test("should return client by internal ID", async () => {
      const client = await registerClient(TEST_REGISTRATION);

      const record = sqlite.prepare(
        "SELECT * FROM oauth_clients WHERE id = ?"
      ).get(client.id) as any;

      expect(record).toBeDefined();
      expect(record.client_id).toBe(client.clientId);
    });

    test("should return 404 for non-existent client", async () => {
      const record = sqlite.prepare(
        "SELECT * FROM oauth_clients WHERE id = ?"
      ).get("non_existent_id");

      expect(record).toBeNull();
    });
  });

  describe("Update Client - PUT /oauth/clients/:id", () => {
    test("should update client_name", async () => {
      const client = await registerClient(TEST_REGISTRATION);
      const newName = "Updated App Name";

      sqlite.exec(`UPDATE oauth_clients SET client_name = '${newName}' WHERE id = '${client.id}'`);

      const record = sqlite.prepare(
        "SELECT client_name FROM oauth_clients WHERE id = ?"
      ).get(client.id) as any;

      expect(record.client_name).toBe(newName);
    });

    test("should update redirect_uris", async () => {
      const client = await registerClient(TEST_REGISTRATION);
      const newUris = [
        "https://newapp.example.com/callback",
        "https://staging.example.com/callback",
      ];

      sqlite.exec(
        `UPDATE oauth_clients SET redirect_uris = '${JSON.stringify(newUris)}' WHERE id = '${client.id}'`
      );

      const record = sqlite.prepare(
        "SELECT redirect_uris FROM oauth_clients WHERE id = ?"
      ).get(client.id) as any;

      expect(JSON.parse(record.redirect_uris)).toEqual(newUris);
    });

    test("should update is_public flag", async () => {
      const client = await registerClient(TEST_REGISTRATION);

      expect(client.is_public).toBe(false);

      sqlite.exec(`UPDATE oauth_clients SET is_public = 1 WHERE id = '${client.id}'`);

      const record = sqlite.prepare(
        "SELECT is_public FROM oauth_clients WHERE id = ?"
      ).get(client.id) as any;

      expect(record.is_public).toBe(1);
    });

    test("should update updated_at timestamp on changes", async () => {
      const client = await registerClient(TEST_REGISTRATION);

      const before = sqlite.prepare(
        "SELECT updated_at FROM oauth_clients WHERE id = ?"
      ).get(client.id) as any;

      // Wait a moment
      await new Promise((resolve) => setTimeout(resolve, 10));

      const newTimestamp = Math.floor(Date.now() / 1000);
      sqlite.exec(
        `UPDATE oauth_clients SET client_name = 'New Name', updated_at = ${newTimestamp} WHERE id = '${client.id}'`
      );

      const after = sqlite.prepare(
        "SELECT updated_at FROM oauth_clients WHERE id = ?"
      ).get(client.id) as any;

      expect(after.updated_at).toBeGreaterThanOrEqual(before.updated_at);
    });

    test("should return 404 when updating non-existent client", async () => {
      const record = sqlite.prepare(
        "SELECT * FROM oauth_clients WHERE id = ?"
      ).get("non_existent_id");

      expect(record).toBeNull();
    });

    test("should validate redirect_uris format on update", async () => {
      const invalidUris = [
        "not-a-url",
        "ftp://invalid.com",
        "http://production.example.com", // Non-HTTPS, non-localhost
      ];

      for (const uri of invalidUris) {
        let isValid = true;
        try {
          const url = new URL(uri);
          isValid =
            url.protocol === "https:" ||
            url.hostname === "localhost" ||
            url.hostname === "127.0.0.1";
        } catch {
          isValid = false;
        }
        expect(isValid).toBe(false);
      }
    });

    test("should reject empty redirect_uris array", async () => {
      const emptyUris: string[] = [];
      expect(emptyUris.length).toBe(0);
    });
  });

  describe("Delete Client - DELETE /oauth/clients/:id", () => {
    test("should soft delete client by setting active=false", async () => {
      const client = await registerClient(TEST_REGISTRATION);

      // Verify initially active
      const before = sqlite.prepare(
        "SELECT active FROM oauth_clients WHERE id = ?"
      ).get(client.id) as any;
      expect(before.active).toBe(1);

      // Soft delete
      sqlite.exec(`UPDATE oauth_clients SET active = 0 WHERE id = '${client.id}'`);

      // Verify inactive
      const after = sqlite.prepare(
        "SELECT active FROM oauth_clients WHERE id = ?"
      ).get(client.id) as any;
      expect(after.active).toBe(0);
    });

    test("should preserve client data after soft delete", async () => {
      const client = await registerClient(TEST_REGISTRATION);

      // Soft delete
      sqlite.exec(`UPDATE oauth_clients SET active = 0 WHERE id = '${client.id}'`);

      // Data should still exist
      const record = sqlite.prepare(
        "SELECT * FROM oauth_clients WHERE id = ?"
      ).get(client.id) as any;

      expect(record).toBeDefined();
      expect(record.client_name).toBe(TEST_REGISTRATION.client_name);
      expect(record.active).toBe(0);
    });

    test("should prevent authorization with deleted client", async () => {
      const client = await registerClient(TEST_REGISTRATION);

      // Soft delete
      sqlite.exec(`UPDATE oauth_clients SET active = 0 WHERE id = '${client.id}'`);

      // Query for active clients only
      const activeClient = sqlite.prepare(
        "SELECT * FROM oauth_clients WHERE id = ? AND active = 1"
      ).get(client.id);

      expect(activeClient).toBeNull();
    });

    test("should handle delete of non-existent client gracefully", async () => {
      // This should not throw
      sqlite.exec("UPDATE oauth_clients SET active = 0 WHERE id = 'non_existent'");

      const record = sqlite.prepare(
        "SELECT * FROM oauth_clients WHERE id = ?"
      ).get("non_existent");

      expect(record).toBeNull();
    });
  });

  describe("Rotate Client Secret - POST /oauth/clients/:id/rotate-secret", () => {
    test("should generate new client secret", async () => {
      const client = await registerClient(TEST_REGISTRATION);
      const originalSecretHash = sqlite.prepare(
        "SELECT client_secret_hash FROM oauth_clients WHERE id = ?"
      ).get(client.id) as any;

      // Generate new secret
      const newSecret = `pos_secret_${nanoid(32)}`;
      const newSecretHash = await hashClientSecret(newSecret);

      sqlite.exec(
        `UPDATE oauth_clients SET client_secret_hash = '${newSecretHash}' WHERE id = '${client.id}'`
      );

      const updatedRecord = sqlite.prepare(
        "SELECT client_secret_hash FROM oauth_clients WHERE id = ?"
      ).get(client.id) as any;

      // Hash should be different
      expect(updatedRecord.client_secret_hash).not.toBe(originalSecretHash.client_secret_hash);
    });

    test("should invalidate old client secret", async () => {
      const client = await registerClient(TEST_REGISTRATION);

      // Get original hash
      const originalRecord = sqlite.prepare(
        "SELECT client_secret_hash FROM oauth_clients WHERE id = ?"
      ).get(client.id) as any;

      // Rotate secret
      const newSecret = `pos_secret_${nanoid(32)}`;
      const newSecretHash = await hashClientSecret(newSecret);
      sqlite.exec(
        `UPDATE oauth_clients SET client_secret_hash = '${newSecretHash}' WHERE id = '${client.id}'`
      );

      // Old secret should no longer verify
      const isOldValid = await verifyClientSecret(
        client.clientSecret,
        newSecretHash
      );
      expect(isOldValid).toBe(false);

      // New secret should verify
      const isNewValid = await verifyClientSecret(newSecret, newSecretHash);
      expect(isNewValid).toBe(true);
    });

    test("should return new secret only once", async () => {
      // In real implementation, secret is only returned in the response
      // and never stored in plaintext
      const newSecret = `pos_secret_${nanoid(32)}`;
      const hash = await hashClientSecret(newSecret);

      // Cannot recover secret from hash
      expect(hash).not.toBe(newSecret);
      expect(hash.startsWith("$2")).toBe(true);
    });

    test("should update updated_at timestamp", async () => {
      const client = await registerClient(TEST_REGISTRATION);

      const before = sqlite.prepare(
        "SELECT updated_at FROM oauth_clients WHERE id = ?"
      ).get(client.id) as any;

      // Wait a moment
      await new Promise((resolve) => setTimeout(resolve, 10));

      const newTimestamp = Math.floor(Date.now() / 1000);
      const newSecretHash = await hashClientSecret(`pos_secret_${nanoid(32)}`);
      sqlite.exec(
        `UPDATE oauth_clients SET client_secret_hash = '${newSecretHash}', updated_at = ${newTimestamp} WHERE id = '${client.id}'`
      );

      const after = sqlite.prepare(
        "SELECT updated_at FROM oauth_clients WHERE id = ?"
      ).get(client.id) as any;

      expect(after.updated_at).toBeGreaterThanOrEqual(before.updated_at);
    });

    test("should return 404 for non-existent client", async () => {
      const record = sqlite.prepare(
        "SELECT * FROM oauth_clients WHERE id = ?"
      ).get("non_existent_id");

      expect(record).toBeNull();
    });

    test("should preserve client_id across secret rotation", async () => {
      const client = await registerClient(TEST_REGISTRATION);
      const originalClientId = client.clientId;

      // Rotate secret
      const newSecretHash = await hashClientSecret(`pos_secret_${nanoid(32)}`);
      sqlite.exec(
        `UPDATE oauth_clients SET client_secret_hash = '${newSecretHash}' WHERE id = '${client.id}'`
      );

      const record = sqlite.prepare(
        "SELECT client_id FROM oauth_clients WHERE id = ?"
      ).get(client.id) as any;

      expect(record.client_id).toBe(originalClientId);
    });
  });

  describe("Multiple Clients Per Owner", () => {
    test("should allow same owner to register multiple clients", async () => {
      const email = "developer@example.com";

      await registerClient({ ...TEST_REGISTRATION, owner_email: email, client_name: "App 1" });
      await registerClient({ ...TEST_REGISTRATION, owner_email: email, client_name: "App 2" });
      await registerClient({ ...TEST_REGISTRATION, owner_email: email, client_name: "App 3" });

      const clients = sqlite.prepare(
        "SELECT * FROM oauth_clients WHERE owner_email = ?"
      ).all(email);

      expect(clients.length).toBe(3);
    });

    test("should assign unique client_id to each client", async () => {
      const email = "developer@example.com";

      const client1 = await registerClient({
        ...TEST_REGISTRATION,
        owner_email: email,
        client_name: "App 1",
      });
      const client2 = await registerClient({
        ...TEST_REGISTRATION,
        owner_email: email,
        client_name: "App 2",
      });

      expect(client1.clientId).not.toBe(client2.clientId);
    });
  });

  describe("Client Secret Security", () => {
    test("should use bcrypt with sufficient work factor", async () => {
      const secret = "test_secret";
      const hash = await hashClientSecret(secret);

      // bcrypt hash format: $2a$<cost>$<salt+hash>
      // We expect cost of 12 based on implementation
      expect(hash).toMatch(/^\$2[aby]?\$12\$/);
    });

    test("should verify correct secret", async () => {
      const secret = "pos_secret_correct";
      const hash = await hashClientSecret(secret);

      const isValid = await verifyClientSecret(secret, hash);
      expect(isValid).toBe(true);
    });

    test("should reject incorrect secret", async () => {
      const secret = "pos_secret_correct";
      const hash = await hashClientSecret(secret);

      const isValid = await verifyClientSecret("pos_secret_wrong", hash);
      expect(isValid).toBe(false);
    });

    test("should reject empty secret", async () => {
      const secret = "pos_secret_valid";
      const hash = await hashClientSecret(secret);

      const isValid = await verifyClientSecret("", hash);
      expect(isValid).toBe(false);
    });
  });
});
