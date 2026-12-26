import { test } from 'node:test';
import { deepStrictEqual, strictEqual, throws } from 'node:assert';
import { readFileSync } from 'node:fs';
import { previewMappedCsv } from '../../src/app/features/import-export/import-v1';
import { nativeImportConflicts, prepareImportBatch, sameImportedRecord } from '../../src/app/features/import-export/prepare-batch';

const mapping = { sourceId: 'Source ID', groupId: 'Group ID', date: 'Date', description: 'Description', amountMinor: 'Amount Minor', currency: 'Currency' };
const impacts = { alex: 'Alex Exemple', camille: 'Camille Exemple', sam: 'Sam Exemple' };
const csv = readFileSync('tests/fixtures/splitwise-synthetique.csv', 'utf8');
const preview = previewMappedCsv(csv, mapping, new Set(), impacts);
const batchId = '01234567-89ab-4def-8abc-0123456789ab';
const memberMapping = { alex: 'member_a', camille: 'member_b', sam: 'member_c' };

test('maps a complete synthetic CSV preview to the Worker payload without inventing shares', () => {
  const result = prepareImportBatch(preview, 'groupe-test', 'target_group', 'CAD', memberMapping, batchId);
  strictEqual(result.groupId, 'target_group');
  strictEqual(result.body.records.length, 3);
  deepStrictEqual(result.body.records[0].netImpactsMinor, { member_a: 4000, member_b: -2000, member_c: -2000 });
  strictEqual(result.body.records.reduce((sum, row) => sum + row.netImpactsMinor.member_a, 0), 1500);
  strictEqual(JSON.stringify(result).includes('allocations'), false);
  strictEqual(JSON.stringify(result).includes('payments'), false);
});

test('refuses preview errors, duplicates, missing impacts and mixed source groups', () => {
  const prepare = (value: typeof preview) => prepareImportBatch(value, 'groupe-test', 'target_group', 'CAD', memberMapping, batchId);
  throws(() => prepare({ ...preview, errors: ['ligne invalide'] }));
  throws(() => prepare({ ...preview, duplicateIds: ['synthetic-001'] }));
  throws(() => prepare({ ...preview, records: [{ ...preview.records[0], netImpactsMinor: undefined }] }));
  throws(() => prepare({ ...preview, records: [{ ...preview.records[0], netImpactsMinor: { alex: 1, camille: 0, sam: 0 } }] }));
  throws(() => prepare({ ...preview, records: [{ ...preview.records[0], groupId: 'autre-groupe' }] }));
  throws(() => prepare({ ...preview, records: Array.from({ length: 11 }, () => preview.records[0]) }));
});

test('refuses missing, duplicate or malformed member mapping', () => {
  throws(() => prepareImportBatch(preview, 'groupe-test', 'target_group', 'CAD', { alex: 'member_a' }, batchId));
  throws(() => prepareImportBatch(preview, 'groupe-test', 'target_group', 'CAD', { ...memberMapping, sam: 'member_a' }, batchId));
  throws(() => prepareImportBatch(preview, 'groupe-test', 'target_group', 'CAD', { ...memberMapping, sam: 'bad/id' }, batchId));
  throws(() => prepareImportBatch(preview, 'groupe-test', 'target_group', 'CAD', memberMapping, 'not-a-uuid'));
  const inheritedName = { ...preview, records: [{ ...preview.records[0], netImpactsMinor: Object.fromEntries([['toString', 0], ['alex', 0]]) }] };
  throws(() => prepareImportBatch(inheritedName, 'groupe-test', 'target_group', 'CAD', memberMapping, batchId));
});

test('reports source currencies that do not match the target group without converting', () => {
  const mixed = { ...preview, records: [preview.records[0], { ...preview.records[1], currency: 'JPY' }] };
  throws(() => prepareImportBatch(mixed, 'groupe-test', 'target_group', 'CAD', memberMapping, batchId), /JPY.*groupe/);
  throws(() => prepareImportBatch(preview, 'groupe-test', 'target_group', 'JPY', memberMapping, batchId), /CAD.*groupe/);
});

test('un nom de groupe source lisible, avec espaces et accents, reste importable', () => {
  const named = { ...preview, records: preview.records.map(record => ({ ...record, groupId: 'Été 2026 à Gaspé' })) };
  strictEqual(prepareImportBatch(named, 'Été 2026 à Gaspé', 'target_group', 'CAD', memberMapping, batchId).body.records.length, preview.records.length);
});

test('une ligne déjà importée n’est reconnue que si son contenu et ses impacts sont identiques', () => {
  const [record] = preview.records;
  const [stored] = prepareImportBatch(preview, 'groupe-test', 'target_group', 'CAD', memberMapping, batchId).body.records;
  strictEqual(sameImportedRecord(record, memberMapping, { ...stored }), true);
  strictEqual(sameImportedRecord(record, memberMapping, undefined), false);
  strictEqual(sameImportedRecord({ ...record, amountMinor: record.amountMinor + 1 }, memberMapping, { ...stored }), false);
  strictEqual(sameImportedRecord({ ...record, date: '2020-01-01' }, memberMapping, { ...stored }), false);
  strictEqual(sameImportedRecord(record, { ...memberMapping, alex: 'someone_else' }, { ...stored }), false);
});

test('un participant ajouté avec une part nulle ne rend pas les anciennes lignes conflictuelles', () => {
  const [record] = preview.records;
  const [stored] = prepareImportBatch(preview, 'groupe-test', 'target_group', 'CAD', memberMapping, batchId).body.records;
  const widened = { ...record, netImpactsMinor: { ...record.netImpactsMinor, nouveau: 0 } };
  strictEqual(sameImportedRecord(widened, { ...memberMapping, nouveau: 'new_member' }, { ...stored }), true);
});

test('une répartition native modifiée depuis son import est signalée', () => {
  const batch = (share: string) => ({ groupId: 'g', body: { batchId, records: [{ sourceId: 'native_a', date: '2026-01-01', description: 'Repas', currency: 'CAD',
    sourceCostExact: '10.00', sourcePrecision: 2, sourceCategory: 'Général', sourceOccurrence: 0, netImpactsExact: { a: share, b: `-${share}`, c: '0.00' } }] } });
  const stored = new Map([['native_a', { status: 'active', netImpactsExact: { a: '5.0', b: '-5.00' } }]]);
  deepStrictEqual(nativeImportConflicts([batch('5.00')], stored), []);
  deepStrictEqual(nativeImportConflicts([batch('6.00')], stored), ['Repas']);
});
