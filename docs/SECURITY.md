# Security & compliance (technical)

This document describes **technical controls** implemented in this codebase. It is **not** legal advice and does **not** by itself satisfy HIPAA, GDPR, SOC 2, or other frameworks. Achieving compliance requires contracts (e.g. BAA), organizational policies, workforce training, vendor review, and legal counsel.

## Technical safeguards in the app

| Area | Implementation |
|------|------------------|
| Transport | HSTS (production), TLS expected on Vercel |
| HTTP headers | `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy` (middleware + `next.config.mjs`) |
| Session cookies | NextAuth JWT session: `httpOnly`, `SameSite=Lax`, `Secure` + `__Secure-` prefix in production |
| Session lifetime | JWT session `maxAge` 30 days, `updateAge` 1 day (see `authOptions`) |
| Request tracing | `X-Request-Id` on responses; forwarded to route handlers via middleware |
| API abuse | In-memory rate limits per IP on chat, translate, diagnose, document analysis, chats (not multi-instance — use Redis/Upstash for scale) |
| Payload limits | Bounded JSON bodies; chat messages sanitized (count, text-only parts, max chars) |
| Origin restriction | Optional `ALLOWED_API_ORIGINS` for browser calls to selected AI routes in production |
| User mismatch | If a session exists and body sends `userId`, it must match session or chat returns 403 |
| Error leakage | Generic 500 messages in production for several routes |
| Sensitive APIs | `Cache-Control: private, no-store` on PHI-adjacent JSON routes via `complianceApiHeaders` |
| Health endpoint | Production returns minimal JSON unless `Authorization: Bearer <HEALTH_CHECK_SECRET>` |
| Audit trail | Structured `compliance_audit` JSON logs (no message bodies / symptoms) — see `lib/auditLog.js` |

## Audit logging

- **Enable:** Default **on** in production / Vercel unless `COMPLIANCE_AUDIT_LOG=0`.
- **Disable locally:** `COMPLIANCE_AUDIT_LOG=0`.
- **Events:** Sign-in, sign-out, AI chat request (metadata only), saved chat handoff (ids only).
- **Never logged:** Chat text, symptoms, lab content, or document payloads.

Ship logs to your SIEM or retention system from the hosting provider (e.g. Vercel log drains).

## What you must do outside this repo

1. **Secrets:** Store in the host secret manager; rotate on exposure; never commit `.env`.
2. **Database / file storage:** Encryption at rest and access control per your cloud provider; signed URLs if applicable.
3. **BAAs / DPAs:** Execute with vendors that process PHI/PII (hosting, DB, email, AI providers) if regulated data applies.
4. **Access control:** Review every `app/api/**/route.js` for correct session / `canAccessPatient` / doctor checks.
5. **Backups & retention:** Define retention and deletion aligned with policy.
6. **Incident response:** Process for breach notification per jurisdiction.

## Rate limiting at scale

`lib/rateLimit.js` is per-instance memory. For multiple instances or stricter SLAs, add **Upstash Redis** (or similar) and replace the implementation.

## Related env vars

See [.env.example](../.env.example) for `ALLOWED_API_ORIGINS`, `ENFORCE_API_ORIGIN` (optional local prod-like origin checks), `HEALTH_CHECK_SECRET`, `COMPLIANCE_AUDIT_LOG`, `API_MAX_JSON_BYTES`, `ADMIN_API_KEY`, and provider keys. Set the same names and values in your host secret manager (e.g. Vercel Environment Variables) for production; never commit real values.
