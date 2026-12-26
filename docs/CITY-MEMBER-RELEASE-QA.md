# AUTOJUALAN City member integration: independent release QA
Status: HOLD until assembled exact candidate passes. No production actions, member reads or writes, real credentials, account activation, schedules, or posts in QA. Browser synthetic fixtures only; local test requests are intercepted. Baseline 6f6cf9c, approved visual branch independent. Workspace destructively reset during integration, matrix recovered 2026-12-26.

## P0 access/authentication
- Missing, duplicate, malformed, expired, or revoked 64-hex session cookie; pending, unpaid, cancelled, suspended, missing/unknown program; deny before page/data/WebGL load.
- Authoritative gateway unavailable/malformed/timeout: fail closed, no stale cached paid access. Private no-store/no-referrer.
- Approved and unsuspended hajj/umrah session: canonical /member-area rewrites exact member-city entry. Direct /member-city or .html cannot bypass auth; approved aliases canonicalize. Existing /autojualan obsolete direct URL remains 410. /member-area?mode=praktis preserves old accessible authenticated fallback.
- /member-area?access=1 remains exact public access redemption shell only; invalid magic fragment rejected without network; valid 64hex fragment removed from browser history before existing redemption POST. No token in URL or logs; approved real registration only. No testing real magic links.
- Candidate frontend validates GET /api/registration with approved status, access_suspended=false, hajj|umrah, HJ-12 hex ticket ID, valid avatar; deny before engine. Test pending/suspended/malformed/direct local route fixtures without production data.
- Sibling session fixtures Alice/Bob: own registration/affiliate/commission/jaringan only; no browser storage cross-member entitlement, no credential in frame URLs.

## P0 business/activation/bonus
- Actual distinct existing same-origin affiliate, jaringan, commission and bank content routes/embedded panels; current authorization and no-store, no mixed data, direct route denies unauthorized; current paid session checked before opening.
- Existing WA and Threads account connection/reconnect UI and authoritative status; no invented connected status. Incorrect/missing account/platform or cancelled campaign must not unlock bonuses. Confirm target/account/consent via existing real wrapper; opening/closing/window focus cannot trigger auto-activation/mutation. Test mutation paths only with intercepted fixtures and explicit consent; do not connect actual account or post/schedule.
- IG explicitly coming soon, no connect/activation/entitlement action.
- Bonus real gate based on current backend auto-status + connected matching platform/account, valid approved noncancelled package. Existing lobbyAccess/memberMissionState derived from API. No preview all-open, query-parameter bypass, demo-complete, localStorage/click-to-grant. Real manasik uses existing authenticated district entry and ticket-scoped progress. No cross-ticket progress. If AI courses/ebook material not wired, truthful unavailable/no fake completion/entitlement; unchanged real links only when confirmed.
- Unavailable, stale, failed and reconnected states: recheck authoritative gate and preserve clear recovery/practical fallback, no member writes from QA.

## P1 visual, interaction and performance
- Approved game appearance preserved: real 3D WebGL, one floating AUTOJUALAN logo MENU upper-right, no header/persistent bottom bar, menu eight (Profil, Affiliate, Jaringan, Komisi, Kamera, Grafis, Volume, Bank Konten), compact modal and joystick. Actual doors and roofs; office with 3 staff; 02 Manasik, 03–10 cinema AI halls + exact 16:9 half-size thumbnails, 11 library. Local clock tower phase/time based on browser. No preview-simulation copy.
- Signed-in synthetic desktop 1366, mobile 390 and 320; no horizontal overflow, no unreachable or obscured action, keyboard/touch movement continuous through actual gate/open door, locked door collider, smooth camera lowering in intact building. Staff reach and exit. Direct keyboard accessible building list via settings/practical route. UI menu close/focus/return, camera/graphics settings and avatar; local visual preference cannot grant account access. Mobile performance/no fatal JS or WebGL failures; useful practical fallback.
- Local synthetic browser intercept /api/registration, /api/threads, business and bonus fixture requests; record any unexpected network or mutations. Screenshot desktop/390/320, test approved/denied, route/menus, no fake data. Capture exact build hash.
- Full package build and test suites pass (typecheck, core, release-policy, registration, Vite/PWA/release-check), new release-policy expectations for canonical rewrite/direct alias/fallback; unchanged unrelated routes/assets. Verify staging candidate anonymous access and route headers only. No production release if P0 or browser smoke unavailable.

## Evidence before workspace reset
- Baseline release-policy local suite: 55 pass, 1 fail solely old expected canonical rewrite /autojualan.html vs new /member-city.html; needs update and complete run.
- Business team reports independent strict session profile + network fixtures 7/7, actual registration/threads API mock RPC, foreign Origin rejected pre-RPC, middleware embedded four routes and bank unauth 303; not whole-candidate browser approval.
- Approved visual exact JS 8a34250455886cb9e4092a1caca1c110960ebe85, previous desktop/mobile eight-menu checks passed. This is only visual demo, NOT authenticated production.
- Integration branch/harness erased during cloud reset; HOLD pending assembled exact candidate tests. Parent owns deployment, no production or main branch changes by QA.
