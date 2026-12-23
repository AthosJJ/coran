# وِرد · Wird

PWA de suivi de lecture et de mémorisation du Coran (lecture **Ḥafṣ ʿan ʿĀṣim**), en HTML/CSS/JS vanilla, sans framework ni backend. Elle fonctionne hors ligne, à une exception près : la première écoute d'un verset le télécharge. Installable sur l'écran d'accueil (iOS 16.4+, Android).

## Organisation

Trois onglets, et une seule vue par-dessus.

- **Accueil** — quoi faire maintenant : le chrono, puis au plus trois suites, chacune à un tap (*Reprendre la lecture* au signet, *Continuer à mémoriser*, *Réviser* ou *Reprendre la révision*), et un rappel si la dernière sauvegarde a plus d'un mois. En descendant, la progression.
- **Sourates** — les 114 sourates, leur état et la part du Mushaf déjà mémorisée.
- **Réglages** — l'objectif quotidien, les données, la mise à jour.
- **La sourate ouverte** glisse au-dessus de l'onglet, qui reste en place dessous : on revient exactement où l'on était. Elle a deux modes, **Lire** et **Réciter**, et un bouton **Aa** pour l'affichage. Un glissement de gauche à droite la referme : elle suit le doigt, et reprend sa place si on la relâche trop tôt.

Le thème (toujours à gauche) et la langue (toujours à droite) se changent en haut de chaque onglet.

## Fonctionnalités

- **Chrono de lecture** — le grand chiffre donne la lecture du jour ; pendant une séance, l'arc doré avance d'un cran par seconde et fait un tour par minute. La petite barre sous l'heure montre l'objectif du jour et passe au vert une fois atteint. **Il tourne tout seul tant qu'une sourate est ouverte** : une icône dorée le montre, un tap dessus l'arrête, et moins de 30 s d'ouverture ne comptent pas. Il s'interrompt quand on quitte l'app, ou après 15 min sans un geste. *Commencer*, sur l'accueil, reste là pour lire sur papier : cette séance-là s'arrête à la main, et une pastille rappelle qu'elle tourne. Les séances sont découpées à minuit, un tap accidentel de moins de 10 s n'est pas compté, une séance arrêtée à la main peut être annulée, et un chrono lancé à la main resté ouvert plus de 3 h déclenche une question (saisir la durée réelle, tout garder ou ignorer).
- **Suivi des 114 sourates** — trois états : à apprendre → en cours → mémorisée, d'un tap sur le cercle (légende au premier lancement, annulation si une sourate mémorisée est décochée). Une sourate en cours peut porter un repère, **Mémorisé jusqu'ici** : ses versets sus ont leur numéro en vert, comptent dans la part du Mushaf et entrent dans la révision. **Recherche** tolérante (arabe sans harakāt, translittération, nom français, graphies françaises comme « nour » ou « yassine », numéro) avec bouton d'effacement, filtres et tri.
- **Lire** — texte Uthmani intégral en plein écran. Un tap sur un mot le colore et ouvre une bande en bas : poser le **signet de reprise**, **écouter le mot** ou le verset, marquer *Mémorisé jusqu'ici*. Un pincement change la taille du texte. En fin de sourate : son état, la récitation de mémoire et la sourate suivante. La position survit à une rotation et à une relance ; l'écran reste allumé.
- **Réciter** — la sourate s'affiche en pointillés, premier verset visible ; après avoir récité le suivant, on le révèle en le touchant ou avec le grand bouton sous le pouce. Le texte ne bouge pas à la révélation. *Réviser*, depuis l'accueil, tire une sourate mémorisée, en entier ou jusqu'au repère, en favorisant les moins récemment révisées ; *Réciter*, depuis une sourate, part du verset où l'on se trouve. Les longues sourates (plus de 40 versets) se révisent **par passages de 20 versets**, qui s'enchaînent d'une fois sur l'autre. Une récitation entamée survit à une relance ; en commencer une autre peut être annulé.
- **Affichage (Aa)** — taille du texte coranique (1 → 10, soit 100 → 200 %), mode nuit/jour, **tajwid coloré** optionnel (voir la section dédiée ci-dessous) et accès direct à un verset.
- **Progression** — série de jours avec record, temps total, barres des 7 derniers jours avec ligne d'objectif ou des 6 dernières semaines (une barre touchée donne sa valeur), mises à jour en direct pendant une séance. Elle apparaît avec la première séance enregistrée.
- **Données** — export/import JSON (avec confirmation et annulation), réinitialisation (double geste, annulable, les réglages sont conservés), effacement des récitations gardées sur le téléphone.
- **Accessibilité** — interface arabe (RTL) et française (LTR), contrastes conformes WCAG AA dans les deux thèmes, cibles tactiles de 44 px, accords grammaticaux arabes (العدد والمعدود) et français, compatibilité VoiceOver (annonces, états, focus conservé), respect de « réduire les animations ».

## Principes d'interface

L'app sert à lire et à mémoriser : tout ce qui n'aide pas à cela est retiré.

- **Le texte d'abord** : rien derrière, rien par-dessus. La sourate ouverte occupe tout l'écran ; un message ponctuel se pose en bande sur le bord bas.
- **Aplats de couleur** : ni flou, ni ombre, ni motif, ni dégradé décoratif, ni animation en boucle. L'air entre les blocs remplace les cadres ; un filet suffit pour séparer deux lignes.
- **Une action principale par écran**, en or plein ; les autres sont de simples liens.
- **Rien ne se recrée à l'écran sans raison** : l'onglet reste vivant sous la sourate ; l'heure, les réglages et les versets révélés sont mis à jour en place. Pas de flash, pas de décalage, et presque aucun calcul quand le chrono tourne.

## Données coraniques : source et raisons du choix

Le texte embarqué (`data/quran.json`, 114 sourates, **6 236 versets**) provient de l'édition **Uthmani du projet [Tanzil](https://tanzil.net)** (riwāya Ḥafṣ ʿan ʿĀṣim), distribuée en JSON par [risan/quran-json](https://github.com/risan/quran-json).

Pourquoi ce choix :

1. **Fiabilité** — Tanzil est le texte numérique de référence utilisé par la plupart des applications coraniques : vérifié automatiquement puis relu manuellement, avec une politique stricte d'intégrité du texte.
2. **Conformité Hafs** — l'édition Uthmani suit l'orthographe du Mushaf de Médine et le décompte koufien de 6 236 āyāt, qui est celui de la lecture Ḥafṣ. Les comptes par sourate ont été vérifiés un à un lors de la construction du fichier.
3. **Hors ligne** — contrairement à l'API Quran.com (excellente, mais dépendante du réseau à l'exécution), un JSON local est mis en cache par le service worker : la révision fonctionne sans aucune connexion.
4. **Cohérence typographique** — le texte Uthmani de Tanzil est précisément le jeu de caractères pour lequel la police KFGQPC a été dessinée (couverture vérifiée : tous les points de code du texte sont présents dans la police).

> ⚠️ Conformément à la licence Tanzil, le texte coranique est embarqué **sans aucune modification** et la source est créditée (ici et dans l'app). Si vous régénérez `data/quran.json`, ne modifiez jamais le champ `verses`.

## Tajwid coloré : source et limites

Les annotations (`data/tajweed.json`) dérivent de [cpfair/quran-tajweed](https://github.com/cpfair/quran-tajweed) (licence BSD), des règles générées algorithmiquement sur le texte Tanzil Uthmani de 2017. Comme l'encodage Tanzil a légèrement évolué depuis, les indices ont été **réalignés verset par verset** (alignement de séquences sur classes d'équivalence de codepoints) puis **validés caractère par caractère** : seuls les spans dont le texte correspond exactement sont embarqués — 99,4 % des 60 057 annotations, couvrant 6 171 versets sur 6 236. Les ~0,5 % restants sont simplement non colorés (jamais colorés à tort), et des invariants par règle (hamzat al-waṣl = « ٱ », qalqala contient une lettre de قطبجد, etc.) ont tous été vérifiés.

> ⚠️ Cette coloration est **générée automatiquement et indicative**. Elle aide à repérer les règles mais ne remplace ni un mushaf tajwid imprimé ni l'apprentissage auprès d'un enseignant. C'est pourquoi l'option est désactivée par défaut, avec un avertissement à côté de la légende.

## Écoute : source et limites

La récitation est celle de **Mahmoud Khalil Al-Husary**, servie par [EveryAyah](https://everyayah.com) (dossier `Husary_64kbps`, un fichier par verset, environ 180 Ko). C'est le seul appel réseau de l'app : il part quand on touche « Écouter », sans référent ni cookie, et EveryAyah voit alors quel verset est demandé. Le fichier est ensuite gardé sur le téléphone (cache `wird-audio`) et s'écoute hors ligne.

`data/words.json` donne la durée de chaque mot dans ces fichiers, en centièmes de seconde : un nombre négatif est un silence ou une reprise du récitant à sauter, un zéro un mot inséparable du suivant. Ces repères partent de [cpfair/quran-align](https://github.com/cpfair/quran-align) (CC BY 4.0) et ont été recalculés sur la récitation elle-même, pour les 6 236 versets, surtout là où le récitant reprend un passage.

> ⚠️ Ces repères sont **calculés, pas relus à l'oreille** : un mot peut commencer ou finir un peu trop tôt. Dans (10, 50), le fichier source est coupé au début : le premier mot se joue avec le deuxième.

## Typographie

> Affichage : la police KFGQPC ne dessine pas le petit mîm bas (U+06ED) qui suit une kasra (iqlāb sous tanwīn kasra, 99 occurrences) et affiche un cercle pointillé à la place. L'app le remplace **à l'affichage uniquement** par U+06E2, que la police place sous la lettre comme dans le Mushaf de Médine ; le fichier `data/quran.json` reste le texte Tanzil inchangé.

| Usage | Police | Fichier |
|---|---|---|
| Texte coranique | **KFGQPC Uthmanic Script HAFS** (Complexe du Roi Fahd) | `fonts/UthmanicHafs.woff2` |
| Titres | Reem Kufi (OFL) | `fonts/ReemKufi.woff2` |
| Interface (ar + fr) | IBM Plex Sans Arabic (OFL) | `fonts/IBMPlexSansArabic-*.woff2` |

La police Hafs est la conversion woff2 de la police officielle du KFGQPC, récupérée depuis [mustafa0x/qpc-fonts](https://github.com/mustafa0x/qpc-fonts). Toutes les polices sont embarquées et déclarées en `@font-face`.

## Stockage

`localStorage` (clé `wird:v1`) plutôt qu'IndexedDB : les données (état des 114 sourates, repères « Mémorisé jusqu'ici », journal des sessions, signet, dates de dernière révision, préférences) pèsent quelques Ko par an d'utilisation, l'API synchrone simplifie le code, et la persistance est suffisante pour une PWA installée. Les agrégats (jours, semaines, streak) sont recalculés à partir du journal des sessions, qui reste la seule source de vérité. L'export JSON (Réglages → Données) sert de sauvegarde et de passerelle entre appareils. Les versets écoutés sont à part, dans le cache `wird-audio`, qu'une mise à jour de l'app n'efface pas.

## Déploiement sur GitHub Pages

Tous les chemins sont relatifs : l'app fonctionne servie depuis un sous-chemin (`https://<user>.github.io/<repo>/`).

Le dépôt n'a qu'**une seule branche, `main`**, qui est à la fois la branche par défaut et la source de GitHub Pages.

1. **Settings → Pages → Build and deployment** : *Deploy from a branch*, branche **`main`**, dossier `/ (root)`.
2. Attendre la publication, puis ouvrir l'URL en HTTPS (requis pour le service worker).

### Installation sur iPhone (iOS 16.4+)

1. Ouvrir l'URL dans **Safari**.
2. Bouton **Partager** → **Sur l'écran d'accueil**.
3. L'app se lance en plein écran (standalone) et fonctionne ensuite hors ligne.

> Hauteur d'écran : selon la version d'iOS, une app installée reçoit une hauteur de fenêtre trop courte (la zone de l'heure en moins, d'où une bande vide sous la barre du bas) ou, à l'inverse, un `100vh` trop grand (barre du bas coupée). `css/app.css` prend donc la plus petite des deux valeurs justes, `min(100lvh, 100dvh + env(safe-area-inset-top))`, et l'applique aussi à la page elle-même. Ne pas revenir à `100dvh` seul, ni recaler la hauteur sur `innerHeight`.

### Publier une mise à jour

1. Avant de pousser, incrémenter **`VERSION` dans `sw.js`** (ex. `wird-v10`) et **`APP_VERSION` dans `js/app.js`** (affichée dans Réglages).
2. Pousser sur `main`, puis vérifier dans l'onglet **Actions** que le run « pages build and deployment » a construit ce commit-là (un build lancé à la seconde du push peut reprendre le commit précédent : il suffit alors de relancer le run).
3. Côté utilisateur, deux chemins :
   - **automatique** : au prochain lancement en ligne, le navigateur détecte le nouveau `sw.js`, installe la nouvelle version et l'app affiche un bandeau « Nouvelle version prête — Actualiser » ;
   - **manuel** : Réglages → « Rechercher une mise à jour » force la vérification, re-télécharge la coquille (requêtes conditionnelles, donc léger si rien n'a changé) et recharge l'app.

## Structure

```
index.html          coquille de l'app
css/app.css         thèmes nuit/crème, RTL/LTR, composants
js/app.js           logique (chrono, sourates, lecture, récitation, progression, i18n)
data/quran.json     texte Uthmani Hafs complet + noms français
data/tajweed.json   annotations tajwid réalignées et vérifiées (cpfair/quran-tajweed)
data/words.json     durée de chaque mot dans la récitation d'Al-Husary
fonts/              KFGQPC Hafs, Reem Kufi, IBM Plex Sans Arabic (woff2)
icons/              icônes PWA (192, 512, maskable, apple-touch)
manifest.json       manifeste PWA
sw.js               service worker (pré-cache complet, cache-first)
```

## Licences

- **Code de l'app** : MIT (voir `LICENSE`).
- **Texte coranique** : projet Tanzil — redistribution autorisée à condition de ne pas modifier le texte et de créditer la source ([conditions](https://tanzil.net/docs/download)).
- **Annotations tajwid** : [cpfair/quran-tajweed](https://github.com/cpfair/quran-tajweed), licence BSD 2-Clause.
- **Récitation** : Mahmoud Khalil Al-Husary, fichiers d'[EveryAyah](https://everyayah.com), qui n'affiche pas de licence. Ils ne sont pas redistribués ici.
- **Repères des mots** (`data/words.json`) : d'après [cpfair/quran-align](https://github.com/cpfair/quran-align), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), modifiés.
- **Police KFGQPC Uthmanic Script HAFS** : © Complexe du Roi Fahd pour l'impression du Noble Coran, diffusée gratuitement.
- **Reem Kufi**, **IBM Plex Sans Arabic** : SIL Open Font License 1.1.
