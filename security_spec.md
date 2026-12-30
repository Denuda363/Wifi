# NetKelola Firestore Security Specification

## 1. Data Invariants
1. **Default-Deny Baseline**: Every unspecified document path (including `/test/connection`) denies all reads and writes.
2. **Verified Identity**: All client reads and writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **RBAC Without Custom Claims**: Admin access is granted only via `exists(/databases/$(database)/documents/admins/$(request.auth.uid))` or the bootstrapped verified email (`assyfachanel99@gmail.com` with `email_verified == true`). Client writes to `/admins/{adminId}` are denied.
4. **Strict Member Isolation (PII & Financial Records)**:
   - `customers`, `payments`, `customerRequests`, `networkRequests`, `networkLogs`, `memberReports`, and `chatThreads/{threadOwnerId}/messages` are strictly readable only by their owning member (`ownerId == request.auth.uid`) or an admin.
   - `notifications` are readable and updatable only by their exact `recipientId == request.auth.uid` (or admin for creation/deletion).
   - `expenses` and `settings/company` mutations are strictly admin-only.
   - `users/{userId}` forbids self-assigning or escalating `role` or `isActive`.
5. **Member Customer Restrictions**: Members cannot directly create, update, or delete `/customers/{customerId}` documents; only admins may mutate `/customers/{customerId}` directly. Members submit `/customerRequests/{requestId}` with `status == 'menunggu'` for admin review.
6. **Terminal State Locking**: Once a `customerRequests`, `networkRequests`, or `memberReports` document leaves its initial state (`menunggu` -> `disetujui`/`ditolak`, or `terkirim` -> `dikonfirmasi`), non-admin updates are strictly blocked.
7. **Temporal & Structural Integrity**: Every document enforces strict `hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update, `isValid[Entity]` on both create and update, `isValidId` on single-doc paths, string `.size()` bounds, regex guards on IDs/codes, immutable `ownerId`/`createdAt`, and server `request.time` timestamps.

## 2. The "Dirty Dozen" Adversarial Payloads
All 12 payloads below MUST evaluate to `PERMISSION_DENIED`:
1. **Identity Spoofing on Customer Request**: Member A sends `POST /customerRequests/req1` with `ownerId: "member-b-uid"` -> denied by `incoming().ownerId == request.auth.uid`.
2. **Self-Assigned Super User Role**: Member registers `/users/{uid}` with `role: "super_user"` -> denied by `incoming().role == 'member'`.
3. **Role Escalation Update**: Member updates `/users/{uid}` with `role: "super_user"` and `isActive: true` -> denied by `affectedKeys().hasOnly(['fullName', 'phone', 'updatedAt'])`.
4. **Shadow Field Injection**: Member creates `/customerRequests/req2` adding ghost field `isApproved: true` -> denied by `data.keys().hasOnly(...)`.
5. **Email Spoofing Attack**: Attacker token has `email: "assyfachanel99@gmail.com"` with `email_verified: false` -> denied by `isVerified()`.
6. **Cross-Account Notification Read**: Member A calls `get` or unfiltered `list` on `/notifications` containing Member B's `recipientId` -> denied by `resource.data.recipientId == request.auth.uid`.
7. **Direct Customer Delete by Member**: Member attempts `delete /customers/cust1` -> denied by `isAdmin()` gate.
8. **State Shortcutting on Customer Request**: Member creates `/customerRequests/req3` with `status: "disetujui"` -> denied by `incoming().status == 'menunggu'`.
9. **Terminal State Tampering**: Member tries to modify a `/networkRequests/nr1` whose existing `status` is `'ditolak'` -> denied by terminal state lock.
10. **ID Poisoning**: Client writes `/customerRequests/<1500-char-invalid-id>` -> denied by `isValidId(requestId)`.
11. **Value Poisoning on Update**: Member updates `/customerRequests/req4` `reason` to a 5,000-character string or boolean -> denied by `isValidCustomerRequest(incoming())`.
12. **Client Timestamp Spoofing**: Member creates `/networkRequests/nr2` with `createdAt` set to a forged past date instead of `request.time` -> denied by `incoming().createdAt == request.time`.
