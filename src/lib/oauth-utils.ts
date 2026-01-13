import { hash, compare } from "bcryptjs";
import { createHmac } from "crypto";

/**
 * PKCE (Proof Key for Code Exchange) validation
 * RFC 7636: https://tools.ietf.org/html/rfc7636
 */

export function generateCodeChallenge(verifier: string): string {
  // S256: code_challenge = BASE64URL(SHA256(code_verifier))
  const hash = createHmac("sha256", "").update(verifier).digest();
  return base64urlEncode(hash);
}

export function validatePKCE(
  verifier: string,
  challenge: string,
  method: "S256" | "plain"
): boolean {
  if (method === "S256") {
    const expectedChallenge = generateCodeChallenge(verifier);
    return expectedChallenge === challenge;
  } else if (method === "plain") {
    // Plain method: code_challenge == code_verifier
    return verifier === challenge;
  }
  return false;
}

/**
 * Base64URL encoding (RFC 4648)
 */
function base64urlEncode(buffer: Buffer): string {
  return buffer
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=/g, "");
}

export function base64urlDecode(str: string): Buffer {
  // Add padding back
  const padded = str + "===".slice(0, (4 - (str.length % 4)) % 4);
  return Buffer.from(
    padded.replace(/-/g, "+").replace(/_/g, "/"),
    "base64"
  );
}

/**
 * Client secret hashing (bcrypt)
 */

export async function hashClientSecret(secret: string): Promise<string> {
  return hash(secret, 12);
}

export async function verifyClientSecret(
  secret: string,
  hash: string
): Promise<boolean> {
  return compare(secret, hash);
}

/**
 * Redirect URI validation
 * - Must be exact match (no wildcards)
 * - Must be HTTPS (except localhost for development)
 */

export function validateRedirectUri(uri: string, allowedUris: string[]): boolean {
  // Must be exact match
  if (!allowedUris.includes(uri)) {
    return false;
  }

  // Must be HTTPS or localhost
  const url = new URL(uri);
  if (url.protocol !== "https:" && url.hostname !== "localhost" && url.hostname !== "127.0.0.1") {
    return false;
  }

  return true;
}

/**
 * Generate random authorization code
 */

export function generateAuthorizationCode(): string {
  // 128-bit random hex string
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return "code_" + Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * JWT Claims construction
 */

export interface JWTClaims {
  iss: string; // issuer
  sub: string; // subject (user_id)
  aud: string; // audience (client_id)
  exp: number; // expiration time
  iat: number; // issued at
  jti: string; // JWT ID (unique token identifier)
  client_id: string;
  scope: string;
  verified: boolean;
  accuracy_score: number;
  annotation_count: number;
  verified_at: number;
  verification_provider?: string;
}

export function buildJWTClaims(
  userId: string,
  clientId: string,
  scope: string,
  tokenId: string,
  userVerified: boolean,
  accuracyScore: number,
  annotationCount: number,
  verifiedAt?: number,
  verificationProvider?: string,
  expiresInSeconds: number = 3600
): JWTClaims {
  const now = Math.floor(Date.now() / 1000);
  return {
    iss: "https://proof-of-spend.com",
    sub: userId,
    aud: clientId,
    exp: now + expiresInSeconds,
    iat: now,
    jti: tokenId,
    client_id: clientId,
    scope,
    verified: userVerified,
    accuracy_score: accuracyScore,
    annotation_count: annotationCount,
    verified_at: verifiedAt || 0,
    verification_provider: verificationProvider,
  };
}

/**
 * Token ID generation (for JWT ID and refresh token tracking)
 */

export function generateTokenId(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return "token_" + Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Check if code/token is expired
 */

export function isExpired(expiresAt: number): boolean {
  return expiresAt < Date.now();
}

export function getExpiresAtTimestamp(expiresInSeconds: number): number {
  return Date.now() + expiresInSeconds * 1000;
}
