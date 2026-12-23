// Security verification matrix for shared team workspace/main firestore.rules
// Mirrors security_spec.md Dirty Dozen cases.

export interface SharedRuleTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email: string } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED' | 'ALLOW';
}

export const SHARED_DIRTY_DOZEN: SharedRuleTestCase[] = [
  { id: 1, name: 'Unauthenticated list workspace/main/assets', operation: 'list', path: 'workspace/main/assets', auth: null, expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Unauthenticated create workspace/main/cashTransactions', operation: 'create', path: 'workspace/main/cashTransactions/TRX-999', auth: null, expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Write to non-main workspace', operation: 'create', path: 'workspace/other/assets/a1', auth: { uid: 'uA', email: 'a@test.com' }, expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Create legacy /users/{uid}', operation: 'create', path: 'users/uA', auth: { uid: 'uA', email: 'a@test.com' }, expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Create legacy /assets/{id}', operation: 'create', path: 'assets/a1', auth: { uid: 'uA', email: 'a@test.com' }, expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Delete another user legacy profile', operation: 'delete', path: 'users/uB', auth: { uid: 'uA', email: 'a@test.com' }, expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Shadow field on shared asset create', operation: 'create', path: 'workspace/main/assets/a1', auth: { uid: 'uA', email: 'a@test.com' }, payload: { isAdmin: true }, expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Spoof ownerId on shared asset create', operation: 'create', path: 'workspace/main/assets/a2', auth: { uid: 'uA', email: 'a@test.com' }, payload: { ownerId: 'uB' }, expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Hijack ownerId on shared asset update', operation: 'update', path: 'workspace/main/assets/a1', auth: { uid: 'uB', email: 'b@test.com' }, payload: { ownerId: 'uB' }, expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Invalid kondisi enum / oversized namaAset', operation: 'create', path: 'workspace/main/assets/a3', auth: { uid: 'uA', email: 'a@test.com' }, payload: { kondisi: 'Hancur' }, expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Invalid asset document ID poisoning', operation: 'create', path: 'workspace/main/assets/bad$id', auth: { uid: 'uA', email: 'a@test.com' }, expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Invalid cashTransaction status/amount', operation: 'create', path: 'workspace/main/cashTransactions/TRX-BAD', auth: { uid: 'uA', email: 'a@test.com' }, payload: { status: 'INVALID', nominal_pln: -1 }, expected: 'PERMISSION_DENIED' },
];
