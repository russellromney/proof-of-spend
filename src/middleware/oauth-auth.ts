import { Hono, MiddlewareHandler } from "hono";
import { verify } from "hono/jwt";
import { db } from "../db/index.ts";
import { oauthClients, oauthAccessTokens } from "../db/schema.ts";
import { eq } from "drizzle-orm";
import { verifyClientSecret } from "../lib/oauth-utils.ts";

/**
 * Middleware to verify OAuth client credentials (client_id + client_secret)
 * Extracts Basic auth or POST body parameters
 */

export function authenticateClient(): MiddlewareHandler {
  return async (c, next) => {
    const authHeader = c.req.header("Authorization");
    let clientId: string | null = null;
    let clientSecret: string | null = null;

    // Try Basic Auth first
    if (authHeader?.startsWith("Basic ")) {
      const encoded = authHeader.slice(6);
      const decoded = atob(encoded);
      const [id, secret] = decoded.split(":");
      clientId = id;
      clientSecret = secret;
    }

    // Fall back to POST body
    if (!clientId || !clientSecret) {
      try {
        const body = await c.req.json();
        clientId = body.client_id;
        clientSecret = body.client_secret;
      } catch {
        // Body is not JSON, skip
      }
    }

    if (!clientId || !clientSecret) {
      return c.json(
        {
          error: "invalid_client",
          error_description:
            "Client authentication failed. Provide client_id and client_secret via Basic auth or POST body.",
        },
        401
      );
    }

    // Look up client
    const client = await db
      .select()
      .from(oauthClients)
      .where(eq(oauthClients.clientId, clientId))
      .limit(1);

    if (!client || client.length === 0 || !client[0].active) {
      return c.json(
        {
          error: "invalid_client",
          error_description: "Client not found or inactive.",
        },
        401
      );
    }

    // Verify secret
    const secretValid = await verifyClientSecret(
      clientSecret,
      client[0].clientSecretHash
    );
    if (!secretValid) {
      return c.json(
        {
          error: "invalid_client",
          error_description: "Client secret is incorrect.",
        },
        401
      );
    }

    // Attach client to context
    c.set("oauth_client", client[0]);
    await next();
  };
}

/**
 * Middleware to verify OAuth access token (JWT)
 * Expects: Authorization: Bearer <token>
 */

export function authenticateToken(secret: string): MiddlewareHandler {
  return async (c, next) => {
    const authHeader = c.req.header("Authorization");

    if (!authHeader?.startsWith("Bearer ")) {
      return c.json(
        {
          error: "invalid_token",
          error_description: "Missing or invalid Authorization header.",
        },
        401
      );
    }

    const token = authHeader.slice(7);

    try {
      // Verify JWT signature and claims
      const payload = (await verify(token, secret)) as Record<string, unknown>;

      // Check expiration (verify should handle this, but double-check)
      if (typeof payload.exp === "number" && payload.exp < Math.floor(Date.now() / 1000)) {
        return c.json(
          {
            error: "invalid_token",
            error_description: "Token has expired.",
          },
          401
        );
      }

      // Check if token is revoked
      const jti = payload.jti as string;
      if (jti) {
        const tokenRecord = await db
          .select()
          .from(oauthAccessTokens)
          .where(eq(oauthAccessTokens.jti, jti))
          .limit(1);

        if (tokenRecord && tokenRecord.length > 0 && tokenRecord[0].revoked) {
          return c.json(
            {
              error: "invalid_token",
              error_description: "Token has been revoked.",
            },
            401
          );
        }
      }

      // Attach token payload to context
      c.set("oauth_token", payload);
      c.set("user_id", payload.sub);
      await next();
    } catch (error) {
      return c.json(
        {
          error: "invalid_token",
          error_description:
            error instanceof Error ? error.message : "Token verification failed.",
        },
        401
      );
    }
  };
}
