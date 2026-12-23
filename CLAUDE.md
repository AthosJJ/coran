# Consignes pour Claude — projet وِرد (Wird)

## Branches et déploiement

- **Une seule branche : `main`.** C'est la branche par défaut et la source de GitHub Pages.
- Travailler, committer et pousser **directement sur `main`** (`git push origin main`), même si la session a été lancée sur une autre branche (`claude/...`). Ne jamais créer ni pousser d'autre branche, ne jamais ouvrir de pull request, sauf demande explicite.
- Si la session démarre sur une branche `claude/...` : `git fetch origin main && git checkout main && git pull origin main` avant toute modification.

## Publier une version

1. Incrémenter `VERSION` dans `sw.js` (ex. `wird-v10`) **et** `APP_VERSION` dans `js/app.js` — sans cela l'app installée ne voit pas la mise à jour.
2. Committer et pousser sur `main`.
3. Le réglage de GitHub Pages pointe encore sur l'ancienne branche (choix assumé pour le moment) : l'aligner sur `main`, c'est ce push qui met le site à jour. `git push origin main:refs/heads/claude/wonderful-rubin-uytgni`, jamais `--force`. Étape à supprimer le jour où Pages publiera `main`.
4. Vérifier que GitHub Pages a bien construit **ce** commit : le run « pages build and deployment » doit avoir pour `head_sha` le commit poussé. Un build déclenché juste après le push peut construire le commit précédent ; dans ce cas, relancer le run.

## Projet

- PWA vanilla (HTML/CSS/JS, sans framework ni étape de build), hébergée sur GitHub Pages : tous les chemins restent relatifs.
- Interface bilingue arabe (RTL) / français (LTR) : tout libellé ajouté l'est dans `STR.ar` **et** `STR.fr` de `js/app.js`.
- Deux thèmes (`night`, `cream`) : toute couleur passe par les variables CSS de `css/app.css`.
- Interface légère et aérée : aplats uniquement (ni flou, ni ombre, ni motif, ni dégradé décoratif, ni animation en boucle), une action principale par écran, rien derrière ni par-dessus le texte coranique.
- Navigation : 3 onglets (`#root` : accueil, sourates, réglages) et, par-dessus, la sourate ouverte (`#layer`) avec ses deux modes Lire / Réciter (`state.view` : `reader`, `session`). L'onglet reste vivant et `inert` dessous ; la sourate glisse et suit le doigt (`showText`, `closeText`). Le bouton thème reste à gauche et la langue à droite, dans les deux langues.
- Mot touché (mode Lire) : le mot se colore et une bande s'ouvre en bas (`pick`, `renderPick`) : signet, écoute, « Mémorisé jusqu'ici ». Jamais de menu posé sur le texte.
- Écoute : seul appel réseau de l'app, uniquement quand on touche « Écouter ». `data/words.json` donne la durée des mots dans les fichiers d'EveryAyah `Husary_64kbps` : changer de récitation oblige à recalculer ces repères. Une mise à jour ne doit jamais supprimer le cache `wird-audio`.
- Chrono : automatique tant qu'une sourate est ouverte (`runAuto`, `autoStart`, `autoStop`), à la main depuis l'accueil. Ne pas mélanger les deux.
- Mettre l'affichage à jour en place (`patchHome`, `paintPast`, `renderDock`, `setText`…) plutôt que de recréer un écran : sinon flash blanc, position et focus perdus.
- Hauteur de l'app installée sur iPhone : `min(100lvh, 100dvh + env(safe-area-inset-top))`, posée aussi sur `html` et `body`. Ne jamais revenir à `100dvh` seul (bande vide sous la barre du bas) ni la recaler sur `innerHeight`. Chromium ne reproduit pas ce défaut d'iOS : le contrôle final se fait sur un vrai iPhone.
- Le texte coranique (`data/quran.json`, Tanzil Uthmani) ne doit jamais être modifié.
- Tester avec Playwright (Chromium est préinstallé, `PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers`) sur un viewport iPhone, dans les deux langues et les deux thèmes.
