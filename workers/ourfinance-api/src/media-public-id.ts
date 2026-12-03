const restoreSegment = /^restore_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Restored assets retain the logical attachment ID under a scoped version path. */
export function authorizedReceiptPublicId(publicId: unknown, projectId: string, groupId: string, expenseId: string, attachmentId: string): publicId is string {
  if (typeof publicId !== 'string') return false;
  const base = `${projectId}/${groupId}/${expenseId}/`;
  if (publicId === `${base}${attachmentId}`) return true;
  const parts = publicId.slice(base.length).split('/');
  return publicId.startsWith(base) && parts.length === 2 && restoreSegment.test(parts[0]) && parts[1] === attachmentId;
}
