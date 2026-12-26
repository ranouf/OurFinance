import { QrInviteRequestError } from '../../core/firebase/qr-invitation-service';

const createErrorKeys = [
  'createFailed', 'createOffline', 'createUnverified', 'createSignedOut', 'createNotOwner', 'createTooMany', 'createQuota', 'createServerOutdated',
] as const;
export type InvitationCreateErrorKey = (typeof createErrorKeys)[number];

export function isInvitationCreateError(key: string | null): key is InvitationCreateErrorKey {
  return createErrorKeys.some(item => item === key);
}

/** Réessayer tout de suite n'aide que si la même demande peut réussir. */
export function canRetryInvitation(key: string | null): boolean {
  return isInvitationCreateError(key) && !['createSignedOut', 'createNotOwner', 'createServerOutdated'].includes(key);
}

/** Choisit le message qui dit ce qui bloque et quoi faire, quand l'app le sait. */
export function invitationCreateErrorKey(error: unknown): InvitationCreateErrorKey {
  if (error instanceof QrInviteRequestError) {
    // Le Worker a créé l'invitation sans le code court : il est plus ancien que l'app.
    if (error.code === 'invalid_invitation_code') return 'createServerOutdated';
    if (error.code === 'network_unavailable') return 'createOffline';
    if (error.code === 'email_unverified') return 'createUnverified';
    if (error.code === 'owner_required') return 'createNotOwner';
    if (error.code === 'provider_quota_exceeded') return 'createQuota';
    if (error.status === 429) return 'createTooMany';
    if (error.status === 401) return 'createSignedOut';
    return 'createFailed';
  }
  // Sans réseau, Firebase échoue aussi en renouvelant le jeton de connexion.
  if ((error as { code?: unknown } | null)?.code === 'auth/network-request-failed') return 'createOffline';
  return 'createFailed';
}
