/** Stable document ID for a group member set, independent of selection order. */
export async function participantPreferenceId(memberIds: readonly string[]): Promise<string> {
  const canonical = JSON.stringify([...new Set(memberIds)].sort());
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}
