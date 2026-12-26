# Actual application auth chain, isolated synthetic data

Exact candidate `c0fdc2153e291b599667bc6ff298a3a66ee21feb`. Executed actual member-access.js in VM, actual registration API handler, actual middleware, actual cityMemberAccess frontend predicate, with in-memory legacy SQLite registrationStore and isolated PostgREST gateway contract adapter. No production gateway/config/credentials, no real members, no network or payment. Actual pending-member GET makes read-only QRIS `get` only, stubbed, never provider. A valid synthetic token is generated and redeemed; secret/session values never logged. The actual production gateway stored procedure is NOT exercised. Preview Vercel project lacks actual Preview registration config; no real dedicated member E2E performed. This evidence complements earlier browser synthetic checks and cannot be represented as production DB verification.

```
PASS public magic-link shell, no private 3D
PASS anonymous protected entry rejects
PASS actual fragment client strips invalid token and never calls API
PASS actual redeem rejects foreign origin before gateway
PASS actual API rejects valid-format unknown token
PASS actual fragment client -> actual redeem handler -> fixture gateway -> Secure HttpOnly cookie -> canonical route
PASS actual registration GET returns synthetic approved identity without secret
PASS actual middleware validates issued cookie and rewrites to city
PASS actual cityMemberAccess frontend predicate consumes real API response
PASS actual authorized legacy fallback route
PASS direct city alias canonicalizes only authorized session
PASS duplicate cookie fails closed
PASS pending account does not acquire city access
PASS suspended account loses access in middleware and frontend
PASS gateway outage fails closed in middleware and frontend
PASS revoked magic link and derived session blocked
PASS no external requests, payment, scheduling, activation or production data
AUTH CHAIN PASS 17 checks. Actual client + API + middleware + city predicate, local SQLite gateway fixture only; not actual production PostgREST or real member.

```
