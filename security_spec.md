# Security Specification — Shared Team Workspace (`workspace/main`)

## 1. Access Model
- **Unauthenticated users (`request.auth == null`)**: Denied for ALL read and write operations across the entire database (default-deny catch-all).
- **Authenticated team users (`request.auth != null`)**: Full read & write access to the shared team workspace (`workspace/main`) and all its subcollections (`assets`, `cashTransactions`, `tagihan`, `settlements`, `mutasiBank`, `rekonsiliasi`, `kasusSelisih`, `jurnals`, `auditLogs`, `staffUsers`, `config`).
- **Legacy paths (`/users/{userId}` and `/assets/{assetId}`)**:
  - `create` and `update` are **permanently blocked** (`false`) so no new data is ever written per-user.
  - Only the original owning user (`request.auth.uid == userId` / `existing().ownerId == request.auth.uid`) may read and delete their own legacy documents during automatic one-time migration to `workspace/main`.

## 2. Structural & Validation Invariants
1. Only `workspaceId == 'main'` is allowed (prevents arbitrary workspace spam).
2. All single-document operations validate `isValidId(docId)` (`1..128` chars, `^[a-zA-Z0-9_\-]+$`).
3. Every `assets` write validates exact required/allowed keys, string sizes, `kondisi` enum, `tanggal` `YYYY-MM-DD`, immutable `ownerId` and `createdAt`, and server `request.time` for `updatedAt`.
4. Every `cashTransactions` write validates exact keys, positive/numeric amounts, `status` enum, and string bounds.
5. Every other subcollection (`tagihan`, `settlements`, `mutasiBank`, `rekonsiliasi`, `kasusSelisih`, `jurnals`, `auditLogs`, `staffUsers`, `config`) validates `isSignedIn()`, valid doc IDs, types, and reasonable bounds.

## 3. Dirty Dozen Payloads (Shared Team Model)
1. Unauthenticated read on `workspace/main/assets` → `PERMISSION_DENIED`.
2. Unauthenticated write on `workspace/main/cashTransactions/TRX-999` → `PERMISSION_DENIED`.
3. Signed-in write to `workspace/other/assets/a1` (non-`main` workspace) → `PERMISSION_DENIED`.
4. Signed-in write to legacy `users/{uid}` (`create`/`update`) → `PERMISSION_DENIED`.
5. Signed-in write to legacy `assets/{id}` (`create`/`update`) → `PERMISSION_DENIED`.
6. User A deleting User B's legacy `users/{userB}` → `PERMISSION_DENIED`.
7. Signed-in create asset with shadow field `isAdmin: true` → `PERMISSION_DENIED`.
8. Signed-in create asset with spoofed `ownerId` (`!= request.auth.uid`) → `PERMISSION_DENIED`.
9. Signed-in update asset attempting to change `ownerId` or `createdAt` → `PERMISSION_DENIED`.
10. Signed-in create asset with oversized `namaAset` (> 120 chars) or invalid `kondisi` → `PERMISSION_DENIED`.
11. Signed-in create asset with invalid document ID containing spaces/symbols → `PERMISSION_DENIED`.
12. Signed-in create `cashTransactions` with invalid `status` enum or non-numeric `nominal_pln` → `PERMISSION_DENIED`.
