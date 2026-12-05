# QA visuelle — Groupes mobile

Portée : intégration des scènes Groupes desktop et mobile et de la composition compacte approuvée pour le téléphone, avec le cadre partagé Accueil et le menu mobile « + ».

- Sources : `public/illustrations/groups-welcome-desktop-v2.webp` (scène validée avec le chapeau comme seul débordement desktop) et `groups-welcome-mobile-landscape.webp` (scène horizontale téléphone et tablette).
- Rendu avant correction : `.vs/groups-qa/groups-mobile.png`, viewport 390 × 844 CSS px, densité 1. La scène occupait environ 42 % de la largeur du bandeau.
- Rendus après correction : `.vs/groups-landscape-qa/groups-mobile.png` (390 × 844), `groups-petit-mobile.png` (320 × 740), `groups-tablette.png` (768 × 1024) et `groups-desktop.png` (1280 × 800), densité 1. Sur téléphone, le bandeau horizontal occupe environ 358 × 149 px et laisse apparaître la liste des groupes immédiatement.
- Rendus intégrés du 5 décembre : captures headless dans le dossier temporaire `ourfinance-groups-integrated-qa`, aux mêmes quatre largeurs. Le fond lavande, la frise basse, le badge seul et le menu « + » proviennent du cadre commun. À 320 px, le texte du bandeau était coupé ; la composition a été resserrée et la capture confirme qu'il reste dans la scène.
- État : utilisateur connecté avec les deux groupes fictifs chargés ; liste visible. Le test de sélection et détail de groupe passe aux quatre largeurs.

## Comparaison

La scène desktop validée montre cinq personnes dans le salon et un chapeau qui dépasse uniquement en haut à droite. À 390, 320 et 768 px, le bandeau horizontal reprend les visages et la poignée de main avec le titre HTML dans la zone violette à gauche. La liste suit immédiatement.

## Surfaces vérifiées

- Typographie : Nunito Sans du thème ; titre et aide restent du texte HTML lisible et se replient sans troncature aux quatre largeurs.
- Espacement : la scène a sa propre ligne sous 640 px ; la liste commence dans la première hauteur à 390 et 320 px. Aucun chevauchement ni débordement horizontal dans les captures.
- Couleurs : illustration, carte et cadre commun reprennent la palette lavande Everyday Pop de la PR Accueil #338.
- Image : scènes distinctes pour desktop, tablette et téléphone. Le dessin desktop est intact ; seule sa marge transparente basse est masquée dans le rendu pour éviter qu'elle recouvre les cartes.
- Texte et interactions : titre, aide, groupes et actions restent en HTML ; la sélection du groupe et l'ouverture du détail sont vérifiées par Playwright.

## Historique des écarts

- [P1 corrigé] La scène téléphone carrée occupait presque toute la hauteur visible et repoussait les groupes. Un asset horizontal dédié et du texte dans la zone violette ramènent le bandeau aux proportions de la référence Accueil mobile. Le propriétaire a confirmé que le rendu Groupes lui convenait.
- [P2 corrigé localement] Le cadre partagé de la PR #338 est intégré : fond lavande, badge sans adresse courriel et frise fixe apparaissent dans les captures de la page entière.
- [P1 corrigé] À 320 px, le texte dépassait du bandeau. Une capture après correction et une assertion Playwright contrôlent la limite basse du texte.

## Étapes restantes

1. Publier les captures intégrées et la vidéo de parcours dans la PR après mise à jour de sa base.
2. Obtenir la validation visuelle du propriétaire sur la page entière avant toute fusion.
