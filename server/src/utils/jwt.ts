import jwt from "jsonwebtoken";

const DEV_FALLBACK_SECRET = "transitops-dev-only-secret-change-in-production";

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (secret && secret.trim().length > 0) {
    return secret;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("JWT_SECRET environment variable must be set in production");
  }
  return DEV_FALLBACK_SECRET;
}

const JWT_EXPIRES_IN = "7d";

export function signToken(payload: { userId: string; role: string }): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: JWT_EXPIRES_IN });
}

export function verifyToken(token: string): { userId: string; role: string } {
  return jwt.verify(token, getJwtSecret()) as { userId: string; role: string };
}
