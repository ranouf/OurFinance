import { UiControlDirective } from '../../shared/components/ui-field/ui-control.directive';
import { FieldComponent } from '../../shared/components/field/field.component';
import { DropdownComponent, type DropdownOption } from '../../shared/components/dropdown/dropdown.component';
import { groupDropdownOptions } from '../../shared/components/dropdown/dropdown-options';
import { UiCheckboxDirective } from '../../shared/components/checkbox/ui-checkbox.directive';
import { UiAlert } from '../../shared/components/ui-alert/ui-alert';
import { UiButton } from '../../shared/components/ui-button/ui-button';
import { Component, EventEmitter, Input, Output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { FirebaseApp } from 'firebase/app';
import type { User } from 'firebase/auth';
import { collection, getDocs, getFirestore, query, where } from 'firebase/firestore';
import { loadSharedMemberProfiles } from '../../core/firebase/member-profile-service';
import { ExpenseService } from '../../core/firebase/expense-service';
import type { Group, GroupMember } from '../../core/firebase/group-model';
import { formatMinorExact } from '../../shared/utils/currency';
import { locale, t } from '../../shared/utils/i18n';
import { parseMinor } from '../expenses/expense-draft';
import { parseCsv } from './csv';
import { FirebaseExportReader } from './export-collector';
import { type ImportPreviewV1, type ImportRecordV1, previewMappedCsv } from './import-v1';
import { ImportNotConfiguredError, ImportService } from './import-service';
import { type ImportTextKey, importErrorText, importText } from './import-text';
import { type PreparedImportBatch, nativeImportConflicts, pendingNativeImportBatches, prepareImportBatch, prepareNativeImportBatches, sameImportedRecord } from './prepare-batch';
import { type Reconciliation, reconcileImpacts } from './reconcile';
import { type NativeSplitwiseCsv, parseNativeSplitwiseCsv, reconcileNativeSplitwiseCsv } from './splitwise-native-csv';

type ColumnKey = 'sourceId' | 'groupId' | 'date' | 'description' | 'amountMinor' | 'currency';
interface ActiveBatch { readonly id: string; readonly recordCount: number; }

@Component({
  selector: 'app-import-panel',
  imports: [UiControlDirective, FieldComponent, DropdownComponent, UiCheckboxDirective, UiAlert, UiButton, FormsModule],
  templateUrl: './import-panel.html',
})
export class ImportPanel {
  @Output() readonly changed = new EventEmitter<void>();
  readonly groupDropdownOptions = groupDropdownOptions;
  memberOptions(): DropdownOption[] { return [{ value: '', label: this.text('chooseColumn') }, ...this.members().map(member => ({ value: member.userId, label: this.memberLabel(member.userId) }))]; }
  headerOptions(): DropdownOption[] { return [{ value: '', label: this.text('chooseColumn') }, ...this.headers().map(header => ({ value: header, label: header }))]; }
  sourceGroupOptions(): DropdownOption[] { return this.sourceGroups().map(source => ({ value: source, label: source })); }

  @Input({ required: true }) groups: Group[] = [];
  @Input({ required: true }) user?: User;
  @Input({ required: true }) firebaseApp?: FirebaseApp;
  @Input({ required: true }) workerUrl?: string;
  readonly t = t;
  readonly text = importText;
  readonly fields: readonly { key: ColumnKey; label: ImportTextKey }[] = [
    { key: 'sourceId', label: 'sourceId' }, { key: 'groupId', label: 'groupId' }, { key: 'date', label: 'date' },
    { key: 'description', label: 'description' }, { key: 'amountMinor', label: 'amountMinor' }, { key: 'currency', label: 'currency' },
  ];
  readonly headers = signal<string[]>([]);
  readonly nativeSource = signal<NativeSplitwiseCsv | null>(null);
  readonly nativeBatches = signal<PreparedImportBatch[]>([]);
  readonly nativeAlreadyImported = signal(0);
  readonly nativeAlreadyUndone = signal(0);
  readonly members = signal<GroupMember[]>([]);
  private readonly memberNames = signal<Readonly<Record<string, string>>>({});
  readonly preview = signal<ImportPreviewV1 | null>(null);
  readonly reconciliation = signal<Reconciliation | null>(null);
  readonly batches = signal<ActiveBatch[]>([]);
  readonly impactHeaders = signal<string[]>([]);
  readonly busy = signal(false);
  readonly message = signal<string>('');
  readonly undoConfirmId = signal('');
  mapping: Record<ColumnKey, string> = { sourceId: '', groupId: '', date: '', description: '', amountMinor: '', currency: '' };
  memberMapping: Record<string, string> = {};
  expected: Record<string, string> = {};
  groupId = '';
  sourceGroupId = '';
  excludeForeign = false;
  private csv = '';
  private existingSourceIds = new Set<string>();
  private undoneSourceIds = new Set<string>();
  private storedRecords = new Map<string, Record<string, unknown>>();
  private nativePreviewRequest = 0;

  ownedGroups(): Group[] { return this.groups.filter(group => group.status === 'active' && group.ownerId === this.user?.uid); }
  selectedGroup(): Group | undefined { return this.groups.find(group => group.id === this.groupId); }
  memberLabel(userId: string): string { return userId === this.user?.uid ? t('me') : this.memberNames()[userId] ?? `${t('otherMember')} ${userId.slice(0, 8)}`; }
  impactCandidates(): string[] { return this.headers().filter(header => !Object.values(this.mapping).includes(header)); }
  sourceGroups(): string[] { return [...new Set(this.preview()?.records.map(record => record.groupId) ?? [])].sort(); }
  compatibleRecords(): ImportRecordV1[] { return this.preview()?.records.filter(record => record.groupId === this.sourceGroupId && record.currency === this.selectedGroup()?.currency) ?? []; }
  /** Les lignes déjà actives comptent dans le rapprochement sans être envoyées une seconde fois. */
  pendingRecords(): ImportRecordV1[] { return this.compatibleRecords().filter(record => !this.existingSourceIds.has(record.sourceId)); }
  /** Même identifiant, contenu différent : l'ignorer afficherait un rapprochement que le groupe n'a pas. */
  conflictingIds(): string[] {
    if (!this.membersMapped()) return [];
    return this.compatibleRecords().filter(record => this.existingSourceIds.has(record.sourceId) &&
      !sameImportedRecord(record, this.memberMapping, this.storedRecords.get(record.sourceId))).map(record => record.sourceId);
  }
  private membersMapped(): boolean {
    const ids = this.impactHeaders().map(header => this.memberMapping[header]);
    return ids.length >= 2 && ids.every(id => this.members().some(member => member.userId === id)) && new Set(ids).size === ids.length;
  }
  foreignCount(): number { return this.preview()?.records.filter(record => record.groupId === this.sourceGroupId && record.currency !== this.selectedGroup()?.currency).length ?? 0; }
  otherGroupCount(): number { return this.preview()?.records.filter(record => record.groupId !== this.sourceGroupId).length ?? 0; }
  amount(value: number): string { return formatMinorExact(BigInt(value), this.selectedGroup()?.currency ?? 'CAD', locale()); }
  minor(value: string): string { return formatMinorExact(BigInt(value), this.selectedGroup()?.currency ?? 'CAD', locale()); }
  displayMessage(): string { return this.message() === 'invalidFile' ? importErrorText('file') : this.text(this.message() as ImportTextKey); }
  rowError(error: string): string {
    const row = /^Ligne (\d+) :/.exec(error);
    return row ? `${this.text('row')} ${row[1]} : ${importErrorText(error.includes('impacts') ? 'impacts' : 'row')}` : importErrorText('file');
  }
  clearPreview(): void { this.nativePreviewRequest++; this.preview.set(null); this.reconciliation.set(null); this.nativeBatches.set([]); this.nativeAlreadyImported.set(0); this.nativeAlreadyUndone.set(0); this.impactHeaders.set(this.impactHeaders().filter(header => this.impactCandidates().includes(header))); }

  /** Rechoisir le même fichier après l'avoir corrigé doit le relire. */
  allowSameFile(event: Event): void { (event.target as HTMLInputElement).value = ''; }

  async loadFile(event: Event): Promise<void> {
    this.clearPreview(); this.headers.set([]); this.nativeSource.set(null); this.csv = ''; this.message.set(''); this.sourceGroupId = '';
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv')) { this.message.set('invalidFile'); return; }
    if (file.size > 10_000_000) { this.message.set('fileTooLarge'); return; }
    try {
      this.csv = await file.text();
      const rows = parseCsv(this.csv.replace(/^\uFEFF/, ''));
      if (rows.some(row => row[0]?.trim() === 'Date' && row[1]?.trim() === 'Description' && row[3]?.trim() === 'Coût')) {
        this.nativeSource.set(parseNativeSplitwiseCsv(this.csv));
        return;
      }
      const headers = rows[0];
      if (!headers?.length || new Set(headers).size !== headers.length) throw new Error(this.text('mappingMissing'));
      this.headers.set(headers);
      const defaults: Record<ColumnKey, string> = { sourceId: 'Source ID', groupId: 'Group ID', date: 'Date', description: 'Description', amountMinor: 'Amount Minor', currency: 'Currency' };
      for (const key of Object.keys(defaults) as ColumnKey[]) this.mapping[key] = headers.find(header => header.toLowerCase() === defaults[key].toLowerCase()) ?? '';
    } catch { this.message.set('invalidFile'); }
  }

  async loadGroup(): Promise<void> {
    this.clearPreview(); this.members.set([]); this.memberNames.set({}); this.batches.set([]); this.existingSourceIds.clear(); this.undoneSourceIds.clear(); this.storedRecords.clear(); this.message.set('');
    const groupId = this.groupId;
    if (!this.selectedGroup() || !this.firebaseApp || !this.user || !this.workerUrl) return;
    this.busy.set(true);
    try {
      const [members, profiles] = await Promise.all([
        new ExpenseService(this.firebaseApp, this.workerUrl).members(groupId),
        loadSharedMemberProfiles(this.workerUrl, groupId, this.user).catch(() => []),
        this.loadImportedRecords(groupId),
      ]);
      if (this.groupId !== groupId) return;
      this.memberNames.set(Object.fromEntries(profiles.filter(item => item.displayName).map(item => [item.userId, item.displayName!])));
      this.members.set(members.filter(member => member.status === 'active'));
      await this.refreshBatches();
    } catch { this.message.set('unavailable'); }
    finally { this.busy.set(false); }
  }

  private async loadImportedRecords(groupId: string): Promise<void> {
    const imported = await new FirebaseExportReader(this.firebaseApp!).list(`groups/${groupId}/importedRecords`);
    if (this.groupId !== groupId) return;
    this.storedRecords = new Map(imported.map(record => [String(record.data['sourceId']), record.data]));
    this.existingSourceIds = new Set(imported.map(record => String(record.data['sourceId'])));
    this.undoneSourceIds = new Set(imported.filter(record => record.data['status'] === 'undone').map(record => String(record.data['sourceId'])));
  }

  toggleImpact(header: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.impactHeaders.update(values => checked ? [...values, header] : values.filter(value => value !== header));
    this.clearPreview();
  }

  preparePreview(): void {
    this.clearPreview(); this.message.set('');
    if (!this.csv) { this.message.set('fileMissing'); return; }
    if (Object.values(this.mapping).some(value => !value) || new Set(Object.values(this.mapping)).size !== this.fields.length || this.impactHeaders().length < 2) { this.message.set('mappingMissing'); return; }
    try {
      const rows = parseCsv(this.csv);
      const groupColumn = rows[0].indexOf(this.mapping.groupId);
      const groups = new Set(rows.slice(1).map(row => row[groupColumn]).filter(Boolean));
      const existing = new Set([...groups].flatMap(group => [...this.undoneSourceIds].map(id => JSON.stringify([group, id]))));
      const impacts = Object.fromEntries(this.impactHeaders().map(header => [header, header]));
      const result = previewMappedCsv(this.csv, this.mapping, existing, impacts);
      this.preview.set(result);
      this.sourceGroupId = this.sourceGroups()[0] ?? '';
      this.excludeForeign = false;
      this.recompute();
    } catch { this.message.set('invalidFile'); }
  }

  recompute(): void {
    this.reconciliation.set(null);
    if (this.message() === 'missingExpected') this.message.set('');
    if (!this.preview() || !this.sourceGroupId || this.impactHeaders().some(header => !this.expected[header]?.trim())) return;
    try {
      const expected = this.impactHeaders().map(header => ({ groupId: this.sourceGroupId, currency: this.selectedGroup()!.currency, userId: header, balanceMinor: String(parseMinor(this.expected[header], this.selectedGroup()!.currency, true)) }));
      this.reconciliation.set(reconcileImpacts(this.compatibleRecords(), expected));
    } catch { this.message.set('missingExpected'); }
  }

  canImport(): boolean {
    if (this.nativeSource()) return !this.busy() && !!this.user?.emailVerified && this.selectedGroup()?.ownerId === this.user?.uid && this.nativeBatches().length > 0;
    return !this.busy() && !!this.user?.emailVerified && this.selectedGroup()?.ownerId === this.user?.uid &&
      !!this.preview() && !this.preview()!.errors.length && !this.preview()!.duplicateIds.length &&
      this.pendingRecords().length > 0 && (!this.foreignCount() || this.excludeForeign) && !!this.reconciliation()?.matched &&
      this.membersMapped() && !this.conflictingIds().length;
  }

  async save(): Promise<void> {
    if (!this.canImport() || !this.user || !this.workerUrl) return;
    let created = false;
    if (this.nativeSource()) {
      this.busy.set(true); this.message.set('');
      try {
        const service = new ImportService(this.workerUrl);
        for (const batch of this.nativeBatches()) {
          await service.create(this.user, batch);
          created = true;
        }
        await this.refreshAfterImport();
      } catch (error) { if (created) this.changed.emit(); await this.loadGroup(); if (this.message() !== 'unavailable') this.message.set(error instanceof ImportNotConfiguredError ? 'importNotConfigured' : 'importFailed'); }
      finally { this.busy.set(false); }
      return;
    }
    const records = this.pendingRecords();
    const group = this.selectedGroup()!;
    const mapping = Object.fromEntries(this.impactHeaders().map(header => [header, this.memberMapping[header]]));
    this.busy.set(true); this.message.set('');
    try {
      const service = new ImportService(this.workerUrl);
      for (let index = 0; index < records.length; index += 10) {
        const preview: ImportPreviewV1 = { version: 1, records: records.slice(index, index + 10), duplicateIds: [], errors: [] };
        const batch = prepareImportBatch(preview, this.sourceGroupId, group.id, group.currency, mapping, crypto.randomUUID());
        await service.create(this.user, batch);
        created = true;
      }
      await this.refreshAfterImport();
    } catch (error) { if (created) this.changed.emit(); this.message.set(error instanceof ImportNotConfiguredError ? 'importNotConfigured' : 'importFailed'); await Promise.all([this.loadImportedRecords(group.id), this.refreshBatches()]).catch(() => {}); }
    finally { this.busy.set(false); }
  }

  async prepareNativePreview(): Promise<void> {
    this.clearPreview(); this.message.set('');
    const request = this.nativePreviewRequest;
    const source = this.nativeSource();
    const group = this.selectedGroup();
    if (!source || !group) return;
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(this.sourceGroupId.trim())) { this.message.set('nativeSourceGroupInvalid'); return; }
    if (!reconcileNativeSplitwiseCsv(source).matched) { this.message.set('mismatch'); return; }
    if (source.currency !== group.currency) { this.message.set('nativeCurrency'); return; }
    const ids = source.participants.map(person => this.memberMapping[person]);
    if (ids.some(id => !this.members().some(member => member.userId === id)) || new Set(ids).size !== ids.length) { this.message.set('memberMapping'); return; }
    this.busy.set(true);
    try {
      const mapping = Object.fromEntries(source.participants.map(person => [person, this.memberMapping[person]]));
      const batches = await prepareNativeImportBatches(source, this.sourceGroupId.trim(), group.id, group.currency, mapping);
      if (request !== this.nativePreviewRequest) return;
      if (nativeImportConflicts(batches, this.storedRecords).length) { this.message.set('nativeConflict'); return; }
      const { pending, alreadyImported, alreadyUndone } = pendingNativeImportBatches(batches, this.existingSourceIds, this.undoneSourceIds);
      this.nativeAlreadyImported.set(alreadyImported);
      this.nativeAlreadyUndone.set(alreadyUndone);
      if (!pending.length) { this.message.set(alreadyUndone ? 'nativeReserved' : 'nativeAllImported'); return; }
      this.nativeBatches.set(pending);
    } catch { this.message.set('invalidFile'); }
    finally { this.busy.set(false); }
  }

  async undo(batchId: string): Promise<void> {
    if (!this.user || !this.workerUrl || !this.groupId || this.busy()) return;
    this.busy.set(true); this.message.set('');
    try { await new ImportService(this.workerUrl).undo(this.user, this.groupId, batchId); this.changed.emit(); this.undoConfirmId.set(''); await this.loadGroup(); if (this.message() !== 'unavailable') this.message.set('undone'); }
    catch { this.message.set('undoFailed'); }
    finally { this.busy.set(false); }
  }

  private async refreshAfterImport(): Promise<void> {
    this.clearPreview();
    this.changed.emit();
    try { await Promise.all([this.loadImportedRecords(this.groupId), this.refreshBatches()]); this.message.set('importedOk'); }
    catch { this.message.set('importedRefreshFailed'); }
  }

  private async refreshBatches(): Promise<void> {
    if (!this.firebaseApp || !this.user || !this.groupId) return;
    const groupId = this.groupId;
    const source = collection(getFirestore(this.firebaseApp), 'users', this.user.uid, 'importBatches');
    const snapshot = await getDocs(query(source, where('groupId', '==', groupId)));
    if (this.groupId !== groupId) return;
    this.batches.set(snapshot.docs.filter(doc => doc.data()['status'] === 'active').map(doc => ({ id: doc.id, recordCount: Array.isArray(doc.data()['recordIds']) ? doc.data()['recordIds'].length : 0 })));
  }
}
