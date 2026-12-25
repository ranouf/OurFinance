import { strictEqual } from 'node:assert';
import { test } from 'node:test';
import { unnamedMemberLabel } from '../../src/app/shared/utils/unnamed-member';

const label = (userId: string, ids: string[]) => unnamedMemberLabel('Autre membre', userId, ids.map(id => ({ userId: id })), 'moi');

test('un membre sans nom garde le même numéro quel que soit l’ordre de la page', () => {
  strictEqual(label('alex', ['moi', 'alex']), 'Autre membre 1');
  strictEqual(label('alex', ['alex', 'moi']), 'Autre membre 1');
  strictEqual(label('bea', ['bea', 'moi', 'alex', 'bea']), 'Autre membre 2');
});

test('un ancien membre absent de la liste reste sans numéro', () => {
  strictEqual(label('parti', ['moi', 'alex']), 'Autre membre');
});
