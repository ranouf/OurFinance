import { sha256Hex } from './backup-package';
import { verifyBackupPackageV2, type BackupPackageV2 } from './backup-package-v2';
import { encodeBackupZipV2, encodeStoredZipFiles } from './backup-zip';
import { decodeBackupZipV2, readStoredBackupZip } from './backup-zip-read';

interface BundleEntry { readonly groupId: string; readonly filename: string; readonly sha256: string; readonly byteLength: number }
interface BundleManifest {
  readonly format: 'OurFinanceBackupBundle';
  readonly version: 1;
  readonly receiptsIncluded: boolean;
  readonly groups: readonly BundleEntry[];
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

/** Legacy single-group ZIP V2 files remain accepted by the restoration flow. */
export async function archiveForGroup(bytes: Uint8Array, groupId: string): Promise<Uint8Array> {
  let backup: BackupPackageV2 | undefined;
  try { backup = await decodeBackupZipV2(bytes); } catch { /* The archive may be a multi-group bundle. */ }
  if (backup) {
    if (backup.manifest.groupId !== groupId) throw new Error('La sauvegarde appartient à un autre groupe');
    return bytes;
  }
  const bundle = await decodeBackupBundle(bytes);
  const group = bundle.groups.get(groupId);
  if (!group) throw new Error('Groupe absent de la sauvegarde');
  return group;
}
