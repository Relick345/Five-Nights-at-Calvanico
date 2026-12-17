/**
 * Phase 0 Payload-First Security TDD specification for Five Nights at Calvanico Firestore Rules.
 * Verifies all 12 "Dirty Dozen" adversarial payloads are rejected with PERMISSION_DENIED
 * when executed against the Firebase Emulator Suite (`@firebase/rules-unit-testing`).
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  actor: { uid: string; emailVerified: boolean } | null;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Shadow/Ghost field injection on UserProfile create',
    actor: { uid: 'userA', emailVerified: true },
    operation: 'create',
    path: '/users/userA',
    payload: {
      uid: 'userA',
      displayName: 'Alice',
      nickSlug: 'alice',
      skin: 'guard',
      hat: 'default',
      glasses: 'none',
      back: 'none',
      aura: 'none',
      color: 'default',
      liveryW1: 'default',
      liveryW2: 'default',
      liveryUtil: 'default',
      liveryItem: 'default',
      activePresetIdx: 0,
      clearedNights: [],
      isAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-user profile read/write spoofing',
    actor: { uid: 'userA', emailVerified: true },
    operation: 'get',
    path: '/users/userB',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified email write rejection',
    actor: { uid: 'userA', emailVerified: false },
    operation: 'create',
    path: '/publicProfiles/userA',
    payload: { uid: 'userA', displayName: 'Alice', nickSlug: 'alice', skin: 'guard' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Client-forged createdAt timestamp rejection',
    actor: { uid: 'userA', emailVerified: true },
    operation: 'create',
    path: '/publicProfiles/userA',
    payload: {
      uid: 'userA',
      displayName: 'Alice',
      nickSlug: 'alice',
      skin: 'guard',
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Oversized / XSS displayName poisoning',
    actor: { uid: 'userA', emailVerified: true },
    operation: 'update',
    path: '/publicProfiles/userA',
    payload: { displayName: '<script>alert(1)</script>'.repeat(10) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Blanket collection list on publicProfiles',
    actor: { uid: 'userA', emailVerified: true },
    operation: 'list',
    path: '/publicProfiles',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Nickname hijacking by non-owner',
    actor: { uid: 'userB', emailVerified: true },
    operation: 'delete',
    path: '/nicknames/alice',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Self-friendship creation',
    actor: { uid: 'userA', emailVerified: true },
    operation: 'create',
    path: '/friendships/userA__userA',
    payload: {
      pairId: 'userA__userA',
      users: ['userA', 'userA'],
      requesterUid: 'userA',
      receiverUid: 'userA',
      status: 'pending',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Status shortcutting (create directly as accepted)',
    actor: { uid: 'userA', emailVerified: true },
    operation: 'create',
    path: '/friendships/userA__userB',
    payload: {
      pairId: 'userA__userB',
      users: ['userA', 'userB'],
      requesterUid: 'userA',
      receiverUid: 'userB',
      status: 'accepted',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Requester attempting to self-accept pending friendship',
    actor: { uid: 'userA', emailVerified: true },
    operation: 'update',
    path: '/friendships/userA__userB',
    payload: { status: 'accepted' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Terminal state rollback on already-accepted friendship',
    actor: { uid: 'userB', emailVerified: true },
    operation: 'update',
    path: '/friendships/userA__userB',
    payload: { status: 'pending' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Unscoped friendship listing by third party',
    actor: { uid: 'userC', emailVerified: true },
    operation: 'list',
    path: '/friendships',
    expected: 'PERMISSION_DENIED',
  },
];
