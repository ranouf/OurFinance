# QA visuelle — Groupes mobile

Portée : intégration de la scène mobile approuvée dans la PR Groupes. La validation du cadre commun et de la page entière reste distincte.

- Source : `public/illustrations/groups-welcome-mobile.webp`, 1254 × 1254 px, composition approuvée par le propriétaire.
- Rendu avant correction : `.vs/groups-qa/groups-mobile.png`, viewport 390 × 844 CSS px, densité 1. La scène occupait environ 42 % de la largeur du bandeau.
- Rendus après correction : `.vs/groups-qa-after/groups-mobile.png` (390 × 844), `groups-petit-mobile.png` (320 × 740), `groups-tablette.png` (768 × 1024) et `groups-desktop.png` (1280 × 800), densité 1. Le WebP est réduit proportionnellement à environ 342 px de large à 390 px, sans recadrage ni déformation.
- État : utilisateur connecté avec les deux groupes fictifs chargés ; liste visible. Le test de sélection et détail de groupe passe aux quatre largeurs.

## Comparaison

La scène approuvée montre cinq personnes dans le salon, une poignée de main centrale, un canapé violet, des fleurs et des coins arrondis. Le rendu corrigé conserve tous ces éléments et leurs proportions. À 390 et 320 px, l'image occupe la largeur disponible, puis le titre HTML et la liste suivent dans l'ordre. À 768 px, l'image et le texte se placent côte à côte. Le panorama desktop garde sa propre composition.

## Surfaces vérifiées

- Typographie : Nunito Sans du thème ; titre et aide restent du texte HTML lisible et se replient sans troncature aux quatre largeurs.
- Espacement : la scène a sa propre ligne sous 640 px ; la liste commence dans la première hauteur à 390 et 320 px. Aucun chevauchement ni débordement horizontal dans les captures.
- Couleurs : illustration et carte lavande utilisent la palette Everyday Pop ; les couleurs du cadre commun dépendent de la PR Accueil #338.
- Image : asset approuvé utilisé directement avec son alpha, ses coins arrondis et son point focal ; aucun crop CSS.
- Texte et interactions : titre, aide, groupes et actions restent en HTML ; la sélection du groupe et l'ouverture du détail sont vérifiées par Playwright.

## Historique des écarts

- [P1 corrigé] La scène mobile était réduite à 42 % du bandeau, rendant la poignée de main et les personnages trop petits. La mise en pleine largeur sous 640 px restaure le point focal ; les nouvelles captures à 390 et 320 px le confirment.
- [P2 ouvert] Cette branche part encore de `main` : son cadre montre l'ancien fond pâle, l'adresse courriel dans l'en-tête et aucune frise fixe. Ces éléments sont corrigés dans la PR #338 et doivent être présents dans une capture intégrée après son incorporation.

## Étapes restantes

1. Incorporer le cadre commun validé de la PR #338, puis recapturer Groupes desktop et mobile.
2. Comparer la page entière aux références et obtenir la validation visuelle du propriétaire.

final result: blocked
