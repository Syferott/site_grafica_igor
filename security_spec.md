# Security Specification — Gráfica Vinigor Firestore Rules

## 1. Data Invariants
1. **Default-Deny Catch-All**: Any unmatched path under `/databases/{database}/documents` is explicitly denied (`allow read, write: if false`).
2. **Email Verification Mandate**: All authenticated reads and writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Path Variable Hardening**: Every document ID (`userId`, `quoteId`, `adminId`) must satisfy `isValidId(id)` (`1..128` chars matching `^[a-zA-Z0-9_\-]+$`).
4. **User Profile Ownership & Anti-Privilege-Escalation**:
   - Users can only read/create/update their own `/users/{userId}` document.
   - Non-admin users cannot set `role: 'admin'` on creation or modify `role` on update.
   - `/users` collection does not permit blanket `list` queries.
5. **Quote Ownership, Action-Based Updates & Terminal State Locking**:
   - A `QuoteRequest` can only be created with `userId == request.auth.uid`, `status == 'pendente'`, no `adminNotes`, and server timestamps (`request.time`).
   - Non-admin customers can only `get` or `list` quotes where `resource.data.userId == request.auth.uid`.
   - Customers cannot edit `status` directly to `'orcado'` or `'concluido'`, nor set `adminNotes`. They can only cancel (`'pendente'` -> `'cancelado'`) or edit specs while `'pendente'`.
   - Once a quote reaches a terminal state (`'concluido'` or `'cancelado'`), customers cannot update it.
   - Only verified admins can transition quotes across processing states (`'pendente'`, `'em_analise'`, `'orcado'`, `'concluido'`, `'cancelado'`) and set `adminNotes`.
6. **Temporal Integrity & Immortality**:
   - `createdAt` and `userId`/`uid` are immutable after creation.
   - `createdAt` on create and `updatedAt` on create/update must equal `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Quote Creation**: Unauthenticated user tries `POST /quotes/q1` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof Admin**: User with `email: "Syferott@gmail.com"` and `email_verified: false` tries to list `/quotes` or read `/users/other` -> `PERMISSION_DENIED`.
3. **Self-Assigned Admin Role on Signup**: User creates `/users/{uid}` with `role: "admin"` -> `PERMISSION_DENIED`.
4. **Role Escalation on Update**: User updates `/users/{uid}` changing `role` from `"customer"` to `"admin"` -> `PERMISSION_DENIED`.
5. **PII Blanket Read**: Authenticated User A calls `get /users/{userB}` -> `PERMISSION_DENIED`.
6. **Shadow / Ghost Field Injection**: User creates `/quotes/q1` including `"isApproved": true` -> `PERMISSION_DENIED`.
7. **Quote Owner Spoofing**: User A creates `/quotes/q1` with `userId: "userB"` -> `PERMISSION_DENIED`.
8. **State Shortcutting on Create**: User creates `/quotes/q1` with `status: "orcado"` -> `PERMISSION_DENIED`.
9. **Unauthorized Admin Notes Injection**: Customer updates `/quotes/q1` adding `adminNotes: "Grátis"` -> `PERMISSION_DENIED`.
10. **Terminal State Tampering**: Customer tries to update `/quotes/q1` after `status == "cancelado"` -> `PERMISSION_DENIED`.
11. **Oversized String / Resource Poisoning**: User submits `observations` with 2,000+ characters or `quoteId` with invalid chars/length -> `PERMISSION_DENIED`.
12. **Client Timestamp Forgery / Immortality Bypass**: User submits `createdAt` in the past or alters `createdAt` on update -> `PERMISSION_DENIED`.
