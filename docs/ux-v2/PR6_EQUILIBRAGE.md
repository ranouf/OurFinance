# PR 6 — Équilibrer les comptes

## Décision de parcours à valider avant intégration

Route proposée : `/balances`. Les entrées depuis le Dashboard, le groupe et les statistiques mènent au même parcours. L’écran Statistiques garde ses graphiques ; les soldes, le formulaire et l’historique des remboursements passent sur `/balances` sans perdre leurs services ni leurs permissions.

La maquette de structure desktop et les deux états mobiles sont joints à la description de la PR, hors dépôt. Les personnages, icônes schématiques et données sont fictifs. L’interface finale emploiera les composants partagés, les icônes Lucide et les trois traductions FR/EN/JA.

## Structure

| Zone | Desktop | Mobile |
| --- | --- | --- |
| Contexte | Groupe et devise depuis le sélecteur global | Même sélecteur global, aucune copie dans le formulaire |
| Résumé | Solde actuel, à recevoir, à rembourser | Solde puis créance et dette sur deux cartes |
| Situation | Panneau « Qui doit quoi ? » avec phrases explicites et montants restants | Liste prioritaire, avant tout formulaire |
| Remboursement | Panneau parallèle à la situation | Écran dédié ouvert par « Enregistrer un remboursement », retour à la liste |
| Historique | Panneau sous la situation, pagination existante | Panneau sous la liste |

Le formulaire indique toujours l’émetteur réel, le destinataire, le montant, la date, la devise du groupe, le solde concerné et l’aperçu avant confirmation. Il propose le montant restant lorsque les données le permettent, mais le Worker demeure la source de validation. « Enregistrer un remboursement » consigne un paiement déjà réalisé et n’initie aucun transfert bancaire. Après succès, confirmer qui a payé qui, le montant et le nouveau solde, puis recharger situation et historique.

## États et contrôles

- Aucun groupe : expliquer comment en choisir ou créer un.
- Groupe personnel, soldes nuls ou aucun transfert suggéré : état vide explicite, aucune dette artificielle.
- Remboursement partiel : le montant restant baisse exactement ; complet : la dette atteint zéro.
- Montant nul, invalide ou supérieur au montant conseillé : validation et explication avant envoi ; conserver la saisie et le focus si le service refuse.
- Membre révoqué ou hors groupe : accès refusé par les règles et le Worker, aucun nom ni solde privé rendu.
- Chargement, hors ligne, quotas ou erreur serveur : message contextualisé et reprise sans double création ; clé d’idempotence conservée tant que la tentative est incertaine.
- Historique : date, émetteur, destinataire, montant, pagination et état vide ; noms disponibles au lieu des fragments d’UID.
- Rechargement après succès : mêmes soldes sur Dashboard, Groupe, Statistiques et Équilibrage ; le total des dépenses ne change pas.

## Validation avant fusion

Comparer les captures Angular réelles à la maquette approuvée à 1280 × 800 et 390 × 844 ; vérifier aussi 320 et 768 px, clavier, focus, zoom natif, FR/EN/JA et libellés longs. Les tests unitaires couvrent l’oracle de `docs/RECETTE_SITE_V1.md` : dépense de 12,00 CAD, dette de 6,00, remboursement de 2,50 puis de 3,50, soldes +3,50/−3,50 puis zéro. Les tests Playwright locaux sur émulateurs vérifient navigation, formulaire et mise à jour après succès. La PR attend revue IA, corrections, captures/vidéos hors dépôt, CI verte au HEAD exact et validation visuelle explicite avant fusion.
