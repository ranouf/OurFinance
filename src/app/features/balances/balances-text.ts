import { language } from '../../shared/utils/i18n';

const messages = {
  fr: { title: 'Équilibrer les comptes', intro: 'Qui doit quoi, et comment enregistrer un remboursement.', back: 'Soldes du groupe', record: 'Enregistrer un remboursement', unavailable: 'Le service de remboursements est indisponible ; les soldes restent consultables.', noGroup: 'Choisissez ou créez un groupe pour consulter ses soldes.', whoOwes: 'Qui doit quoi ?', settled: 'Aucun remboursement à suggérer pour ce groupe.', owesYou: 'vous doit', youOwe: 'Vous devez à', owes: 'doit à', remainingDebt: 'Dette restante dans ce groupe' },
  en: { title: 'Settle up', intro: 'See who owes what and record a repayment.', back: 'Group balances', record: 'Record a repayment', unavailable: 'Repayments are unavailable; balances remain visible.', noGroup: 'Choose or create a group to view balances.', whoOwes: 'Who owes whom?', settled: 'No repayment to suggest for this group.', owesYou: 'owes you', youOwe: 'You owe', owes: 'owes', remainingDebt: 'Remaining debt in this group' },
  ja: { title: '精算する', intro: '誰がいくら支払うか確認し、返済を記録します。', back: 'グループの残高', record: '返済を記録', unavailable: '返済サービスは利用できません。残高は表示できます。', noGroup: '残高を見るにはグループを選択または作成してください。', whoOwes: '誰が誰に支払う？', settled: 'このグループに提案する返済はありません。', owesYou: 'あなたに支払う', youOwe: 'あなたが支払う相手：', owes: 'が支払う相手：', remainingDebt: 'このグループの残りの負債' },
} as const;
export type BalancesTextKey = keyof typeof messages.fr;
export function balancesText(key: BalancesTextKey): string { return messages[language()][key]; }
