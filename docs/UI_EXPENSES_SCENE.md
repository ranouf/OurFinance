# Dépenses — scène Everyday Pop

La page `/expenses` utilise le [bandeau desktop approuvé](../public/illustrations/expenses-checkout-desktop.webp) et la [composition mobile corrigée](../public/illustrations/expenses-checkout-mobile.webp). Le couple, la caissière, le terminal et le chariot restent liés à la même scène ; sur mobile, les barreaux du chariot passent devant le corps de la cliente, conformément à la correction validée.

L'image ne contient aucune donnée financière. Le groupe, la devise, le titre, les filtres, l'historique et le formulaire restent en HTML/Angular. Sur mobile, la scène est affichée en entier à côté du titre afin de limiter la hauteur ajoutée. La recherche et son bouton tiennent sur une ligne ; à 390 × 844, la première dépense est entièrement visible au-dessus du bouton fixe dans la capture Playwright. Sur desktop, la bannière panoramique suit le titre et précède la liste et le formulaire. La vue de saisie mobile masque l'illustration pour réserver l'espace aux champs.

Avant fusion, comparer les captures réelles aux références `docs/design-references/depenses-{desktop,mobile}.webp` à 1280, 768, 390 et 320 px. Vérifier la liste remplie/vide, les filtres, la recherche, le détail, l'édition et le formulaire en FR/EN/JA. Publier les captures et une courte vidéo hors dépôt dans la PR, puis obtenir l'accord du propriétaire sur la page intégrée.
