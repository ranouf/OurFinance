import { language } from '../../shared/utils/i18n';

const messages = {
  fr: { hint: 'Appuyer trois fois pour mettre l’application à jour', checking: 'Recherche de la dernière version…', updating: 'Mise à jour en cours, l’application va redémarrer.', current: 'La dernière version est déjà installée.', offline: 'Pas de connexion : mise à jour impossible pour le moment.', failed: 'Mise à jour impossible pour le moment.', confirmTitle: 'Mettre à jour maintenant ?', confirmText: 'L’application va redémarrer. Une saisie non enregistrée serait perdue.', keep: 'Plus tard', confirm: 'Mettre à jour', close: 'Fermer la fenêtre' },
  en: { hint: 'Tap three times to update the app', checking: 'Looking for the latest version…', updating: 'Updating, the app is about to restart.', current: 'The latest version is already installed.', offline: 'No connection: the app can’t update right now.', failed: 'The app can’t update right now.', confirmTitle: 'Update now?', confirmText: 'The app will restart. Any unsaved entry would be lost.', keep: 'Later', confirm: 'Update', close: 'Close window' },
  ja: { hint: '3回タップするとアプリを更新します', checking: '最新バージョンを確認しています…', updating: '更新中です。アプリが再起動します。', current: '最新バージョンがインストール済みです。', offline: '接続がないため、現在は更新できません。', failed: '現在は更新できません。', confirmTitle: '今すぐ更新しますか？', confirmText: 'アプリが再起動します。未保存の入力は失われます。', keep: '後で', confirm: '更新', close: 'ウィンドウを閉じる' },
} as const;

export type AppUpdateTextKey = keyof typeof messages.fr;
export function appUpdateText(key: AppUpdateTextKey): string { return messages[language()][key]; }
