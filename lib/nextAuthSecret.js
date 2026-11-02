const DEV_ONLY_FALLBACK = "dev-only-nextauth-secret";

/**
 * Secret used by NextAuth to sign JWTs and by middleware getToken() — must stay in sync.
 * In production, NEXTAUTH_SECRET is required.
 */
export function resolveNextAuthSecret() {
  const fromEnv = process.env.NEXTAUTH_SECRET;
  if (!fromEnv && process.env.NODE_ENV === "production") {
    throw new Error("NEXTAUTH_SECRET is required in production");
  }
  return fromEnv || DEV_ONLY_FALLBACK;
}
