# Soldes — scène Everyday Pop

## Direction approuvée

La page `/balances` complète la progression des bannières connectées entre Statistiques (parents avec jeunes enfants) et Profil (personne âgée). Elle montre deux parents et deux adolescents dans un atelier de réparation de vélos de quartier.

Le propriétaire a validé la [scène mobile carrée de référence](../public/illustrations/balances-scooter-mobile-approved.webp) avec quatre personnages devant l'atelier, une feuille, un téléphone et une trottinette. Sur la page réelle, ce carré était trop haut et ne suivait pas les proportions compactes de l'Accueil. La [nouvelle scène mobile horizontale](../public/illustrations/balances-scooter-mobile-landscape.webp) conserve les quatre personnages et la trottinette. Le propriétaire a confirmé cette composition et demandé des coins moins ovales, comme sur la scène Statistiques approuvée. La version intégrée utilise ce contour corrigé, avec un seul débordement sous le bord pour la trottinette. La page intégrée doit encore recevoir sa validation visuelle.

La [composition desktop](../public/illustrations/balances-scooter-desktop-v2.webp) garde les deux parents et deux adolescents, avec la rue fleurie prolongée à droite pour le texte. Elle reste également à valider dans la page intégrée. Les autres bannières validées ne comportent pas de bordure sombre : vérifier ce détail avant fusion.

Sur desktop, la rue fleurie de droite reçoit le titre, le groupe actif et l'introduction sous forme de texte Angular. Sur mobile, le titre se place dans le champ violet à gauche et la scène se trouve à droite. L'illustration ne contient ni montant ni donnée d'utilisateur. Les soldes restent calculés par les composants existants dans la devise du groupe. La carte « Mon solde » utilise un fond blanc pour se détacher du fond lavande global. Le remboursement mobile passe par le menu contextuel unique du bouton « + ».

## Contrôles avant fusion

- Comparer l'écran réel à 1280 × 800, 768 × 1024, 390 × 844 et 320 × 740 px. Vérifier les visages et la trottinette débordante sans coupe, l'absence de défilement horizontal et la lisibilité du texte sur l'image.
- Vérifier groupe vide, solde nul, créance, dette, historique et formulaire de remboursement, y compris l'écran mobile dédié.
- Vérifier les libellés et les longueurs en français, anglais et japonais.
- Conserver les captures et la vidéo de validation hors du dépôt. Montrer référence à gauche et capture réelle à droite dans la PR, décrire les écarts, puis obtenir l'accord visuel du propriétaire avant fusion. La validation des illustrations ne vaut pas validation de la page intégrée.
