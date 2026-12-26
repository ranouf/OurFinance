# PR 7 — Compte et données : architecture de page

## Routes proposées pour la validation UX

Le menu Compte devient un ensemble de sections stables, plutôt qu’une longue page de panneaux. `/account` ouvre Profil par défaut. Les sous-routes proposées sont `/account/profile`, `/account/preferences`, `/account/security`, `/account/activity` et `/account/data`. Les quatre parcours de données restent dans `/account/data` avec une navigation locale Importer, Exporter, Sauvegarder et Restaurer . Les anciens liens à ancres (`#activity`, `#import-expenses`, `#export-history`) doivent rediriger vers la section équivalente pour préserver les parcours existants.

Sur desktop, le menu secondaire occupe une colonne fixe et le contenu sélectionné apparaît dans un panneau. Sur mobile (moins de 768 px, décision du 25 décembre 2026), le menu de l’avatar liste Profil, Préférences, Sécurité et Données ; chacune ouvre son écran dédié. Il n’y a plus de page de liste ni de lien de retour, et `/account` ouvre Profil. Sur desktop, le menu de l’avatar garde Profil et Préférences. Aucun écran ne doit charger ni exposer les données d’un autre groupe pendant un changement de sélection.

## Inventaire à préserver

| Section cible | Fonction existante | Points de validation |
| --- | --- | --- |
| Profil | `ProfilePanel` : nom affiché, courriel, vérification | Enregistrer, recharger, nom long, courriel non vérifié |
| Préférences | `ProfilePanel` : langue FR/EN/JA, fuseau IANA dont UTC | Changement immédiat, persistance, dates cohérentes |
| Sécurité | `ProfilePanel` : association Google admissible ; la déconnexion se fait depuis le menu de l’avatar | État de méthode, refus/erreur, aucun bouton de déconnexion dans la page |
| Activité | `ActivityHistory` : groupe, auteur, date, type, pagination | Isoler le groupe, ordonner, afficher nom et contexte, état vide |
| Données · Import | `ImportPanel`, `ImportService` : CSV, participants, rapprochement, lot | Prévisualiser erreurs/doublons/devise, confirmer, annuler lot, fractions exactes |
| Données · Export | `ExportPanel` : CSV/JSON de consultation | Groupe et format explicites ; aucun libellé de sauvegarde restaurable trompeur |
| Données · Sauvegarde | ZIP V2 avec inventaire et octets des reçus privés | Droits du propriétaire, manifeste, fichiers privés, limites expliquées |
| Données · Restauration | `RestorePanel` : validation, aperçu, préflight, reprise | Confirmation, conflits, aucun succès incertain, état après nettoyage |
| Données · Reçus | `ReceiptCleanupPanel` : reprise du nettoyage | Visible uniquement si pertinent et autorisé |

Le découpage ne change ni les contrats Worker, ni la devise unique par groupe, ni les règles de sécurité. Les fichiers de l’utilisateur restent dans le navigateur pendant la prévisualisation ; les captures de validation utilisent des fixtures fictives. Les écrans réutilisent les contrôles de `shared/components` et leurs états de focus/erreur.

## États à concevoir et tester

- Profil vide, chargement, enregistrement réussi/refusé, changement de compte et session expirée.
- Langue immédiate et mémorisée après rechargement ; libellés longs en japonais sans débordement à 320 px.
- Activité vide, paginée et chargée avec remboursements, commentaires, modifications et suppressions ; accès tiers refusé.
- Import CSV : colonnes et participants non reconnus, devise incompatible, doublon, lignes partiellement valides, fractions historiques, confirmation puis annulation du lot.
- Export : consultation versus sauvegarde restaurable clairement séparées, ZIP V2 comprenant les octets privés attendus ; aucun reçu accessible par URL non signée.
- Restauration : fichier invalide, prévisualisation, conflits, confirmation explicite du groupe, quota, reprise d’une tentative incertaine, nettoyage restant.
- Navigation desktop/mobile, clavier, zoom, hors ligne et FR/EN/JA ; 1280 × 800, 390 × 844, 320 et 768 px.

Les maquettes desktop/mobile seront jointes à la description de la PR hors dépôt pour validation avant intégration. Après code : tests unitaires et Playwright locaux, captures et vidéos réelles, revue IA, CI verte au SHA exact, puis validation visuelle avant fusion.
