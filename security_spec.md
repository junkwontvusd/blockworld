# Block World — Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Owner-Isolated Profile (`/users/{userId}`)**:
   - A user profile document may only be read, created, updated, or deleted by the verified authenticated user whose `request.auth.uid == userId`.
   - `uid` must strictly equal `request.auth.uid` and `userId`, and is immutable after creation.
   - `createdAt` must equal `request.time` on creation and remain immutable on updates; `updatedAt` must equal `request.time` on every write.
   - No ghost fields are allowed outside `['uid', 'playerName', 'settings', 'createdAt', 'updatedAt']`, and no PII (`email`, `phone`, `address`) is stored in Firestore.
2. **Master Gate on Cloud Worlds (`/users/{userId}/worlds/{worldId}`)**:
   - A `CloudWorld` document cannot exist without a valid parent `/users/{userId}` document belonging to `request.auth.uid`.
   - `id` must match `worldId`, `ownerId` must match `request.auth.uid` and `userId`, and both are immutable after creation.
   - `blockDeltas` is strictly bounded (`<= 10000` elements) and `inventory` is bounded (`<= 36` slots).
   - List queries must evaluate `resource.data.ownerId == request.auth.uid` in addition to `isOwner(userId)`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Fail with `PERMISSION_DENIED`)
1. **Unauthenticated Profile Read**: Read `/users/userA` with `request.auth == null`.
2. **Unverified Email Write**: Create `/users/userA` with `email_verified: false`.
3. **Cross-User Profile Hijack**: User B tries to read or update `/users/userA`.
4. **Profile UID Spoofing**: User A creates `/users/userA` with `uid: "userB"`.
5. **Profile Ghost Field Injection**: User A creates `/users/userA` with extra field `isAdmin: true`.
6. **Client Timestamp Forgery (Profile)**: User A creates `/users/userA` with `createdAt` in the past instead of `request.time`.
7. **Immutable Field Mutation (Profile)**: User A updates `/users/userA` trying to change `createdAt` or `uid`.
8. **Orphaned Cloud World**: User A creates `/users/userA/worlds/w1` when `/users/userA` does not exist.
9. **World ID Poisoning**: User A creates `/users/userA/worlds/bad$id` (invalid characters) or 200-char ID.
10. **World Owner Spoofing**: User A creates `/users/userA/worlds/w1` with `ownerId: "userB"`.
11. **Oversized Array / Type Poisoning**: User A writes `/users/userA/worlds/w1` with `mode: "godmode"` or `blockDeltas` > 10,000 items or `name` > 32 chars.
12. **Blanket List Query / Cross-Tenant List**: User B attempts `list` on `/users/userA/worlds`.
