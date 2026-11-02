const DEV_ONLY_FALLBACK = "dev-only-nextauth-secret";

/**
 * Secret used by NextAuth to sign JWTs and by middleware getToken() — must stay in sync.
 * In production, NEXTAUTH_SECRET is required. During `next build`, route modules are
 * evaluated to collect page data before runtime secrets are injected, so the build
 * phase is exempt; the check still applies when the server starts and handles requests.
 */
export function resolveNextAuthSecret() {
  const fromEnv = process.env.NEXTAUTH_SECRET;
  const isBuildPhase = process.env.NEXT_PHASE === "phase-production-build";
  if (!fromEnv && process.env.NODE_ENV === "production" && !isBuildPhase) {
    throw new Error("NEXTAUTH_SECRET is required in production");
  }
  return fromEnv || DEV_ONLY_FALLBACK;
}
