# Security Spec — Pre-Trade FPI & Market Compliance Engine (Auth & Profiles)

## 1. Data Invariants
- Every document in `/users/{userId}` MUST have `uid == userId == request.auth.uid`.
- Only email-verified Google-authenticated users (`request.auth != null && request.auth.token.email_verified == true`) can create, read, or update their own `/users/{userId}` document.
- No user may read, list, create, update, or delete another user's `/users/{otherUserId}` document (PII isolation: `email` is private).
- Document listing (`allow list`) on `/users` is denied entirely to prevent enumeration.
- `uid` and `createdAt` are immutable after creation.
- Timestamps (`createdAt`, `lastLoginAt`) MUST equal `request.time` (server timestamp).
- No shadow/unexpected fields (such as `role`, `isAdmin`, or `verified`) are allowed via `hasAll` + `hasOnly` on create and `affectedKeys().hasOnly(...)` on update.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Unauthenticated read**: `GET /users/alice` with `auth = null` → `PERMISSION_DENIED`.
2. **Cross-user PII read**: `GET /users/bob` as `alice` → `PERMISSION_DENIED`.
3. **Collection enumeration**: `LIST /users` as `alice` → `PERMISSION_DENIED`.
4. **UID mismatch on create**: `CREATE /users/alice` with `{ uid: "bob", ... }` → `PERMISSION_DENIED`.
5. **Unverified email write**: `CREATE /users/alice` with `email_verified: false` → `PERMISSION_DENIED`.
6. **Privilege escalation / shadow field**: `CREATE /users/alice` adding `isAdmin: true` or `role: "admin"` → `PERMISSION_DENIED`.
7. **Forged client timestamp**: `CREATE /users/alice` with client string `createdAt: "2020-01-01"` → `PERMISSION_DENIED`.
8. **Immutable UID tamper**: `UPDATE /users/alice` changing `uid` → `PERMISSION_DENIED`.
9. **Immutable createdAt tamper**: `UPDATE /users/alice` changing `createdAt` → `PERMISSION_DENIED`.
10. **Invalid path ID poisoning**: `CREATE /users/bad!id$long...` → `PERMISSION_DENIED`.
11. **Oversized displayName**: `CREATE /users/alice` with 500-char `displayName` → `PERMISSION_DENIED`.
12. **Client-side delete attempt**: `DELETE /users/alice` as `alice` → `PERMISSION_DENIED` (no delete policy enabled).

## 3. Red Team Conflict Report
- **Identity Spoofing**: Blocked by `isOwner(userId) && data.uid == request.auth.uid && request.auth.token.email_verified == true`.
- **State Shortcutting / Shadow Updates**: Blocked by `hasAll` + `hasOnly` in `isValidUserProfile()` and `affectedKeys().hasOnly(['displayName', 'photoURL', 'lastLoginAt'])` on update.
- **Resource Poisoning**: Blocked by `isValidId(userId)` and `.size()` caps on every string field (`displayName <= 120`, `email <= 254`, `photoURL <= 1000`).
- **PII Blanket Read**: Blocked — `allow get` requires `isOwner(userId)` and `allow list: if false`.
