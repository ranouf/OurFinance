# Revue mobile du menu « + » — PR #351

Ces images sont des **propositions visuelles**, pas des captures de l’application. Le cadre de téléphone sert uniquement à la présentation des propositions.

Quatre directions sont proposées pour chacune des cinq actions : A, B, C et D. Le parcours « Rejoindre un groupe » retient déjà la structure D, avec une fenêtre qui monte du bas et laisse la navigation visible.

Pour « Ajouter une dépense », chaque proposition affiche la dernière répartition dès le premier écran. L’exemple de revue utilise une dépense de 100,00 $ et une répartition 60 / 40 : « Vous avez payé 60,00 $ » en rouge et « Vous allez recevoir 40,00 $ » en vert. [L’écran de changement de répartition](expense-split.png) montre le second niveau du même panneau. La sélection doit ramener au premier écran avec les montants recalculés. Catégorie et couleur restent sélectionnables.

Les montants et groupes sont des exemples visuels. L’implémentation devra calculer les montants à partir du payeur et des parts réelles, sans supposer que le ratio seul détermine le solde.
