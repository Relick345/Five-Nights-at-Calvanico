# Security Specification — Five Nights at Calvanico Firestore Rules

## 1. Data Invariants
1. **Default-Deny Catch-All**: Every unmatched document path denies all reads and writes (`allow read, write: if false`).
2. **Verified Owner Isolation (`/users/{userId}`)**: Only the authenticated, verified user whose `request.auth.uid == userId` can read or write their own `/users/{userId}` document. Listing `/users` is strictly denied.
3. **Zero-PII Public Card (`/publicProfiles/{userId}`)**: Contains only `{ uid, displayName, nickSlug, skin, createdAt, updatedAt }` (never email or secrets). Direct `get` is permitted for signed-in users with valid IDs; `list` is strictly denied to prevent user scraping.
4. **Unique Nickname Reservation (`/nicknames/{nickSlug}`)**: Direct `get` is permitted for signed-in users for O(1) friend lookup; `list` is denied. Only the owner (`uid == request.auth.uid`) can create, update, or delete their own nickname claim, and the claim must reference an existing `/publicProfiles/{uid}` (or atomic batch creation).
5. **Immutable-UID Friendships (`/friendships/{pairId}`)**:
   - `pairId` MUST equal `users[0] + '__' + users[1]` where `users` has exact size 2 and `users[0] < users[1]`.
   - `requesterUid != receiverUid` and both must equal the two entries in `users`.
   - On `create`: `requesterUid == request.auth.uid`, `status == 'pending'`, and `exists(/publicProfiles/$(receiverUid))`.
   - On `update`: ONLY the `receiverUid` can transition `status` from `'pending'` to `'accepted'` (terminal state — once `'accepted'`, no further updates are permitted).
   - On `delete`: Either participant (`request.auth.uid in existing().users`) may hard-delete to cancel/decline/unfriend so zero dead records accumulate.
   - On `list`: Strictly scoped to `request.auth.uid in resource.data.users`.
6. **Strict Timestamps & Schema Closure**: All `createdAt` and `updatedAt` fields must equal `request.time`; `createdAt` and `uid`/`pairId`/`users`/`requesterUid`/`receiverUid` are immutable after creation; shadow/ghost fields are blocked by `keys().hasOnly(...)` and `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Ghost Field Shadow Create (`/users/{uid}`)**: Valid `UserProfile` + `{ isAdmin: true }`.
2. **Identity Spoofing (`/users/{otherUid}`)**: User A attempts to read or overwrite `/users/userB`.
3. **Unverified Email Write (`/users/{uid}`)**: Request with `auth.token.email_verified = false` attempts to create a profile.
4. **Timestamp Forgery (`/users/{uid}`)**: Client supplies a backdated `createdAt` or `updatedAt` instead of `request.time`.
5. **Oversized String / Resource Poisoning (`/publicProfiles/{uid}`)**: `displayName` of 200 characters or invalid regex characters (`<script>`).
6. **Blanket User Enumeration (`list /users` & `list /publicProfiles`)**: Signed-in user attempts to list all documents in `/users` or `/publicProfiles`.
7. **Nickname Hijacking (`/nicknames/riccardo`)**: User B attempts to overwrite or delete User A's nickname document.
8. **Self-Friendship Injection (`/friendships/uA__uA`)**: User A tries to create a friendship with themselves (`requesterUid == receiverUid`).
9. **Instant Accepted Friendship Bypass (`/friendships/uA__uB`)**: User A creates a friendship with `status: "accepted"` directly without User B accepting.
10. **Requester Self-Acceptance (`/friendships/uA__uB`)**: User A (`requesterUid`) attempts to update `status` from `"pending"` to `"accepted"`.
11. **Terminal State Rollback (`/friendships/uA__uB`)**: After `status == "accepted"`, either user attempts to update `status` back to `"pending"` or inject a shadow field.
12. **Unscoped Friendship Scraping (`list /friendships`)**: User C queries `/friendships` without filtering for their own UID in `users`.
