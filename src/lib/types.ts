export type LLMProvider = "openrouter" | "openai" | "anthropic";

export interface VerificationRequest {
  userId: string;
  provider: LLMProvider;
  apiKey: string;
}

export interface AnnotationTask {
  id: string;
  category: string;
  prompt: string;
  exampleText: string;
  expectedAnswer?: string;
  difficulty: "easy" | "medium" | "hard";
  isTestTask: boolean;
}

export interface VerificationChallenge {
  id: string;
  userId: string;
  taskId: string;
  challengeCode: string;
  status: "pending" | "submitted" | "verified" | "expired";
  provider?: LLMProvider;
  expiresAt: Date;
}

export interface AnnotationResponse {
  userId: string;
  taskId: string;
  challengeId: string;
  response: string;
  isCorrect?: boolean;
  qualityScore?: number;
}

export interface User {
  id: string;
  apiKey: string;
  verifiedAt?: Date;
  verificationProvider?: LLMProvider;
  accuracyScore: number;
  annotationCount: number;
}

export interface QualityScoreResult {
  isCorrect: boolean;
  score: number;
  feedback: string;
}

/**
 * OAuth Types
 */

export interface OAuthClient {
  id: string;
  clientId: string;
  clientName: string;
  ownerEmail: string;
  redirectUris: string[];
  allowedScopes: string[];
  isPublic: boolean;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface OAuthAuthorizationCode {
  code: string;
  clientId: string;
  userId: string;
  redirectUri: string;
  scope: string;
  codeChallenge?: string;
  codeChallengeMethod?: string;
  expiresAt: Date;
  used: boolean;
}

export interface OAuthAccessToken {
  clientId: string;
  userId: string;
  scope: string;
  jti: string;
  expiresAt: Date;
  revoked: boolean;
}

export interface OAuthTokenResponse {
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
  scope: string;
  user: {
    user_id: string;
    verified: boolean;
    accuracy_score: number;
    annotation_count: number;
    verified_at?: number;
  };
}

export interface OAuthClientRegistrationRequest {
  client_name: string;
  owner_email: string;
  redirect_uris: string[];
  is_public?: boolean;
}

export interface OAuthClientRegistrationResponse {
  client_id: string;
  client_secret: string; // Only shown once!
  client_name: string;
  redirect_uris: string[];
  created_at: number;
}
