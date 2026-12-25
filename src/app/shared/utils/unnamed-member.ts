/** Numérote les membres sans nom de la même façon sur chaque page, sans compter la personne connectée. */
export function unnamedMemberLabel(label: string, userId: string, members: readonly { userId: string }[], currentUserId?: string): string {
  const others = [...new Set(members.map(member => member.userId))].filter(id => id !== currentUserId).sort();
  const index = others.indexOf(userId);
  return index < 0 ? label : `${label} ${index + 1}`;
}
