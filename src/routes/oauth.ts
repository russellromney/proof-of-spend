import { Hono } from "hono";
import { sign } from "hono/jwt";
import { db } from "../db/index.ts";
import {
  users,
  oauthClients,
  oauthAuthorizationCodes,
  oauthAccessTokens,
} from "../db/schema.ts";
import { eq, and } from "drizzle-orm";
import {
  validateRedirectUri,
  validatePKCE,
  generateAuthorizationCode,
  generateTokenId,
  buildJWTClaims,
  isExpired,
  getExpiresAtTimestamp,
} from "../lib/oauth-utils.ts";
import { authenticateClient, authenticateToken } from "../middleware/oauth-auth.ts";

const router = new Hono();
const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key-change-in-production";

/**
 * GET /oauth/authorize
 * Authorization endpoint - User completes annotation tasks here
 *
 * Query params:
 * - response_type: "code" (required)
 * - client_id: "pos_client_xxx" (required)
 * - redirect_uri: "https://app.example.com/callback" (required)
 * - scope: "verify:basic" (optional)
 * - state: "random-nonce" (recommended for CSRF)
 * - code_challenge: "S256-hash" (required for public clients)
 * - code_challenge_method: "S256" (required if code_challenge present)
 */

router.get("/authorize", async (c) => {
  const { response_type, client_id, redirect_uri, scope, state, code_challenge, code_challenge_method } =
    c.req.query();

  // Validate required parameters
  if (response_type !== "code") {
    return c.json(
      {
        error: "invalid_request",
        error_description: 'response_type must be "code"',
      },
      400
    );
  }

  if (!client_id) {
    return c.json(
      {
        error: "invalid_request",
        error_description: "client_id is required",
      },
      400
    );
  }

  if (!redirect_uri) {
    return c.json(
      {
        error: "invalid_request",
        error_description: "redirect_uri is required",
      },
      400
    );
  }

  // Look up client
  const client = await db
    .select()
    .from(oauthClients)
    .where(eq(oauthClients.clientId, client_id))
    .limit(1);

  if (!client || client.length === 0 || !client[0].active) {
    return c.json(
      {
        error: "invalid_client",
        error_description: "Client not found or inactive",
      },
      400
    );
  }

  // Validate redirect URI
  const allowedUris = JSON.parse(client[0].redirectUris);
  if (!validateRedirectUri(redirect_uri, allowedUris)) {
    return c.json(
      {
        error: "invalid_request",
        error_description:
          "redirect_uri does not match registered URIs or is not HTTPS",
      },
      400
    );
  }

  // PKCE validation
  if (client[0].isPublic && !code_challenge) {
    const params = new URLSearchParams({
      error: "invalid_request",
      error_description: "code_challenge is required for public clients",
      state: state || "",
    });
    return c.redirect(`${redirect_uri}?${params}`);
  }

  // TODO: Show UI for user to complete annotation tasks
  // For now, return instructions
  return c.json({
    message: "User must complete annotation tasks here",
    client_id,
    redirect_uri,
    scope: scope || "verify:basic",
    state,
    code_challenge,
    code_challenge_method: code_challenge_method || "S256",
  });
});

/**
 * POST /oauth/authorize
 * After user completes annotation tasks, generate authorization code
 *
 * Body:
 * - user_id: "user_xyz" (must be verified user)
 * - client_id: "pos_client_xxx"
 * - redirect_uri: "https://app.example.com/callback"
 * - code_challenge: optional PKCE challenge
 * - code_challenge_method: optional PKCE method
 */

router.post("/authorize", async (c) => {
  const { user_id, client_id, redirect_uri, code_challenge, code_challenge_method, state } =
    await c.req.json();

  if (!user_id || !client_id || !redirect_uri) {
    return c.json(
      {
        error: "invalid_request",
        error_description: "user_id, client_id, and redirect_uri are required",
      },
      400
    );
  }

  // Verify user exists and is verified
  const user = await db
    .select()
    .from(users)
    .where(eq(users.id, user_id))
    .limit(1);

  if (!user || user.length === 0 || !user[0].verifiedAt) {
    return c.json(
      {
        error: "access_denied",
        error_description: "User must complete annotation verification first",
      },
      400
    );
  }

  // Verify client exists
  const client = await db
    .select()
    .from(oauthClients)
    .where(eq(oauthClients.clientId, client_id))
    .limit(1);

  if (!client || client.length === 0 || !client[0].active) {
    return c.json(
      {
        error: "invalid_client",
        error_description: "Client not found or inactive",
      },
      400
    );
  }

  // Validate redirect URI
  const allowedUris = JSON.parse(client[0].redirectUris);
  if (!validateRedirectUri(redirect_uri, allowedUris)) {
    return c.json(
      {
        error: "invalid_request",
        error_description: "redirect_uri mismatch",
      },
      400
    );
  }

  // Generate authorization code
  const code = generateAuthorizationCode();
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

  await db.insert(oauthAuthorizationCodes).values({
    id: generateTokenId(),
    code,
    clientId: client_id,
    userId: user_id,
    redirectUri: redirect_uri,
    scope: "verify:basic",
    codeChallenge: code_challenge,
    codeChallengeMethod: code_challenge_method || "S256",
    expiresAt,
  });

  // Redirect with code
  const params = new URLSearchParams({
    code,
    state: state || "",
  });

  return c.json({
    redirect_uri: `${redirect_uri}?${params}`,
    code,
    state: state || "",
  });
});

/**
 * POST /oauth/token
 * Exchange authorization code for access token
 *
 * Body:
 * - grant_type: "authorization_code" or "refresh_token"
 * - code: "code_xxx" (for authorization_code grant)
 * - redirect_uri: must match original
 * - client_id: "pos_client_xxx"
 * - client_secret: "pos_secret_xxx"
 * - code_verifier: PKCE verifier (required if PKCE used)
 * - refresh_token: (for refresh_token grant)
 */

router.post("/token", authenticateClient(), async (c) => {
  const client = c.get("oauth_client");
  const { grant_type, code, redirect_uri, code_verifier } = await c.req.json();

  if (grant_type === "authorization_code") {
    return handleAuthorizationCodeGrant(c, client, code, redirect_uri, code_verifier);
  } else if (grant_type === "refresh_token") {
    return c.json(
      {
        error: "unsupported_grant_type",
        error_description: "refresh_token grant not yet implemented",
      },
      400
    );
  }

  return c.json(
    {
      error: "unsupported_grant_type",
      error_description: "grant_type must be authorization_code or refresh_token",
    },
    400
  );
});

async function handleAuthorizationCodeGrant(
  c: any,
  client: any,
  code: string,
  redirect_uri: string,
  code_verifier?: string
) {
  if (!code) {
    return c.json(
      {
        error: "invalid_request",
        error_description: "code is required",
      },
      400
    );
  }

  if (!redirect_uri) {
    return c.json(
      {
        error: "invalid_request",
        error_description: "redirect_uri is required",
      },
      400
    );
  }

  // Look up authorization code
  const authCode = await db
    .select()
    .from(oauthAuthorizationCodes)
    .where(eq(oauthAuthorizationCodes.code, code))
    .limit(1);

  if (!authCode || authCode.length === 0) {
    return c.json(
      {
        error: "invalid_grant",
        error_description: "Authorization code not found",
      },
      400
    );
  }

  const codeRecord = authCode[0];

  // Check expiration
  if (isExpired(codeRecord.expiresAt.getTime())) {
    return c.json(
      {
        error: "invalid_grant",
        error_description: "Authorization code has expired",
      },
      400
    );
  }

  // Check single-use
  if (codeRecord.used) {
    return c.json(
      {
        error: "invalid_grant",
        error_description: "Authorization code has already been used",
      },
      400
    );
  }

  // Verify client matches
  if (codeRecord.clientId !== client.clientId) {
    return c.json(
      {
        error: "invalid_grant",
        error_description: "client_id mismatch",
      },
      400
    );
  }

  // Verify redirect_uri matches
  if (codeRecord.redirectUri !== redirect_uri) {
    return c.json(
      {
        error: "invalid_grant",
        error_description: "redirect_uri mismatch",
      },
      400
    );
  }

  // Validate PKCE if used
  if (codeRecord.codeChallenge && codeRecord.codeChallengeMethod) {
    if (!code_verifier) {
      return c.json(
        {
          error: "invalid_request",
          error_description: "code_verifier is required (PKCE)",
        },
        400
      );
    }

    const pkceValid = validatePKCE(
      code_verifier,
      codeRecord.codeChallenge,
      codeRecord.codeChallengeMethod as "S256" | "plain"
    );
    if (!pkceValid) {
      return c.json(
        {
          error: "invalid_grant",
          error_description: "code_verifier does not match code_challenge",
        },
        400
      );
    }
  }

  // Mark code as used (atomic operation)
  await db
    .update(oauthAuthorizationCodes)
    .set({ used: true })
    .where(eq(oauthAuthorizationCodes.code, code));

  // Get user for token claims
  const user = await db
    .select()
    .from(users)
    .where(eq(users.id, codeRecord.userId))
    .limit(1);

  if (!user || user.length === 0) {
    return c.json(
      {
        error: "server_error",
        error_description: "User not found",
      },
      500
    );
  }

  // Generate access token
  const tokenId = generateTokenId();
  const claims = buildJWTClaims(
    codeRecord.userId,
    client.clientId,
    codeRecord.scope,
    tokenId,
    !!user[0].verifiedAt,
    user[0].accuracyScore,
    user[0].annotationCount,
    user[0].verifiedAt?.getTime(),
    user[0].verificationProvider || undefined
  );

  const accessToken = await sign(claims, JWT_SECRET);

  // Store token record for revocation tracking
  const expiresAt = getExpiresAtTimestamp(3600); // 1 hour
  await db.insert(oauthAccessTokens).values({
    id: generateTokenId(),
    clientId: client.clientId,
    userId: codeRecord.userId,
    scope: codeRecord.scope,
    jti: tokenId,
    expiresAt: new Date(expiresAt),
    revoked: false,
  });

  return c.json({
    access_token: accessToken,
    token_type: "Bearer",
    expires_in: 3600,
    scope: codeRecord.scope,
    user: {
      user_id: codeRecord.userId,
      verified: !!user[0].verifiedAt,
      accuracy_score: user[0].accuracyScore,
      annotation_count: user[0].annotationCount,
      verified_at: user[0].verifiedAt?.getTime(),
    },
  });
}

/**
 * POST /oauth/token/verify
 * Verify token validity and get claims
 */

router.post("/token/verify", async (c) => {
  const { token } = await c.req.json();

  if (!token) {
    return c.json(
      {
        error: "invalid_request",
        error_description: "token is required",
      },
      400
    );
  }

  try {
    const claims = await authenticateToken(JWT_SECRET)(c, async () => {
      // Token is valid at this point
      return c.json({
        valid: true,
        claims: c.get("oauth_token"),
      });
    });

    return claims;
  } catch (error) {
    return c.json(
      {
        valid: false,
        error: "invalid_token",
        error_description: error instanceof Error ? error.message : "Token is invalid",
      },
      400
    );
  }
});

/**
 * POST /oauth/token/revoke
 * Revoke an access token
 */

router.post("/token/revoke", authenticateClient(), async (c) => {
  const { token } = await c.req.json();

  if (!token) {
    return c.json(
      {
        error: "invalid_request",
        error_description: "token is required",
      },
      400
    );
  }

  // Try to decode and get JTI
  try {
    const claims = (await authenticateToken(JWT_SECRET)(c, async () => {
      return c.get("oauth_token");
    })) as any;

    if (claims && claims.jti) {
      // Mark as revoked
      await db
        .update(oauthAccessTokens)
        .set({ revoked: true })
        .where(eq(oauthAccessTokens.jti, claims.jti));
    }
  } catch {
    // Token is already invalid, that's okay
  }

  return c.json({
    revoked: true,
  });
});

export default router;
