# Security Specification & Payload-First Verification

## 1. Data Invariants
- Every document in `/links/{linkId}` must match `linkId` (`data.id == linkId`) and have a valid `ownerId` matching `request.auth.uid` upon creation.
- `id`, `ownerId`, and `createdAt` are immutable once created.
- `createdAt` and `updatedAt` must always equal `request.time`.
- `list` queries on `/links` require `resource.data.ownerId == request.auth.uid` so no user can scrape another user's library.
- Single-document `get` on `/links/{linkId}` is permitted for public share pages (`/v/:id`) and contains zero PII.

## 2. Adversarial "Dirty Dozen" Payloads (All Must Fail with PERMISSION_DENIED)
1. Unauthenticated `create` on `/links/test1234` -> Denied (`isVerifiedUser()` fails).
2. Unverified email `create` (`email_verified: false`) -> Denied.
3. Identity spoofing `create` with `ownerId: "victim_uid"` -> Denied (`incoming().ownerId == request.auth.uid` fails).
4. Path ID poisoning `create` on `/links/a` (too short) or `/links/bad$id` -> Denied (`isValidId` fails).
5. Mismatched `data.id` vs `{linkId}` -> Denied (`incoming().id == linkId` fails).
6. Shadow field injection (`isAdmin: true`) -> Denied (`hasOnly(...)` fails).
7. Oversized `title` (> 140 chars) or `description` (> 500 chars) -> Denied (Denial-of-wallet size guard).
8. Invalid `mediaType` (`"executable"`) or `sourceType` (`"ftp"`) -> Denied (enum check fails).
9. Fake client timestamp (`createdAt` != `request.time`) -> Denied.
10. Cross-user `update` attempt by non-owner -> Denied (`existing().ownerId == request.auth.uid` fails).
11. Mutating immutable `ownerId` or `createdAt` during `update` -> Denied (`affectedKeys().hasOnly(...)` and immutability check fail).
12. Unauthenticated or unscoped `list` query on `/links` -> Denied (`resource.data.ownerId == request.auth.uid` fails).
