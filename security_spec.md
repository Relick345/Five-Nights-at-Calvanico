# Security Specification — Five Nights at Calvanico Firestore Rules

## 1. Data Invariants
1. **Default-Deny Catch-All**: Every unmatched document path denies all reads and writes (`allow read, write: if false`).
2. **Owner Isolation (`/users/{userId}`)**: Only the authenticated user whose `request.auth.uid == userId` (or verified admin) can read or write `/users/{userId}`. Listing `/users` is restricted to verified admin only. All optional profile fields (`carConfig`, `lobbyMusic`, `userSettings`, `endlessRecordsJson`, `arsenalPresetsJson`, `groupClearedJson`, `quality`, wardrobe slots) are strictly type- and size-bounded to prevent storage abuse or schema shadow writes.
3. **Zero-PII Public Card (`/publicProfiles/{userId}`)**: Contains only `{ uid, displayName, nickSlug, skin, lastOnline, isOnline, createdAt, updatedAt }` (never email or secrets). Direct `get` is permitted for signed-in users with valid IDs; `list` is restricted to verified admin.
4. **Unique Nickname Reservation (`/nicknames/{nickSlug}`)**: Direct `get` is permitted for signed-in users for O(1) friend lookup and uniqueness checks; `list` is restricted to verified admin. Only the owner (`uid == request.auth.uid`) or verified admin can create, update, or delete a nickname claim, and the claim must reference an existing `/publicProfiles/{uid}` (or atomic transaction/batch creation). Existing claims cannot be overwritten by another user.
5. **Immutable-UID Friendships (`/friendships/{pairId}`)**:
   - `pairId` MUST equal `users[0] + '__' + users[1]` where `users` has exact size 2 and `users[0] < users[1]`.
   - `requesterUid != receiverUid` and both must equal the two entries in `users`.
   - On `create`: `requesterUid == request.auth.uid`, `status == 'pending'`, and `exists(/publicProfiles/$(receiverUid))`.
   - On `update`: ONLY the `receiverUid` can transition `status` from `'pending'` to `'accepted'` (terminal state — once `'accepted'`, no further updates are permitted).
   - On `delete`: Either participant (`request.auth.uid in existing().users`) or verified admin may hard-delete to cancel/decline/unfriend so zero dead records accumulate.
   - On `list`: Strictly scoped to `request.auth.uid in resource.data.users` (or verified admin).
6. **Scoped Room Invites (`/invites/{inviteId}`)**:
   - Readable/deletable only by `fromUid`, `toUid`, or verified admin; immutable after creation (`allow update: if false`).
   - On `create`: `fromUid == request.auth.uid`, `toUid != request.auth.uid`, valid `roomId`, optional `isAdminInvite == true` strictly gated by `isAdmin()`.
7. **Strict Timestamps & Schema Closure**: All `createdAt` and `updatedAt` fields must equal `request.time`; `createdAt` and `uid`/`pairId`/`users`/`requesterUid`/`receiverUid` are immutable after creation; shadow/ghost fields are blocked by `keys().hasOnly(...)` and `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Ghost Field Shadow Create (`/users/{uid}`)**: Valid `UserProfile` + `{ isAdmin: true }`.
2. **Identity Spoofing (`/users/{otherUid}`)**: User A attempts to read or overwrite `/users/userB`.
3. **Oversized Settings / Value Poisoning (`/users/{uid}`)**: `lobbyMusic.volume = 999`, unknown key in `userSettings`, or `endlessRecordsJson` > 1024 chars.
4. **Timestamp Forgery (`/users/{uid}`)**: Client supplies a backdated `createdAt` or `updatedAt` instead of `request.time`.
5. **Oversized String / Resource Poisoning (`/publicProfiles/{uid}`)**: `displayName` of 200 characters or invalid regex characters (`<script>`).
6. **Blanket User Enumeration (`list /users` & `list /publicProfiles`)**: Non-admin signed-in user attempts to list all documents in `/users` or `/publicProfiles`.
7. **Nickname Hijacking (`/nicknames/riccardo`)**: User B attempts to overwrite or delete User A's nickname document.
8. **Self-Friendship Injection (`/friendships/uA__uA`)**: User A tries to create a friendship with themselves (`requesterUid == receiverUid`).
9. **Instant Accepted Friendship Bypass (`/friendships/uA__uB`)**: User A creates a friendship with `status: "accepted"` directly without User B accepting.
10. **Requester Self-Acceptance (`/friendships/uA__uB`)**: User A (`requesterUid`) attempts to update `status` from `"pending"` to `"accepted"`.
11. **Terminal State Rollback (`/friendships/uA__uB`)**: After `status == "accepted"`, either user attempts to update `status` back to `"pending"` or inject a shadow field.
12. **Unscoped Friendship/Invite Scraping (`list /friendships` & `list /invites`)**: User C queries `/friendships` or `/invites` without filtering for their own UID.
