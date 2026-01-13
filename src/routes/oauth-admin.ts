import { Hono } from "hono";
import { db } from "../db/index.ts";
import { oauthClients } from "../db/schema.ts";
import { eq } from "drizzle-orm";
import { hashClientSecret, generateTokenId } from "../lib/oauth-utils.ts";
import { nanoid } from "nanoid";
import type { OAuthClientRegistrationRequest, OAuthClientRegistrationResponse } from "../lib/types.ts";

const router = new Hono();

/**
 * POST /oauth/clients/register
 * Register a new OAuth client
 *
 * Body:
 * - client_name: string
 * - owner_email: string
 * - redirect_uris: string[]
 * - is_public: boolean (optional)
 */

router.post("/clients/register", async (c) => {
  const body: OAuthClientRegistrationRequest = await c.req.json();

  // Validate required fields
  if (!body.client_name || !body.owner_email || !body.redirect_uris || body.redirect_uris.length === 0) {
    return c.json(
      {
        error: "invalid_request",
        error_description:
          "client_name, owner_email, and redirect_uris are required",
      },
      400
    );
  }

  // Validate email format (basic)
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(body.owner_email)) {
    return c.json(
      {
        error: "invalid_request",
        error_description: "owner_email must be a valid email address",
      },
      400
    );
  }

  // Validate redirect URIs
  for (const uri of body.redirect_uris) {
    try {
      const url = new URL(uri);
      // Basic validation: must be HTTPS (except localhost)
      if (
        url.protocol !== "https:" &&
        url.hostname !== "localhost" &&
        url.hostname !== "127.0.0.1"
      ) {
        return c.json(
          {
            error: "invalid_request",
            error_description:
              "redirect_uris must be HTTPS (except localhost for development)",
          },
          400
        );
      }
    } catch {
      return c.json(
        {
          error: "invalid_request",
          error_description: "redirect_uris must be valid URLs",
        },
        400
      );
    }
  }

  // Generate client credentials
  const clientId = `pos_client_${nanoid(16)}`;
  const clientSecret = `pos_secret_${nanoid(32)}`;
  const clientSecretHash = await hashClientSecret(clientSecret);

  // Store client
  await db.insert(oauthClients).values({
    id: generateTokenId(),
    clientId,
    clientSecretHash,
    clientName: body.client_name,
    ownerEmail: body.owner_email,
    redirectUris: JSON.stringify(body.redirect_uris),
    allowedScopes: JSON.stringify(["verify:basic"]),
    isPublic: body.is_public || false,
    rateLimit: 1000,
    active: true,
  });

  const response: OAuthClientRegistrationResponse = {
    client_id: clientId,
    client_secret: clientSecret, // Only shown once!
    client_name: body.client_name,
    redirect_uris: body.redirect_uris,
    created_at: Math.floor(Date.now() / 1000),
  };

  return c.json(response, 201);
});

/**
 * GET /oauth/clients
 * List clients for an owner email
 *
 * Query params:
 * - owner_email: string (required)
 */

router.get("/clients", async (c) => {
  const ownerEmail = c.req.query("owner_email");

  if (!ownerEmail) {
    return c.json(
      {
        error: "invalid_request",
        error_description: "owner_email query parameter is required",
      },
      400
    );
  }

  const clients = await db
    .select()
    .from(oauthClients)
    .where(eq(oauthClients.ownerEmail, ownerEmail));

  // Don't return secret hashes
  const response = clients.map((client) => ({
    id: client.id,
    client_id: client.clientId,
    client_name: client.clientName,
    redirect_uris: JSON.parse(client.redirectUris),
    allowed_scopes: JSON.parse(client.allowedScopes),
    is_public: client.isPublic,
    active: client.active,
    created_at: Math.floor(client.createdAt.getTime() / 1000),
    updated_at: Math.floor(client.updatedAt.getTime() / 1000),
  }));

  return c.json(response);
});

/**
 * GET /oauth/clients/:id
 * Get a specific client
 */

router.get("/clients/:id", async (c) => {
  const clientId = c.req.param("id");

  const client = await db
    .select()
    .from(oauthClients)
    .where(eq(oauthClients.id, clientId))
    .limit(1);

  if (!client || client.length === 0) {
    return c.json(
      {
        error: "not_found",
        error_description: "Client not found",
      },
      404
    );
  }

  const c_obj = client[0];
  const response = {
    id: c_obj.id,
    client_id: c_obj.clientId,
    client_name: c_obj.clientName,
    owner_email: c_obj.ownerEmail,
    redirect_uris: JSON.parse(c_obj.redirectUris),
    allowed_scopes: JSON.parse(c_obj.allowedScopes),
    is_public: c_obj.isPublic,
    active: c_obj.active,
    created_at: Math.floor(c_obj.createdAt.getTime() / 1000),
    updated_at: Math.floor(c_obj.updatedAt.getTime() / 1000),
  };

  return c.json(response);
});

/**
 * PUT /oauth/clients/:id
 * Update a client
 *
 * Body (optional fields):
 * - client_name: string
 * - redirect_uris: string[]
 * - is_public: boolean
 */

router.put("/clients/:id", async (c) => {
  const clientId = c.req.param("id");
  const body = await c.req.json();

  // Look up client
  const client = await db
    .select()
    .from(oauthClients)
    .where(eq(oauthClients.id, clientId))
    .limit(1);

  if (!client || client.length === 0) {
    return c.json(
      {
        error: "not_found",
        error_description: "Client not found",
      },
      404
    );
  }

  // Validate redirect_uris if provided
  if (body.redirect_uris) {
    if (!Array.isArray(body.redirect_uris) || body.redirect_uris.length === 0) {
      return c.json(
        {
          error: "invalid_request",
          error_description: "redirect_uris must be a non-empty array",
        },
        400
      );
    }

    for (const uri of body.redirect_uris) {
      try {
        const url = new URL(uri);
        if (
          url.protocol !== "https:" &&
          url.hostname !== "localhost" &&
          url.hostname !== "127.0.0.1"
        ) {
          return c.json(
            {
              error: "invalid_request",
              error_description:
                "redirect_uris must be HTTPS (except localhost for development)",
            },
            400
          );
        }
      } catch {
        return c.json(
          {
            error: "invalid_request",
            error_description: "redirect_uris must be valid URLs",
          },
          400
        );
      }
    }
  }

  // Build update object
  const updates: Record<string, unknown> = {
    updatedAt: new Date(),
  };

  if (body.client_name) {
    updates.clientName = body.client_name;
  }
  if (body.redirect_uris) {
    updates.redirectUris = JSON.stringify(body.redirect_uris);
  }
  if (typeof body.is_public === "boolean") {
    updates.isPublic = body.is_public;
  }

  // Update client
  await db
    .update(oauthClients)
    .set(updates)
    .where(eq(oauthClients.id, clientId));

  // Return updated client
  const updated = await db
    .select()
    .from(oauthClients)
    .where(eq(oauthClients.id, clientId))
    .limit(1);

  if (!updated || updated.length === 0) {
    return c.json(
      {
        error: "server_error",
        error_description: "Failed to update client",
      },
      500
    );
  }

  const c_obj = updated[0];
  const response = {
    id: c_obj.id,
    client_id: c_obj.clientId,
    client_name: c_obj.clientName,
    owner_email: c_obj.ownerEmail,
    redirect_uris: JSON.parse(c_obj.redirectUris),
    allowed_scopes: JSON.parse(c_obj.allowedScopes),
    is_public: c_obj.isPublic,
    active: c_obj.active,
    created_at: Math.floor(c_obj.createdAt.getTime() / 1000),
    updated_at: Math.floor(c_obj.updatedAt.getTime() / 1000),
  };

  return c.json(response);
});

/**
 * DELETE /oauth/clients/:id
 * Delete a client
 */

router.delete("/clients/:id", async (c) => {
  const clientId = c.req.param("id");

  // Soft delete by marking inactive
  await db
    .update(oauthClients)
    .set({ active: false })
    .where(eq(oauthClients.id, clientId));

  return c.json({ deleted: true });
});

/**
 * POST /oauth/clients/:id/rotate-secret
 * Rotate client secret
 */

router.post("/clients/:id/rotate-secret", async (c) => {
  const clientId = c.req.param("id");

  // Look up client
  const client = await db
    .select()
    .from(oauthClients)
    .where(eq(oauthClients.id, clientId))
    .limit(1);

  if (!client || client.length === 0) {
    return c.json(
      {
        error: "not_found",
        error_description: "Client not found",
      },
      404
    );
  }

  // Generate new secret
  const newSecret = `pos_secret_${nanoid(32)}`;
  const newSecretHash = await hashClientSecret(newSecret);

  // Update client
  await db
    .update(oauthClients)
    .set({ clientSecretHash: newSecretHash, updatedAt: new Date() })
    .where(eq(oauthClients.id, clientId));

  return c.json({
    client_id: client[0].clientId,
    client_secret: newSecret, // Only shown once!
    message: "Secret rotated successfully. Update your application with the new secret.",
  });
});

export default router;
