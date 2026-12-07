import type { FirebaseApp } from 'firebase/app';
import type { SharedMemberProfile } from './member-profile-service';

/** Search uses the group member documents already readable by active members. */
export async function loadSearchableMemberProfiles(app: FirebaseApp, groupId: string): Promise<SharedMemberProfile[]> {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(groupId)) return [];
  const { collection, getDocs, getFirestore } = await import('firebase/firestore');
  const snapshot = await getDocs(collection(getFirestore(app), 'groups', groupId, 'members'));
  return snapshot.docs.filter(doc => doc.data()['status'] === 'active').map(doc => ({
    userId: doc.id,
    displayName: typeof doc.data()['displayName'] === 'string' ? doc.data()['displayName'] as string : undefined,
  }));
}
