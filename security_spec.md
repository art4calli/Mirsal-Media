# Security Specification & Payload-First Verification

## 1. Data Invariants
- `/links/{linkId}`: Every document must match `linkId` (`data.id == linkId`) and have a valid `ownerId` matching `request.auth.uid` upon creation.
- `id`, `ownerId`, and `createdAt` are immutable once created.
- `list` queries on `/links` require `resource.data.ownerId == request.auth.uid` so no user can scrape another user's library.
- Single-document `get` on `/links/{linkId}` is permitted for public share pages (`/v/:id`) and contains zero PII.
- Public visitor analytics updates on `/links/{linkId}` may ONLY modify `viewsCount`, `clicksCount`, and `sourceStats` with atomic increments bounded strictly between `0` and `+1` per field.
- `/settings/site` is publicly readable (zero PII: brand name, logo, public channels, public pixel IDs, translations) and writable only by verified emails listed in `/settings/access`.
- `/settings/access` is strictly PII-isolated (`allowedEmails`, `operatorCodeHash`) and readable/writable only by verified users whose lowercase email is present in `allowedEmails` (or by the initial verified user during first-run bootstrap when `/settings/access` does not yet exist).

## 2. Adversarial "Dirty Dozen" Payloads (All Must Fail with PERMISSION_DENIED)
1. Unauthenticated `create` on `/links/test1234` -> Denied (`isVerifiedUser()` fails).
2. Unverified email `create` (`email_verified: false`) -> Denied.
3. Unlisted email `create` on `/links/test1234` when `/settings/access` exists -> Denied (`isAllowedEmail()` fails).
4. Identity spoofing `create` with `ownerId: "victim_uid"` -> Denied (`incoming().ownerId == request.auth.uid` fails).
5. Path ID poisoning `create` on `/links/a` or `/links/bad$id` -> Denied (`isValidId` fails).
6. Shadow field injection (`isAdmin: true`) -> Denied (`hasOnly(...)` fails).
7. Oversized `title` (> 140 chars) or `description` (> 500 chars) -> Denied.
8. Public visitor attempting to alter `title`, `targetUrl`, or `isHidden` alongside `viewsCount` -> Denied (`affectedKeys().hasOnly(['viewsCount', 'clicksCount', 'sourceStats'])` fails).
9. Public visitor attempting to inflate `viewsCount` by `+100` or decrement below existing -> Denied (`+0..+1` invariant fails).
10. Unauthenticated or unauthorized user attempting to read `/settings/access` (email/passcode leak) -> Denied (`isEmailInList` fails).
11. Authorized admin attempting to remove their own active email from `/settings/access` -> Denied.
12. Unscoped `list` query on `/links` or `/settings` -> Denied.
