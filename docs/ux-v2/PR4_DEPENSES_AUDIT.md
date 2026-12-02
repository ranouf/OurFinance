# PR #314 — vérification exhaustive du plan Dépenses

Références : `UX_SPECIFICATION_V2.md` §2, §6, §10–13 ; `ux-v2/PR4_DEPENSES.md` ; `PLAN_TECHNIQUE_V1.md` §7, §8, §11 ; `PAGES_SITE_DESIGN.md` §5–7. État examiné sur `ui/ux-v2-expenses` après retrait local du sélecteur de groupe du formulaire. « Présent » signifie que le code existe ; cela ne remplace pas une preuve de parcours intégré.

| Exigence du plan | État | Preuve et reste à faire |
|---|---|---|
| Groupe actif et devise visibles | Présent | `expenses-page.html` affiche nom et devise ; vérifier les quatre largeurs. |
| Groupe global unique dans le formulaire | Corrigé localement | Sélecteur et message de verrouillage retirés de `expense-form.html` ; test UI ajouté ; contrôle intégré à relancer. |
| Groupe global unique dans l'historique | Corrigé localement | `history-group` retiré ; l'historique suit le groupe du shell. Contrôle intégré à relancer. |
| Purge des données lors du changement de groupe/compte | Partiel | `ngOnChanges` purge désormais l'historique si le groupe global disparaît ou si le compte change ; générations `requestId`, `filterRequestId` et `contextVersion` ; contrôler encore les callbacks de commentaires, détail et mutations. |
| Chronologie décroissante, date ISO et curseur Firestore | Vérifié en local | `expense-service.ts` emploie `orderBy('date','desc')`, `startAfter(snapshot)`, bornes inclusives ; Playwright parcourt 101 documents fictifs via les vrais curseurs de l'émulateur. |
| Déduplication et recherche sur cinq pages | Vérifié en local | Playwright parcourt cinq pages de 20 écritures sans résultat, affiche la commande de continuation, puis trouve la cible sur la sixième ; la recherche et le focus sont conservés au retour du détail. |
| Recherche par description et `?search=` depuis l'accueil | Vérifié localement | Playwright ouvre `/expenses?search=Repas`, voit la ligne et le chip actif, puis vérifie l'état sans résultat pour un terme absent. |
| Filtres période, catégorie, participant | Présent | Champs dans `expense-history.html` ; tests UI seulement pour recherche. |
| Chips retirables et réinitialisation | Vérifié localement | Tests UI D1 pour recherche, catégorie, participant et borne de période ; chaque chip se retire et la liste revient. Le bouton de réinitialisation est aussi testé. |
| Compteur de lignes examinées, suite de recherche, états vides distincts | Partiel | Compteur et `hasMore` présents ; les dates entrent dans `hasFilter()` ; historique vide et recherche sans résultat ont désormais des messages distincts et un test UI à quatre largeurs. États de chargement et page suivante à compléter. |
| « Actualiser » en cas d'écritures concurrentes | Corrigé localement | Commande explicite ajoutée à l'historique ; tester son comportement après pagination et mutation concurrente. |
| Ligne : catégorie illustrée, date, montant/devise, payeurs, contexte personnel | Vérifié en local | La ligne affiche l'impact personnel calculé depuis les paiements et parts enregistrés, avec libellé « À recevoir » ou « À payer » et couleur adaptée. Le libellé reste sous la description pour ne pas réduire celle-ci à zéro pixel à 320 px ; 16 scénarios Playwright à cette largeur passent. |
| Total journalier seulement si exact | Conforme par omission | Aucun total journalier affiché. |
| Filtres, page, sélection et scroll préservés au retour | Partiel | `closeDetail()` conserve les lignes, rétablit la position et rend le focus à la ligne ; test UI du filtre et du focus à quatre largeurs. Pagination et défilement après plusieurs pages à prouver ; `refresh()` invalide volontairement les pages après mutation ou changement de filtre. |
| Création rapide : description, montant, catégorie, date du jour, payeur courant | Présent | `expense-form.html` et `expense-form.ts` ; mesurer le temps indicatif de 15 s. |
| Dernière répartition valide par utilisateur/groupe et valeur de chaque part visible | Présent | Chargement par groupe et résumé chiffré ; tests UI couvrent un seul exemple. |
| Édition de la répartition sans perte du formulaire | Présent | Panneau `splitEditorOpen` ; test des cinq modes et du retour au résumé à compléter. |
| Par défaut, égalitaire entre membres actifs | Présent | `loadGroup()` et `prepareExpense()` ; contrôler groupe personnel. |
| Cinq modes : égalitaire, exact, pourcentage, parts, ajustement | Vérifié localement | `expense-draft.ts` ; le scénario Playwright D2 parcourt les cinq modes et vérifie les centimes calculés aux quatre largeurs. Sauvegarde/restauration à compléter. |
| Plusieurs payeurs, sélection/exclusion, valeurs et montants | Partiel | Le scénario Playwright D2 vérifie deux payeurs, le refus d’une somme inexacte puis le calcul exact aux quatre largeurs. La sauvegarde et l’exclusion restent à prouver. |
| Restant, écart et arrondi expliqués avant confirmation | Vérifié en local | Le résumé montre les paiements, parts exactes et pourcentages manquants ou en trop ; l'arrondi par plus grands restes est expliqué. Trois tests unitaires et le scénario Playwright mobile à plusieurs payeurs passent. |
| Impact : total, payé, part, dette de cette opération | Présent | `expense-impact.ts` et résumé/détail ; tests unitaires et UI D2/D3. Vérifier libellé pour chaque sens. |
| Édition depuis données enregistrées, droits auteur | Présent | `loadGroup()` recharge `splitMode`, paiements, allocations ; action visible pour auteur ; test intégré d'édition à faire. |
| Suppression confirmée et restreinte | Présent | Confirmation et mutation ; tester auteur/tiers et restauration du focus. |
| Double soumission et idempotence même corps/même clé | Partiel | `busy`, `pendingKey`, empreinte Worker ; test de réponse perdue et conflit à exécuter via parcours UI. |
| Erreur réseau/session : brouillon en mémoire, reprise sans doublon | Partiel | Messages de reprise et `pendingBody` ; tests de coupure/session et changement de corps manquants. |
| Brouillon protégé à la navigation/changement de groupe | Partiel | `expenseDraftActive` alimente le shell ; confirmer fermeture du formulaire mobile et changement de compte. |
| Détail dédié mobile et panneau desktop | Présent | `detailOpen` masque la liste/éditeur ; tests D3 à plusieurs largeurs. |
| Détail : catégorie, date, groupe/devise, total, payeurs, parts, impact | Vérifié en local | Le détail affiche explicitement groupe, devise et date ainsi que les champs financiers. Le scénario Playwright D3 vérifie la ligne groupe/devise et l’impact. |
| Retour depuis le détail sans perte des filtres, page, scroll et focus | Partiel | Le bouton retour rend le focus à la ligne sélectionnée dans un test Playwright mobile ; les filtres restent en mémoire. Vérifier encore la pagination et la position après plusieurs pages. |
| Commentaires : lecture, ajout, auteur/date, pagination, reprise idempotente | Partiel | `comment-panel.ts` implémente ces actions ; test UI d'échec puis reprise avec la même clé aux quatre largeurs. Lecture paginée et affichage auteur/date à couvrir. |
| Commentaire : erreur conserve le texte, aucun bouton supprimer | Présent | Test UI d'échec et reprise aux quatre largeurs ; texte conservé après refus, aucun bouton supprimer. |
| Reçu : JPEG/PNG/photo, aperçu, confirmation, accès privé | Présent | `receipt-panel.html`, Worker ; essai réel TEST membre/tiers/révoqué consigné dans PR #314. |
| Reçu : réencodage sans EXIF et validation stricte Worker | Vérifié localement | Le client réencode les pixels et retire les segments JPEG annexes générés par le navigateur. Playwright vérifie le retrait du GPS PNG et du profil ICC JPEG. Le Worker contrôle la structure PNG/JPEG à l'envoi et au téléchargement, rejette les métadonnées et les octets après la fin ; tests de structure et taille du flux Cloudinary ciblés verts. La preuve TEST réelle du nouveau SHA reste à faire. |
| Reçu : progression visible | Vérifié en local | Barre de progression indéterminée accessible pendant l'envoi ; le transport `fetch` ne fournit pas de pourcentage d'upload. Une réponse retardée prouve l'apparition puis la disparition de la barre sur quatre largeurs Playwright. |
| Reçu : réponse incertaine rapprochée avant nouvel envoi | Vérifié localement | Après une erreur réseau, la liste du groupe et de la dépense est relue avant de permettre un nouvel envoi. Un nouveau reçu déclenche une demande de vérification visuelle ; si la lecture échoue, le bouton reste bloqué jusqu'à « Actualiser ». Un scénario Playwright simule une réponse perdue puis un nouvel essai sans doublon. |
| Reçu : retrait par auteur/propriétaire, nettoyage reprenable | Présent | Bouton conditionnel et panneau de reprise ; tests intégrés droits/nettoyage à consigner. |
| Reçu : Blob fermé/révoqué sur changement de contexte | Vérifié en local pour le changement de groupe | `contextVersion` et `revokeObjectURL` présents ; `view()` et `remove()` ignorent les réponses tardives. Playwright retarde la réponse d'un reçu privé, change de groupe puis confirme qu'aucun aperçu ni Blob n'apparaît. Changement de compte et déconnexion restent à couvrir. |
| Aucun groupe, groupe personnel, sans résultat, erreur, refus, hors ligne | Partiel | États présents en partie ; campagne UI par état non complète. |
| Champs invalides : erreur liée et focus | Partiel | Montant/description/payeurs couverts ; contrôler modes de part, dates et clavier. |
| FR, EN, JA | Présent | Dictionnaire `expense-text.ts` ; vérification visuelle et navigation dans les trois langues à faire. |
| 320, 390, 768, 1280 px ; clavier et lecteur d'écran | Partiel | Tests UI ciblés sur quatre largeurs ; audit clavier/lecteur d'écran et CTA avec clavier virtuel encore requis. |
| Composants partagés, Lucide, cibles tactiles et contraste | Partiel | `UiButton`, champs, dropdown, alertes ; inspecter les éléments natifs restants et vérifier contraste/44 px. |
| Maquettes approuvées puis captures réelles et vidéos dans PR, hors dépôt | Partiel | Comparaisons et vidéos publiées pour l'ancien HEAD ; actualiser après corrections, puis validation propriétaire. |
| Build, typecheck, lint, unitaires, intégration, Playwright, revue IA, CI HEAD | Partiel | Résultats verts au précédent SHA ; relancer au nouveau HEAD, revoir chaque commentaire et vérifier PR Validation. |
| Essai intégré fictif dépense + reçu isolé, puis TEST après fusion | Partiel | D2 traverse Worker HTTP et Firestore émulé ; essai TEST réel du reçu consigné ; parcours dépense/édition/commentaire complet à terminer. |
| Validation visuelle explicite et squash merge | En attente | Le propriétaire a demandé des ajustements ; ne pas fusionner #314 avant sa validation. |

Priorité avant prochaine validation : (1) compléter lignes/états/retour et sûreté asynchrone, (2) couvrir cinq répartitions, erreurs, commentaires et reçus, (3) actualiser captures/vidéos, revue et CI au HEAD. Les points « présent » restent soumis aux tests de preuve ci-dessus.

Contrôles locaux de cette passe : typecheck et lint réussis, compilation Angular réussie, 15 scénarios Playwright réussis et 1 ignoré à la largeur desktop (bouton fixe mobile). Ces contrôles couvrent le retrait du sélecteur du formulaire, le libellé des payeurs dans l'historique et la disparition du sélecteur d'historique. Les réponses tardives de reçus et les cinq modes restent à vérifier par des tests ciblés au HEAD final.

La recette étendue (`recette.spec.mjs` + `ux-v2-expenses.spec.mjs`) a ensuite donné 83 succès, 4 échecs dus à l'ancien test qui cherchait le sélecteur de groupe retiré, et 1 scénario mobile ignoré sur desktop. Après mise à jour du test, les quatre cas D2 ont été relancés et réussis. Les réponses tardives de reçus n'ont toujours pas de test ciblé.

Le 2 décembre, les deux autres tests historiques dépendant du sélecteur retiré ont été alignés sur le groupe global du shell. La suite Playwright complète avec Auth et Firestore émulés passe : **226 réussites, 10 ignorés, 0 échec** sur 320, 390, 768 et 1280 px. Le scénario des cinq répartitions et celui des deux payeurs font partie de cette passe. Les limites fonctionnelles ci-dessus restent ouvertes.
