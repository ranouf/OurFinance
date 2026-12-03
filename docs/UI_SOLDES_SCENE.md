# Soldes — scène Everyday Pop

## Direction approuvée

La page `/balances` complète la progression des bannières connectées entre Statistiques (parents avec jeunes enfants) et Profil (personne âgée). Elle montre deux parents et deux adolescents dans un atelier de réparation de vélos de quartier.

Le propriétaire a choisi la [scène desktop](../public/illustrations/balances-repair-desktop.webp) parmi cinq directions, puis la [composition mobile corrigée](../public/illustrations/balances-repair-mobile.webp). Sur desktop, la poignée de la pompe tenue par l'ado dépasse du haut du bandeau. Sur mobile, la pompe est plus petite et la roue avant du vélo dépasse du bas. Les personnages, l'atelier, la palette et les expressions restent liés aux bannières approuvées de `DesignBase`. Les WebP du site ont le même contenu pixel à pixel que les PNG approuvés et sont plus légers.

La rue fleurie de droite reçoit le titre, le groupe actif et l'introduction sous forme de texte Angular. L'illustration ne contient ni montant ni donnée d'utilisateur. Les soldes restent calculés par les composants existants dans la devise du groupe.

## Contrôles avant fusion

- Comparer l'écran réel à 1280 × 800, 768 × 1024, 390 × 844 et 320 × 740 px. Vérifier les visages, la pompe et la roue sans coupe, l'absence de défilement horizontal et la lisibilité du texte sur l'image.
- Vérifier groupe vide, solde nul, créance, dette, historique et formulaire de remboursement, y compris l'écran mobile dédié.
- Vérifier les libellés et les longueurs en français, anglais et japonais.
- Conserver les captures et la vidéo de validation hors du dépôt. Montrer référence à gauche et capture réelle à droite dans la PR, décrire les écarts, puis obtenir l'accord visuel du propriétaire avant fusion. La validation des illustrations ne vaut pas validation de la page intégrée.
