# Bibliothèque de composants Everyday Pop

La galerie Angular est accessible à `/ui/components`. Elle est chargée à la demande, utilise uniquement des exemples fictifs et ne requiert pas de connexion. Un sélecteur FR/EN/JA dans son menu permet de vérifier chaque langue.

Les composants réutilisables sont dans `src/app/shared/components/`. La galerie présente les fondations visuelles, boutons, badges, chips, alertes, toasts, cartes, champs et contrôles de formulaire, ainsi que les patrons de navigation, listes, tableau, pagination, dialogue, accordéon, états vides et chargement. Les compositions métier montrées en fin de galerie sont des exemples ; elles ne sont pas utilisées par les pages existantes dans cette PR.

Les composants présentent les données et émettent des événements. Les appels Firebase et Worker, les règles d'accès et les calculs métier restent hors de cette bibliothèque. Les contrôles de formulaire utilisent `ControlValueAccessor` ; un champ invalide doit avoir un libellé et lier son erreur par `aria-describedby`.

## Conventions de code UI

- Utiliser en priorité les composants génériques de `src/app/shared/components` et leurs variantes typées. Dès qu'une même structure ou interaction apparaît à deux endroits, extraire un composant générique et exprimer les différences par une variante, au lieu de copier son balisage ou ses couleurs. Les variantes gardent le même nom sur ordinateur et sur mobile ; le composant est responsive.
- Préférer les classes utilitaires Tailwind et les tokens du thème au CSS personnalisé. Le CSS dédié reste possible lorsque les classes ne couvrent pas correctement un comportement natif ou une contrainte d'accessibilité. Ce choix réduit la duplication ; il ne garantit pas à lui seul un bundle plus petit, ce que la compilation doit mesurer.
- Les hôtes des composants génériques ne portent ni attribut `class` ni attribut `style`. La présentation et ses variantes sont définies dans le composant ; la page peut placer un conteneur autour pour gérer son espacement.
- Composer les formulaires avec `app-field`, les contrôles adaptés (`app-text-input`, `app-number-input`/`app-numeric-input`, `app-password-input`, `app-input`, `app-dropdown`, etc.) et `app-field-error`. Ces éléments reprennent la séparation champ/contrôle/erreur observée dans Emprez, avec l'API et les tokens propres à OurFinance.
- Utiliser `app-ui-mobile-sheet` pour le cadre des parcours modaux mobiles, `app-ui-section` pour les panneaux récurrents, et `app-ui-progress-bar` pour les états de progression. Les transitions entre étapes et les calculs restent dans le composant métier.
- Dans le HTML, garder le premier attribut sur la ligne d'ouverture puis chaque attribut suivant sur sa propre ligne, aligné avec le premier. Vérifier avec `npm run lint:html-attributes`, ainsi que lint, Prettier et l'ordre des imports avant de publier.

`app-dropdown` ouvre sa liste sous le champ. Chaque option peut fournir une icône Lucide avec un ton (`violet`, `coral`, `mint`, `sky`, `amber`) ou un drapeau avec `flag` ; la galerie illustre cinq catégories aux couleurs distinctes et les devises CAD, EUR et JPY avec leurs drapeaux. `UiIconBadge` partage les mêmes tons avec les cartes de groupe et la liste de dépenses. Le modèle garde une seule sélection ; les variantes à sélection multiple d’Emprez ne sont pas reprises ici.

Le sélecteur générique `UiPeriodRange` expose `range` (`start`, `end` inclusifs au format ISO et `unit`) et `rangeChange`. Il s'ouvre sur l'unité déjà appliquée, ou sur **Jour** par défaut, et propose **Jour**, **Mois** et **Année**. Un seul choix définit une période unique ; un second choix définit une plage. Un mois ou une année s'étend à ses dates de début et de fin. Le panneau s'ouvre sous le champ, se repositionne lors du défilement et se ferme si son champ quitte la vue ; les bornes ont une couleur forte et les dates intermédiaires restent surlignées. `translationPrefix` permet à un hôte de fournir ses libellés via `ngx-translate` ; la galerie emploie `gallery.period`. Le composant reste indépendant des statistiques et n'est utilisé par aucune page métier dans cette PR.

`BrowserDateTimePipe` formate une date avec la langue du navigateur par défaut. Son premier paramètre choisit l'affichage (`Date`, `DateTime`, `ShortDate`, `LongDate`, `Month`, `MonthYear`, `ShortWeekday`, `Weekday`, `Day`, `DayMonth` ou `Year`) ; les paramètres suivants permettent une langue et un fuseau explicites. Exemple : `value | browserDateTime:dateFormat.MonthYear`. Les dates calendaires ISO sans heure conservent leur jour même si un autre fuseau est passé. Le sélecteur utilise ce pipe pour les en-têtes et les mois, avec la langue active de la galerie.

## Vérification

- `npm run typecheck`, `npm run lint`, `npm run test:unit`, `npm run build`.
- Ouvrir `/ui/components` en FR, EN et JA ; vérifier le clavier, les états interactifs et les largeurs 320, 390 et 1280 px.
- Comparer aux références de `docs/ui-kit/README.md` et consigner tout écart visuel dans le PR avant une adoption par les pages.

Les pages peuvent adopter progressivement ces composants après validation visuelle de la bibliothèque.
