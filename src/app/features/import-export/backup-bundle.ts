import { sha256Hex } from './backup-package';
import type { BackupPackageV1 } from './backup-package';
import { type BackupPackageV2, verifyBackupPackageV2 } from './backup-package-v2';
import { verifyBackupPackageV1 } from './backup-package';
import { encodeBackupZipV1, encodeBackupZipV2, encodeStoredZipFiles } from './backup-zip';
import { decodeBackupZipV1, decodeBackupZipV2, readStoredBackupZip } from './backup-zip-read';

interface BundleEntry { readonly groupId: string; readonly filename: string; readonly sha256: string; readonly byteLength: number }
interface BundleManifest {
  readonly format: 'OurFinanceBackupBundle';
  readonly version: 1;
  readonly receiptsIncluded: boolean;
  readonly groups: readonly BundleEntry[];
}
type PortfolioEntry = BundleEntry & { readonly access: 'owner-restorable' | 'member-consultation' };
interface PortfolioManifest {
  readonly format: 'OurFinanceBackupBundle';
  readonly version: 2;
  readonly receiptsIncluded: boolean;
  readonly groups: readonly PortfolioEntry[];
}
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
const groupIdPattern = /^[A-Za-z0-9_-]{1,128}$/;

/** A single downloadable archive containing individually restorable group ZIP V2 files. */
export async function encodeBackupBundle(packages: readonly BackupPackageV2[], receiptsIncluded: boolean): Promise<Uint8Array> {
  if (!packages.length || packages.length > 100) throw new Error('Nombre de groupes invalide');
  const ids = packages.map(item => item.manifest.groupId);
  if (new Set(ids).size !== ids.length || ids.some(id => !groupIdPattern.test(id))) throw new Error('Groupes de sauvegarde invalides');
  const groups: BundleEntry[] = [];
  const files: { name: string; bytes: Uint8Array }[] = [];
  for (const backup of packages) {
    await verifyBackupPackageV2(backup);
    if (!receiptsIncluded && backup.receipts.length) throw new Error('Reçus inattendus');
    const bytes = await encodeBackupZipV2(backup);
    const filename = `groups/${backup.manifest.groupId}.zip`;
    groups.push({ groupId: backup.manifest.groupId, filename, sha256: await sha256Hex(bytes), byteLength: bytes.byteLength });
    files.push({ name: filename, bytes });
  }
  const manifest: BundleManifest = { format: 'OurFinanceBackupBundle', version: 1, receiptsIncluded, groups };
  return encodeStoredZipFiles([{ name: 'manifest.json', bytes: encoder.encode(JSON.stringify(manifest)) }, ...files]);
}

export async function decodeBackupBundle(bytes: Uint8Array): Promise<{ manifest: BundleManifest; groups: ReadonlyMap<string, Uint8Array> }> {
  const files = readStoredBackupZip(bytes, true);
  const manifest = JSON.parse(decoder.decode(files.get('manifest.json'))) as BundleManifest;
  if (manifest.format !== 'OurFinanceBackupBundle' || manifest.version !== 1 || typeof manifest.receiptsIncluded !== 'boolean' ||
      !Array.isArray(manifest.groups) || !manifest.groups.length || manifest.groups.length > 100 || files.size !== manifest.groups.length + 1) {
    throw new Error('Manifeste multigroupe invalide');
  }
  const result = new Map<string, Uint8Array>();
  for (const item of manifest.groups) {
    if (!item || !groupIdPattern.test(item.groupId) || item.filename !== `groups/${item.groupId}.zip` || result.has(item.groupId)) throw new Error('Groupe multigroupe invalide');
    const inner = files.get(item.filename);
    if (!inner || inner.byteLength !== item.byteLength || await sha256Hex(inner) !== item.sha256) throw new Error('Intégrité multigroupe invalide');
    const backup = await decodeBackupZipV2(inner);
    if (backup.manifest.groupId !== item.groupId || (!manifest.receiptsIncluded && backup.receipts.length)) throw new Error('Contenu multigroupe invalide');
    result.set(item.groupId, inner);
  }
  return { manifest, groups: result };
}

/** One ZIP for every accessible group; joined groups never contain other members' private preferences. */
export async function encodePortfolioBundle(
  owned: readonly BackupPackageV2[], joined: readonly BackupPackageV1[], receiptsIncluded: boolean,
): Promise<Uint8Array> {
  if (!owned.length && !joined.length || owned.length + joined.length > 100) throw new Error('Nombre de groupes invalide');
  const ids = [...owned.map(item => item.manifest.groupId), ...joined.map(item => item.manifest.groupId)];
  if (ids.some(id => !groupIdPattern.test(id)) || new Set(ids).size !== ids.length) throw new Error('Groupes de sauvegarde invalides');
  const groups: PortfolioEntry[] = [];
  const files: { name: string; bytes: Uint8Array }[] = [];
  for (const [access, backups] of [
    ['owner-restorable', owned] as const, ['member-consultation', joined] as const,
  ]) {
    for (const backup of backups) {
      if (access === 'owner-restorable') await verifyBackupPackageV2(backup as BackupPackageV2);
      else await verifyBackupPackageV1(backup as BackupPackageV1);
      if (!receiptsIncluded && backup.receipts.length) throw new Error('Reçus inattendus');
      const bytes = access === 'owner-restorable'
        ? await encodeBackupZipV2(backup as BackupPackageV2) : await encodeBackupZipV1(backup as BackupPackageV1);
      const filename = `groups/${backup.manifest.groupId}.zip`;
      groups.push({ groupId: backup.manifest.groupId, filename, sha256: await sha256Hex(bytes), byteLength: bytes.byteLength, access });
      files.push({ name: filename, bytes });
    }
  }
  const manifest: PortfolioManifest = { format: 'OurFinanceBackupBundle', version: 2, receiptsIncluded, groups };
  return encodeStoredZipFiles([{ name: 'manifest.json', bytes: encoder.encode(JSON.stringify(manifest)) }, ...files]);
}

export async function decodePortfolioBundle(bytes: Uint8Array): Promise<{ manifest: PortfolioManifest; groups: ReadonlyMap<string, Uint8Array> }> {
  const files = readStoredBackupZip(bytes, true);
  const manifest = JSON.parse(decoder.decode(files.get('manifest.json'))) as PortfolioManifest;
  if (manifest.format !== 'OurFinanceBackupBundle' || manifest.version !== 2 || typeof manifest.receiptsIncluded !== 'boolean' ||
      !Array.isArray(manifest.groups) || !manifest.groups.length || manifest.groups.length > 100 || files.size !== manifest.groups.length + 1) {
    throw new Error('Manifeste multigroupe invalide');
  }
  const groups = new Map<string, Uint8Array>();
  for (const item of manifest.groups) {
    if (!item || !groupIdPattern.test(item.groupId) || item.filename !== `groups/${item.groupId}.zip` || groups.has(item.groupId) ||
        !['owner-restorable', 'member-consultation'].includes(item.access)) throw new Error('Groupe multigroupe invalide');
    const inner = files.get(item.filename);
    if (!inner || inner.byteLength !== item.byteLength || await sha256Hex(inner) !== item.sha256) throw new Error('Intégrité multigroupe invalide');
    const backup = item.access === 'owner-restorable' ? await decodeBackupZipV2(inner) : await decodeBackupZipV1(inner);
    if (backup.manifest.groupId !== item.groupId || !manifest.receiptsIncluded && backup.receipts.length) throw new Error('Contenu multigroupe invalide');
    groups.set(item.groupId, inner);
  }
  return { manifest, groups };
}

/** Legacy single-group ZIP V2 files remain accepted by the restoration flow. */
export async function archiveForGroup(bytes: Uint8Array, groupId: string): Promise<Uint8Array> {
  let backup: BackupPackageV2 | undefined;
  try { backup = await decodeBackupZipV2(bytes); } catch { /* The archive may be a multi-group bundle. */ }
  if (backup) {
    if (backup.manifest.groupId !== groupId) throw new Error('La sauvegarde appartient à un autre groupe');
    return bytes;
  }
  let group: Uint8Array | undefined;
  try { group = (await decodeBackupBundle(bytes)).groups.get(groupId); }
  catch { const bundle = await decodePortfolioBundle(bytes);
    if (bundle.manifest.groups.find(item => item.groupId === groupId)?.access === 'member-consultation') throw new Error('La restauration est réservée au propriétaire du groupe');
    group = bundle.groups.get(groupId);
  }
  if (!group) throw new Error('Groupe absent de la sauvegarde');
  return group;
}

export interface BackupGroupChoice { readonly groupId: string; readonly restorable: boolean }

/** Inspects the archive, including consultation-only groups, before any restore request. */
export async function backupGroupChoices(bytes: Uint8Array): Promise<readonly BackupGroupChoice[]> {
  try { return [{ groupId: (await decodeBackupZipV2(bytes)).manifest.groupId, restorable: true }]; }
  catch { /* A multi-group archive has a different manifest. */ }
  try { return (await decodeBackupBundle(bytes)).manifest.groups.map(group => ({ groupId: group.groupId, restorable: true })); }
  catch { /* The portfolio archive also contains consultation-only groups. */ }
  const portfolio = await decodePortfolioBundle(bytes);
  return portfolio.manifest.groups.map(group => ({ groupId: group.groupId, restorable: group.access === 'owner-restorable' }));
}

export async function restorableGroupIds(bytes: Uint8Array): Promise<readonly string[]> {
  return (await backupGroupChoices(bytes)).filter(group => group.restorable).map(group => group.groupId);
}
