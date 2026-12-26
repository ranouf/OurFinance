# OurFinance — Direction UI/UX validée : **Everyday Pop**

**Décision produit du 16 novembre 2026.** Cette direction remplace le style générique de la PR #101 (cartes turquoise, grande carte blanche centrale, sections empilées) et la mascotte jaune initialement proposée. **Ne pas modifier les règles métier ni les calculs financiers pour appliquer ce thème.**

## Références V2 prioritaires (17 novembre 2026)

**Décisions de décembre 2026 pour les pages connectées :** les scènes finales sont les illustrations desktop et mobiles propres à chaque page des PR #338 (Accueil), #337 (Groupes), #334 (Dépenses), #331 (Soldes), #335 (Statistiques) et #336 (Compte). Les anciennes maquettes restent des références de composition, mais ne remplacent pas ces scènes approuvées. Recréer les assets nécessaires ; ne pas recadrer une capture complète de page. Préserver les silhouettes arrondies, les zones transparentes hors illustration, les objets qui dépassent là où ils ont été validés et l’absence de bordure sombre. Les scènes mobiles peuvent être redessinées lorsque le point focal le demande. Vérifier les pages réelles à 320, 390, 768 et 1280 px et obtenir un accord visuel page par page avant fusion. La progression narrative est : jeunes adultes sur Accueil, nouvel arrivant dans Groupes, vie familiale dans Dépenses et Statistiques, parents avec adolescents dans Soldes, puis personne âgée dans Compte.

**Bandeaux mobiles (demande du propriétaire du 25 décembre 2026) :** sans compter ce qui dépasse, tous les bandeaux des pages connectées ont la même hauteur (format 3:1) et l’arrondi des grandes cartes génériques (24 px, `rounded-3xl`). `app-ui-banner` applique ces deux règles en CSS ; elles ne sont plus dessinées dans les images. Chaque page fournit deux fichiers : la scène pleine sans coin arrondi (`mobileSrc`, 1920 × 640) et l’objet détouré qui dépasse (`mobileOverhangSrc`, 1920 × 860, soit 110 px de marge au-dessus et au-dessous de la scène). Objets : store du café (Accueil), chapeau du nouvel arrivant (Groupes), caddie (Dépenses), trottinette (Soldes), petit train et plante (Statistiques), branche du parc (Compte et ses sous-pages). Sur téléphone, l’écart entre le bandeau (sans l’objet) et le bloc voisin est de 20 px au-dessus comme au-dessous, celui des cartes (`mt-5`, `gap-5`) ; l’objet peut entrer dans cet écart, jusqu’à 78 px d’image. Sur les écrans plus larges, l’écart grandit avec l’objet. L’objet ne recouvre ni le texte, ni la recherche, ni le sélecteur de groupe. L’Accueil garde sa composition propre de 640 à 1279 px. La connexion et l’invitation publique ont leur propre scène, décrite ci-dessous.

**Connexion et invitation publique (demande du propriétaire du 26 décembre 2026) :** sous 768 px, ces pages suivent le gabarit des pages connectées : fond lilas (`public-layout.css`), marque et scène posées directement sur ce fond, puis une seule carte blanche générique (24 px d’arrondi) 20 px plus bas, sans carte dans la carte. `app-public-scene` affiche la marque puis la scène, au format 1140 × 814, avec l’arrondi de 24 px des bandeaux et un objet détouré qui dépasse au-dessus (1140 × 240, dont 110 px de dépassement). Connexion : les quatre amis de l’Accueil, avec des boissons sans alcool, et le store qui dépasse. Invitation : un nouvel arrivant accueilli en terrasse, et le feuillage qui dépasse. À partir de 1024 px, la carte à deux panneaux reste et montre une scène verticale (deux amies à la rose pour la connexion, la même terrasse pour l’invitation). Les titres n’ont pas d’émoji. Ces scènes reprennent les illustrations du dépôt (`dashboard-welcome-mobile.webp` et `DesignBase/assets/cafe-invitation-*.png`) et remplacent `cafe-hero.webp` sur ces pages.

**Paysage du bas et version (demande du propriétaire du 26 décembre 2026) :** sous 1024 px, le paysage de maisons touche la barre du bas ; sa position et celle de la version suivent `--pop-bottom-bar` (`application-layout.css`), à ajuster si la hauteur de la barre change. Le numéro de version (`app-version`) est écrit en blanc avec un contour prune, à droite, juste au-dessus de la barre, à la fin de la page : il occupe l’espace laissé libre sous la dernière carte et n’est jamais posé sur une carte. Il donne la date et l’heure (Toronto) du commit compilé. Trois appuis rapprochés chargent la version déployée sans toucher à la session ni aux données locales ; une confirmation est demandée si un champ a été modifié. Sur ordinateur, rien ne change.

Sur mobile connecté, les cartes d’action redondantes disparaissent. Le bouton « + » central ouvre un menu commun : ajouter une dépense, créer un groupe, rejoindre un groupe, rembourser une dette et inviter des membres. Les actions s’ouvrent dans des panneaux depuis le bas et la navigation inférieure reste visible. Pour Rejoindre et Inviter, le propriétaire a retenu la proposition D de la PR #351. L’invitation montre le QR et le code à six caractères dès l’ouverture ; ils changent avec le groupe sélectionné, sans bouton de création intermédiaire. Le partage passe par les applications du téléphone, sans champ courriel. Rejoindre propose le scan QR ou la saisie du code. Le remboursement conserve la devise fixe du groupe et n’affiche plus l’alerte « Aucun argent n’est transféré ». Les pages de connexion et d’invitation publique suivent la décision du 26 décembre 2026 ci-dessus.

Pour « Ajouter une dépense », le premier écran du panneau mobile permet de saisir le montant, de sélectionner une ou plusieurs personnes et de choisir la catégorie. La couleur présentée avec la catégorie est celle de la catégorie. Il présélectionne les participants du dernier ajout et affiche la dernière répartition enregistrée pour ce groupe et cet ensemble exact de personnes. Dès la saisie du montant, il montre l’effet réel des paiements et des parts : par exemple, pour 100 $ payés entièrement par l’utilisateur et répartis 60/40, afficher 100 $ payés en rouge et 40 $ à recevoir en vert. « Changer la répartition » ouvre la deuxième étape du même panneau avec les cinq modes existants (égale, pourcentages, montants exacts, parts, ajustements). Le bouton « Ajouter la dépense » de cette étape enregistre directement la dépense, la répartition et les participants pour le prochain ajout. Les quatre propositions visuelles de la PR #351 restent à départager avant l’intégration finale.

**Références V2 antérieures aux scènes de décembre** : [trois maquettes Everyday Pop V2](design-references/README.md#dernier-choix-validé--everyday-pop-v2--priorité-sur-les-anciennes-maquettes-dashboard) montraient notamment un couple à table et une rose sur le dashboard mobile. Elles guident la structure générale, mais la scène Accueil retenue ensuite montre les quatre amis avec des boissons sans alcool. La connexion conserve sa propre référence de café. Les choix de composition n’altèrent pas les données ni les services métier.

Lors des PR UI, comparer **les captures Playwright à 1280×800 et 390×844** directement aux maquettes, documenter les écarts, puis corriger. Le style illustratif attendu est vectoriel-cartoon coloré. Les images de fond seules ne garantissent pas la conformité : observer **toute la structure, la hiérarchie, les actions, la navigation et les graphiques**.

## 1. Référence visuelle et assets livrés

Les illustrations vectorielles **SVG authentiques** sont versionnées dans `public/illustrations/` :

| Asset | Utilisation |
|---|---|
| `cafe-terrace-desktop.svg` | Hero illustré de la page de connexion desktop et éventuel onboarding |
| `cafe-terrace-mobile.svg` | Bandeau de connexion mobile et onboarding, avec cadrage adapté |
| `ourfinance-mark.svg` | Marque OurFinance (pictogramme corail incliné) |
| `category-groceries.svg` | Bulle décorative épicerie + devise |
| `category-dining.svg` | Bulle décorative restaurant + devise |
| `category-transport.svg` | Bulle décorative transport + devise |
| `category-travel.svg` | Bulle décorative voyage + devise |
| `category-home.svg` | Bulle décorative logement + devise |

**Sujet approuvé** : terrasse de café chaleureuse, amis partageant des jus ou cocktails sans alcool, couple assis à une table avec **rose rouge**, chaises de bistrot blanches à tressage rouge, décor convivial, bulles de catégories et symboles monétaires. **Pas de tour Eiffel, de nom de bistrot, de phrases dans l'illustration ni de texte dépendant d'une langue.** Les symboles $, €, ¥, £ sont uniquement décoratifs : **chaque groupe possède toujours une seule devise stricte**, sans conversion.

Ces SVG sont des **interprétations vectorielles originales et plus épurées** de la direction illustrée approuvée, pas un tracé fidèle pixel par pixel des images de conception. Les fichiers doivent rester vectoriels, sans `<image>` embarquant un PNG, sans scripts, sans ressources distantes et sans données personnelles.

**Important :** les captures d'écran Splitwise fournies séparément à Codex restent privées et **ne doivent jamais être ajoutées au dépôt**. Les maquettes d'interface servent de direction, pas d'éléments graphiques à reproduire à l'identique.

## Références visuelles obligatoires : huit maquettes d'écrans

Les **huit maquettes approuvées** (Connexion, Dashboard/Groupes, Dépenses, Statistiques × desktop/mobile) sont désormais versionnées dans [`docs/design-references/`](design-references/README.md). **Codex doit ouvrir et comparer les images elles-mêmes**, pas seulement lire les descriptions ou regarder les SVG décoratifs.

**Règle de validation** : avant de déclarer un écran terminé, capture Playwright réelle en **1280 × 800** et **390 × 844**, comparaison visuelle côte à côte, corrections itératives et images de validation dans la PR avec données fictives. Ne pas fusionner ou déployer sans validation visuelle du propriétaire. Voir [README des maquettes](design-references/README.md).

**Architecture UX non négociable** : des pages Angular Router séparées, **pas une longue page de formulaires** ; navigation desktop/mobile visible pour un utilisateur authentifié **même sans groupe**. La maquette Dashboard montre un état avec groupes ; implémenter aussi un **état vide** soigné sans groupe, sans soldes fictifs ni formulaire de profil/invitation empilé.

## 2. Personnalité de marque

**Everyday Pop** = chaleureux, joyeux, contemporain, rassurant, social et ludique **sans devenir enfantin**. L'utilisateur doit se sentir dans une application conviviale de dépenses partagées, pas dans un back-office financier.

- Grandes formes arrondies, illustrations narratives, touches de confettis/étoiles discrètes et petites micro-interactions.
- Hiérarchie claire : d'abord le groupe actif et les montants, puis les opérations, puis les détails.
- Ton humain mais précis : « On te doit 185 $ » peut coexister avec « Solde net à recevoir » dans le détail. Aucun libellé ambigu sur payé/dû/remboursé.
- Les illustrations sont **fortes sur la connexion** et **ponctuelles sur le dashboard**, jamais derrière des montants ou des formulaires complexes.
- Aucun mascotte ronde jaune géante à la place de la terrasse. Ne pas faire de l'illustration une bannière géante sur tous les écrans.

## UI Kit de composants et variants (référence complémentaire)

Le [catalogue visuel interactif Everyday Pop V2](ui-kit/README.md) fournit trois écrans de **composants génériques** (Fondations/actions, Formulaires/sélection, Navigation/données/overlays), six captures desktop/mobile et une proposition de variantes Angular. Il sert de **référence de composants** pour Codex Cloud et local, sans remplacer les **maquettes d'écrans** de `docs/design-references/` ni modifier les règles métier. La page Emprez citée comme inspiration n'a pas pu être consultée ; ne pas attribuer l'inventaire proposé à Emprez sans nouvelle preuve.

## 3. Design tokens (base de travail)

| Rôle | Valeur |
|---|---|
| Primaire | `#6455EC` — violet lumineux |
| Primaire foncé | `#4735B9` — hover/active |
| Corail | `#FF806D` — accent/CTA secondaire avec **texte foncé** |
| Jaune soleil | `#F7C85F` — illustrations et touches joyeuses |
| Menthe | `#A8D9BF` — solde positif, accents |
| Fond général | `#F6F5FF` — lavande très claire |
| Surface | `#FFFFFF` |
| Texte principal | `#302752` — prune foncé |
| Texte secondaire | `#7B6C93` — suffisamment contrasté |
| Bordures | `#EAE6F5` |
| Fond violet pâle | `#ECE8FF` |
| Fond corail pâle | `#FFF0E9` |
| Fond menthe pâle | `#E4F4EA` |

**Cadres posés sur le fond de page (demande du propriétaire du 26 décembre 2026) :** pas de cadre lilas sur le fond lilas. Le fond réel des pages connectées est le dégradé de `application-layout.css` (`#EFE9FF` → `#EBE3FC` → `#F4EAFA`), plus soutenu que le `#F6F5FF` du tableau : `pop-lavender` y disparaît. Une carte, une tuile, un message ou un bouton secondaire posé directement sur ce fond utilise `pop-surface` avec une bordure `pop-border` (`app-ui-card`, `app-ui-section`, `app-ui-metric-card` en variante `surface`). Le corail pâle et le menthe pâle restent possibles pour une valeur qui a ce sens. `pop-lavender` est réservé à l’intérieur des cartes blanches : icône, badge, sélection, encart secondaire. L’alerte `info` suit le bleu ciel de la planche « Fondations & actions ».

- Typographie recommandée : **Nunito Sans** ou police libre arrondie équivalente avec couverture FR/EN/JA ; fallback système et police japonaise adaptée. Aucun téléchargement de police propriétaire.
- Arrondis : `12px` contrôles, `16–20px` cartes, `24px` grandes surfaces, `9999px` pills.
- Ombres : très douces, limitées aux cartes principales et popovers ; pas de bordures épaisses partout.
- Espacements : grille de 4/8 px, rythme vertical généreux, touch targets **≥ 44 × 44 px**.
- **Accessibilité** : violet primaire + blanc acceptable pour les boutons ; corail `#FF806D` **avec texte prune foncé** (blanc sur corail clair manque de contraste). Les informations de dette/créance ne reposent jamais uniquement sur la couleur.
- Implémenter les tokens en variables CSS/Tailwind et les utiliser dans les composants partagés ; ne pas disséminer des couleurs hexadécimales dans chaque composant.

## 4. Écrans — desktop et mobile

### 4.1 Connexion / inscription / récupération — priorité M1

**Desktop** : mise en page en deux panneaux. À gauche, illustration de terrasse (`cafe-terrace-desktop.svg`) sur fond violet, marque, titre et sous-titre **en HTML traduisible** (pas dans le SVG). À droite, carte/formulaire blanc : logo, bienvenue, email, mot de passe, afficher/masquer, récupération, CTA principal, Google, inscription. L'illustration est décorative et ne doit pas gêner les champs.

**Mobile** : une seule colonne. Logo compact, bandeau illustré `cafe-terrace-mobile.svg` **moins haut que la moitié de l'écran**, puis titre et formulaire directement accessibles sans défilement excessif. Éviter d'imposer une hauteur fixe qui coupe les champs sur un téléphone 320 px. Pas de navigation de l'application avant authentification.

**États** : validation de formulaire, loading, erreurs Auth, email non vérifié, offline, succès, inscription, récupération. Les trois langues FR/EN/JA doivent fonctionner avec textes plus longs et glyphes japonais.

### 4.2 Dashboard / Mes groupes — priorité M1–M2

**Desktop** : sidebar persistante (Accueil, Groupes, Dépenses, Statistiques, Profil), en-tête avec salutation, sélection du groupe actif, CTA « Ajouter une dépense », carte héro violette **compacte** indiquant le solde du **groupe sélectionné**, 2–3 KPI pertinents, liste de groupes (cartes) et opérations récentes. Petite illustration ou détail de la terrasse **dans un espace non critique**, pas de texte masqué.

**Mobile** : en-tête marque + avatar, bannière illustrée horizontale compacte, groupes et dernières dépenses, puis les autres cartes selon la place disponible ; **bottom navigation** et bouton `+` central. Les actions du menu commun ne sont pas dupliquées en cartes ou boutons sous la liste. Les cartes de groupes ont une icône, un nom, **une seule devise**, le nombre de membres et le solde. Ne jamais sommer des montants CAD/JPY/EUR dans un total unique.

**Cas** : groupe personnel à 1 membre, 2 membres, 3+ membres, aucun groupe, aucun solde, soldes positifs/négatifs, noms longs, langue japonaise, listes longues, chargement, erreur.

### 4.2 bis Invitations QR — priorité M2

**Référence fonctionnelle et sécurité : [INVITATIONS_QR.md](INVITATIONS_QR.md).** Le propriétaire ouvre **Groupe → Membres → Inviter** et obtient un QR code et son lien HTTPS partageable (une invitation = un nouvel adhérent).

- **Desktop** : modale Everyday Pop avec icône/nom du groupe, QR de 240–280 px sur **fond blanc uni**, expiration, avertissement QR ouvert ou ciblé, boutons **Copier le lien**, **Partager**, **Révoquer / Générer un nouveau QR**. Le QR doit rester contrasté et scannable, sans illustration superposée.
- **Mobile connecté** : panneau dédié depuis le bas, au-dessus de la navigation visible, avec QR, code à six caractères et partage natif accessibles au pouce, repli par copie du lien et fermeture X. Le groupe choisi détermine immédiatement le QR et le code, sans bouton de création intermédiaire ; vérifier sur 320 px.
- **Invité** : après scan par la caméra native, page `/join` avec illustration de café **discrète**, état « invitation reçue » avant connexion, parcours connexion/inscription/réinitialisation, prévisualisation limitée du groupe **après** authentification, boutons **Rejoindre** / **Pas maintenant**, états de succès/expiration/révocation.
- **Identité** : violet primaire, corail, icônes Lucide, micro-interactions légères ; le QR lui-même reste monochrome/contrasté et lisible. Aucun texte dans les SVG décoratifs, toutes les chaînes FR/EN/JA.
- **Accessibilité** : alternative textuelle (lien copiable), focus modal, clavier, lecteur d'écran, zoom, boutons ≥ 44 px, chargement et erreurs explicites. L'illustration ne doit pas cacher les informations critiques.

### 4.3 Dépenses / édition — priorité M3

**Desktop** : groupe actif + devise fixe, filtres clairs, historique par date et catégorie, CTA principal ; ajout rapide en panneau latéral ou dialogue, pas de liste interminable de formulaires sous le dashboard.

**Mobile** : liste lisible avec icônes colorées, montant, date, payeur et catégorie ; bouton `+` persistant ouvrant une **page dédiée ou bottom sheet** pour la dépense. Saisie rapide et validation claire, puis éditeur de répartition en cinq modes. Respecter la **dernière répartition de cet utilisateur dans ce groupe**. Aucune sélection de devise par dépense.

**Catégories** : utiliser Lucide et la palette pour les **icônes métier réelles**. Les SVG `category-*.svg` sont décoratifs/marketing ; ils ne remplacent pas nécessairement les icônes de liste, car leurs symboles monétaires sont décoratifs et pourraient prêter à confusion.

### 4.4 Statistiques — priorité M4

**Desktop** : barre de contexte (groupe actif, devise, période), 3–4 KPI, graphique en anneau des catégories, barres **payé vs part attribuée** par membre, évolution des dépenses dans le temps ; espace suffisant pour les légendes et montants.

**Mobile** : KPI en 2 colonnes, graphiques **empilés verticalement**, légendes lisibles, pas de mini-graphiques compressés ni de défilement horizontal imposé.

**Période** : **un seul dropdown** dans la page ; son popover contient **trois onglets Jours / Mois / Années**. Jours = calendrier à deux mois sur desktop, adapté sur mobile ; Mois = grille de mois ; Années = grille d'années. Sélection début puis fin, plage inclusive, `Annuler` et `Appliquer`. Ne pas confondre la granularité du sélecteur avec celle du graphique temporel.

**Sémantique financière** : « payé », « part attribuée », « écart des paiements » et « solde après remboursements » sont distincts. Tous les chiffres du dashboard d'un groupe sont dans sa devise stricte.

## 5. Composants Angular réutilisables

`AppShell`, `BrandMark`, `SidebarNavigation`, `GroupInviteDialog`, `InviteQrCode`, `InviteLandingPage`, `InviteAcceptanceCard`, `BottomNavigation`, `GroupSwitcher`, `GroupCard`, `BalanceHero`, `StatCard`, `ExpenseListItem`, `CategoryIcon`, `ExpenseEditor`, `SplitEditor`, `PeriodRangePopover`, `CategoryDonutChart`, `MemberPaymentChart`, `SpendingTrendChart`, `EmptyState`, `LoadingSkeleton`, `Toast`, `ConfirmDialog`.

Créer une couche de tokens commune, **ne pas dupliquer** les vues pour desktop/mobile : les mêmes données et composants changent de disposition via responsive. Pas de refonte des services métier ou de la sécurité pour appliquer un thème.

## 6. Découpage des travaux pour Codex Cloud et Codex local

| Jalon | Travaux de refonte Everyday Pop | Validation |
|---|---|---|
| **M1 — Design foundation** | Tokens, marque SVG, composants partagés, shell desktop/mobile, **connexion responsive illustrée** | 320/390/768/1280 px ; FR/EN/JA ; contraste et clavier |
| **M2 — Groupes / Dashboard** | Cartes de groupes, sélecteur de groupe, balance hero, états vides, navigation, **QR/lien d'invitation et parcours Auth complets** | 1/2/3+ membres ; devise unique ; QR scannable, acceptation sécurisée ; aucun total multidevise |
| **M3 — Dépenses** | Liste de dépenses, ajout rapide desktop, éditeur mobile, catégories, états de formulaire | Split en cinq modes ; devise fixe ; données réelles non simulées |
| **M4 — Statistiques** | KPI, camembert, comparatif membres, courbe, dropdown de période | Périodes exactes, responsive, accessibilité, données financières cohérentes |
| **M6 — QA** | Tests E2E/visuels, FR/EN/JA, focus, 320 px, performance, poids SVG et animations réduites | Aucune régression métier, build et tests verts |

**Coordination** :
1. Lire `AGENTS.md`, `docs/PLAN_TECHNIQUE_V1.md` et **ce document** avant d'implémenter l'UI.
2. Examiner les SVG **réellement présents** dans `public/illustrations/`.
3. La PR **#101** est un travail de responsive/structure, **pas une validation de sa direction graphique**. Les PR #100 (statistiques) et #105 (navigation clavier) doivent être conservées fonctionnellement autant que possible.
4. Cloud et local doivent travailler sur des **branches distinctes** et coordonner les zones de code pour éviter les modifications concurrentes. Ne pas fusionner automatiquement les PR empilées ; rebaser/reconcilier avec la base réelle et les tests.
5. Les assets et la spécification sont partagés sur `main`. Une tâche démarrée avant ces commits doit **mettre à jour son contexte Git** ; ne pas supposer qu'une tâche en cours relit automatiquement le dépôt.
6. Les illustrations n'ont aucun texte internationalisé. Les titres, boutons et erreurs restent dans les ressources de traduction.
7. **Ne pas committer les captures Splitwise privées** ni les ZIP transmis directement aux tâches.

## 7. Definition of Done UI

- [ ] Écran de connexion **desktop + mobile** avec illustration de terrasse, sans mascotte ronde, sans texte dans l'illustration.
- [ ] Dashboard et groupes Everyday Pop en desktop/mobile, avec hiérarchie financière claire.
- [ ] Invitations QR/lien Everyday Pop en desktop/mobile, avec connexion/inscription/réinitialisation, scan natif et confirmation explicite ; respect de [INVITATIONS_QR.md](INVITATIONS_QR.md).
- [ ] Dépenses et statistiques Everyday Pop en desktop/mobile, sans régression fonctionnelle.
- [ ] Tous les composants utilisent les tokens partagés, pas une accumulation de styles locaux.
- [ ] FR/EN/JA et formats monétaires/date corrects ; devise unique par groupe.
- [ ] Tests responsive 320/390/768/1280 px, accessibilité clavier, focus, contraste, loading/empty/error.
- [ ] SVG locaux utilisés sans requête à un service externe ; poids/performance vérifiés.
- [ ] **Chaque écran** a été comparé visuellement aux [8 maquettes approuvées](design-references/README.md) avec captures Playwright desktop 1280 × 800 et mobile 390 × 844, écarts documentés et validation visuelle du propriétaire avant merge/déploiement.
- [ ] Shell authentifié visible même avec zéro groupe ; écrans routés et état vide Everyday Pop ; aucun empilement des formulaires métier sur le dashboard.
- [ ] Tests unitaires, intégration et E2E existants toujours verts ; aucune capture personnelle dans Git.
