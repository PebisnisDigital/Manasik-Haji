# Node owner gate fix independent QA

Exact candidate `7532dd6498e958b6a4ecfbfb008bb4913143cf38`: all four changed blobs and member-city HTML hash-verified. Actual middleware + Node access endpoint, registration/Threads handler read-only fences and synthetic gateway tested 15 grouped checks; 3 candidate targeted release-policy tests. Actual Chromium browser loaded exact member-city HTML, transpiled cityMember.ts and cityMemberAccess.ts, with synthetic local API/engine sentinel (not full new WebGL render) to verify gated request order and hidden/inert app on denial. No production credentials or external requests, no actual owner session or write. Existing normal routes unchanged.

```
PASS canonical/practical old area remains
PASS retired old direct URL and magic shell unchanged
PASS Edge rejects absent, malformed, duplicate cookie without gateway or marker
PASS Edge serves only inert shell for syntactically valid cookie, no gateway/marker even nonowner
PASS invalid flags, legacy and preview keep established path
PASS direct city cannot bypass; normal canonical clears readonly marker
PASS Node rejects missing, malformed, duplicate cookies without gateway or marker
PASS valid-format nonowner and nonexistent session cannot authorize or receive marker
PASS Node owner approved issues restrictive secure marker, only boolean response
PASS Node exact host and method gate
PASS pending/suspended/revoked owner fails recheck, marker not refreshed
PASS gateway/config outage fails closed without marker issuance
PASS readonly marker continues blocking mutations before provider
PASS real HTML inert and client gate ordering verified: Node check then registration then engine
PASS no real external network or mutations
NODE OWNER GATE PASS 15 grouped checks
✔ official member area preserves authentication; old route is retired, Magic Link serves only access shell (8.436926ms)
✔ owner city pilot shell grants no access until exact Node owner check (7.400726ms)
✔ pilot marker blocks all write operations without changing ordinary API behavior (0.354123ms)
ℹ tests 3
ℹ suites 0
ℹ pass 3
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 135.327289
PASS denied owner
PASS outage owner
PASS bad-registration owner -> registration
PASS approved owner -> registration -> engine
ACTUAL CLIENT AUTH ORDER PASS 4/4 with engine sentinel, no real accounts or external calls

```
