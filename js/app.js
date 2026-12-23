/* وِرد — suivi de lecture & mémorisation du Coran (Hafs)
   Vanilla JS · état en localStorage · données coraniques locales (data/quran.json)

   Deux niveaux d'écran, pas plus :
   - trois onglets : accueil, sourates, réglages ;
   - par-dessus, la sourate ouverte : une seule vue et deux modes, lire (view « reader »)
     ou réciter de mémoire, texte masqué (view « session »).
   La sourate glisse au-dessus de l'onglet, qui reste en place dessous. On la referme par la flèche
   ou en la poussant du doigt de gauche à droite, et l'onglet est tel qu'on l'avait laissé. */
(function () {
  'use strict';

  // ── Constantes ──────────────────────────────────────────
  const KEY = 'wird:v1';
  const APP_VERSION = '1.5.0';
  const TABS = ['home', 'surahs', 'settings'];
  const GOAL_MIN = 5, GOAL_MAX = 120, GOAL_STEP = 5;
  const THEME_COLOR = { night: '#0B1413', cream: '#F6EFE0' };
  const MIN_SESSION_SEC = 10;          // en dessous : tap accidentel, rien n'est enregistré
  const MAX_RUN_SEC = 3 * 3600;        // au-delà : chrono sans doute oublié, on demande
  const PASSAGE = 20;                  // révision des longues sourates par passages de 20 versets
  const LONG_SURAH = 40;
  const NBSP = '\u00A0';

  // ── Accords (العدد والمعدود / pluriels français) ────────
  const PR = {};
  function pl(lang, n, forms) {
    try {
      PR[lang] = PR[lang] || new Intl.PluralRules(lang);
      return forms[PR[lang].select(n)] || forms.other;
    } catch (e) { return forms.other; }
  }
  const AR_U = {
    day: { zero: 'يوم', one: 'يوم', two: 'يومان', few: 'أيام', many: 'يومًا', other: 'يوم' },
    min: { zero: 'دقيقة', one: 'دقيقة', two: 'دقيقتان', few: 'دقائق', many: 'دقيقة', other: 'دقيقة' },
    hour: { zero: 'ساعة', one: 'ساعة', two: 'ساعتان', few: 'ساعات', many: 'ساعة', other: 'ساعة' },
    verse: { zero: 'آية', one: 'آية', two: 'آيتان', few: 'آيات', many: 'آية', other: 'آية' },
    surah: { zero: 'سورة', one: 'سورة', two: 'سورتان', few: 'سور', many: 'سورة', other: 'سورة' },
    surahL: { zero: 'سورة محفوظة', one: 'سورة محفوظة', two: 'سورتان محفوظتان', few: 'سور محفوظة', many: 'سورة محفوظة', other: 'سورة محفوظة' },
    session: { zero: 'جلسة', one: 'جلسة', two: 'جلستان', few: 'جلسات', many: 'جلسة', other: 'جلسة' }
  };
  /* dans une phrase : « يوم واحد », « يومان » (le duel porte déjà le nombre), « ٣ أيام » */
  const AR_ONE = { day: 'يوم واحد', min: 'دقيقة واحدة', hour: 'ساعة واحدة', verse: 'آية واحدة', surah: 'سورة واحدة', surahL: 'سورة محفوظة واحدة', session: 'جلسة واحدة' };
  const arCount = (n, u) => (n === 1 ? AR_ONE[u] : n === 2 ? AR_U[u].two : arNum(n) + ' ' + ar(n, u));
  const ar = (n, u) => pl('ar', n, AR_U[u]);
  const fr = (n, one, other) => pl('fr', n, { one: one, other: other });

  // ── i18n ────────────────────────────────────────────────
  /* Toutes les fonctions reçoivent des nombres BRUTS : la conversion en
     chiffres arabes-indiens se fait ici, jamais avant une comparaison. */
  const STR = {
    ar: {
      tabs: { home: 'الرئيسية', surahs: 'السور', settings: 'الإعدادات' },
      themeBtn: 'تبديل المظهر', langBtn: 'Français', back: 'رجوع',
      displayBtn: 'خيارات عرض النص',
      modes: { reader: 'قراءة', session: 'تسميع' }, modeLbl: 'قراءة أو تسميع', reciteLong: 'تسميع من الحفظ',
      ofGoal: (g) => 'من ' + arNum(g) + ' ' + ar(g, 'min') + ' اليوم',
      goalDone: 'بلغتَ هدف اليوم ✓',
      sessionLbl: (d) => 'منها ' + d + ' في هذه الجلسة',
      saved: (d) => 'سُجِّلت الجلسة، ' + d,
      tooShort: 'جلسة قصيرة جدًّا، لم تُسجَّل',
      staleRun: (d) => 'المؤقّت يعمل منذ ' + d + '. كم قرأت فعلًا؟',
      keepSome: 'حدّد المدة', keepAll: 'احفظ الكل', discardRun: 'تجاهلها',
      askMin: 'كم دقيقة قرأت فعلًا؟', discarded: 'تم تجاهل الجلسة',
      start: 'ابدأ القراءة', stop: 'إيقاف',
      recordingSR: 'بدأ تسجيل القراءة',
      chronoStart: 'تشغيل المؤقّت', pillLabel: 'القراءة جارية، اضغط للإيقاف',
      resumeCap: 'متابعة القراءة',
      memoCap: 'متابعة الحفظ', memoCount: (n) => arCount(n, 'surah') + ' قيد الحفظ',
      revCap: 'المراجعة', revResumeCap: 'متابعة المراجعة',
      startCap: 'ابدأ الحفظ', startSub: 'اختر سورة من القائمة',
      ofN: (i, n) => arNum(i) + ' من ' + arNum(n),
      verseN: (v) => 'الآية ' + arNum(v),
      undo: 'تراجع',
      surahsTitle: 'السور',
      surahsSub: (a, b) => arNum(a) + ' من ' + arNum(b) + ' سورة محفوظة', ofMushaf: (p) => arNum(p) + '٪ من المصحف',
      filters: { all: 'الكل', p: 'قيد الحفظ', l: 'محفوظة' },
      sorts: { mushaf: 'المصحف', length: 'الأقصر', status: 'الحالة' },
      sortLabel: 'الترتيب',
      searchPh: 'اسم السورة أو رقمها', clearSearch: 'مسح البحث',
      status: { l: 'محفوظة', p: 'قيد الحفظ', none: 'لم تبدأ' },
      statusSeg: { l: 'محفوظة', p: 'قيد الحفظ', none: 'لم تبدأ' },
      statusLegend: 'اضغط الدائرة بجانب السورة لتغيير حالتها:',
      versesCount: (n) => arNum(n) + ' ' + ar(n, 'verse'),
      meccan: 'مكية', medinan: 'مدنية',
      statusBtn: (name, st) => 'حالة سورة ' + name + ': ' + st,
      statusChanged: (name, st) => name + ': ' + st,
      openSurah: (name) => 'افتح سورة ' + name,
      emptyCat: 'لا سور هنا بعد. في قائمة «الكل» اضغط الدائرة بجانب السورة: مرة = قيد الحفظ، مرتين = محفوظة.',
      noResults: 'لا نتائج لهذا البحث',
      readerHint: 'اضغط على آية لتضع العلامة عندها',
      bmSet: (name, v) => 'العلامة: ' + name + '، الآية ' + arNum(v),
      bmHere: 'العلامة موضوعة هنا', bmRemove: 'إزالة', bmRemoved: 'أُزيلت العلامة',
      gotoLabel: 'الانتقال إلى آية', gotoPh: 'رقم',
      gotoBm: (v) => 'إلى العلامة، الآية ' + arNum(v),
      nextSurah: 'السورة التالية',
      statusRow: 'حالة السورة',
      poolCount: (n) => arCount(n, 'surahL'),
      passage: (a, b) => 'الآيات ' + arNum(a) + '–' + arNum(b),
      revHint: 'اتلُ ما بعدها من حفظك، ثم اكشفه',
      revealNext: (n) => 'اكشف الآية ' + arNum(n),
      revDone: 'تمّت ✓', revDoneSR: 'تمّت المراجعة',
      revealAll: 'كشف الكل', anotherSurah: 'سورة أخرى', nextPassage: 'المقطع التالي',
      restart: 'من البداية', closeRev: 'إنهاء',
      revReplaced: 'استُبدلت المراجعة السابقة',
      maskedVerse: (n) => 'الآية ' + arNum(n) + ' مخفية، اضغط لكشفها',
      streakCap: () => 'أيام متتالية', record: (n) => 'الأطول' + NBSP + arNum(n),
      totalCap: 'مجموع القراءة',
      daysCap: 'آخر ٧ أيام', weeksCap: 'آخر ٦ أسابيع', chartDays: 'الأيام', chartWeeks: 'الأسابيع',
      weekOf: (d) => 'أسبوع ' + d, noReadDay: 'لا قراءة',
      goalLine: (d) => 'الهدف اليومي: ' + d,
      setTitle: 'الإعدادات',
      grpReading: 'القراءة', grpData: 'البيانات', grpApp: 'التطبيق',
      themeRow: 'الوضع', themeNight: 'ليلي', themeDay: 'نهاري',
      goalCap: 'الهدف اليومي', goalUnit: (n) => ar(n, 'min'),
      goalDec: 'إنقاص الهدف', goalInc: 'زيادة الهدف',
      textSize: 'حجم نص المصحف', qsDec: 'تصغير النص', qsInc: 'تكبير النص',
      tajRow: 'تجويد ملوّن', tajOff: 'لا', tajOn: 'نعم',
      tajNote: 'تلوين تقريبي مُولَّد آليًّا، للاستئناس فقط: لا يُغني عن التلقّي.',
      tajFail: 'تعذّر تحميل بيانات التجويد',
      tajLegend: {
        m2: 'مدّ حركتان', m4: 'مدّ ٤–٥ حركات', m6: 'مدّ ٦ (لازم)',
        gh: 'غنّة وإدغام وإخفاء وإقلاب', ql: 'قلقلة', sl: 'لا يُنطق'
      },
      exportBtn: 'تصدير نسخة احتياطية',
      lastExport: (d) => 'آخر نسخة: ' + d, noExport: 'جلساتك وحالات السور في ملف واحد', exportOk: 'تم تصدير النسخة',
      importBtn: 'استيراد نسخة', importOk: 'تم الاستيراد', importBad: 'ملف غير صالح',
      importConfirm: (n, l, d) => 'استبدال بياناتك الحالية بهذه النسخة' + (d ? ' (' + d + ')' : '') + '؟\n' +
        (n ? arCount(n, 'session') : 'لا جلسات') + '، ' + (l ? arCount(l, 'surahL') : 'لا سور محفوظة'),
      resetBtn: 'إعادة تعيين البيانات', resetAct: 'مسح', resetSure: 'تأكيد',
      resetNote: 'يمسح الجلسات وحالات السور والعلامة والمراجعات. تبقى الإعدادات والجلسة الجارية.',
      resetConfirm: 'اضغط «تأكيد» لمسح كل شيء.',
      resetDone: 'أُعيد تعيين البيانات',
      updBtn: 'البحث عن تحديث',
      updChecking: 'جارٍ التحقق…', updReloading: 'تم التحديث، إعادة التشغيل…', updInstalling: 'وُجد إصدار جديد، جارٍ التثبيت…',
      updLatest: (v) => 'لديك أحدث إصدار (' + arNum(v) + ')',
      updFail: 'تعذّر التحديث، حاول لاحقًا', updOffline: 'أنت غير متصل بالإنترنت',
      updateReady: 'إصدار جديد جاهز', updateBtn: 'تحديث',
      versionRow: 'الإصدار',
      noStorage: 'التخزين غير متاح: لن تُحفظ بياناتك',
      attribution: 'نص المصحف: مشروع تنزيل (رواية حفص عن عاصم)، الخط: مجمع الملك فهد لطباعة المصحف الشريف',
      durS: (s) => arNum(s) + NBSP + 'ث',
      durHM: (h, m) => h > 0 ? arNum(h) + NBSP + 'س' + (m ? NBSP + arNum(m) + NBSP + 'د' : '') : arNum(m) + NBSP + 'د'
    },
    fr: {
      tabs: { home: 'Accueil', surahs: 'Sourates', settings: 'Réglages' },
      themeBtn: 'Changer de thème', langBtn: 'العربية', back: 'Retour',
      displayBtn: 'Affichage du texte',
      modes: { reader: 'Lire', session: 'Réciter' }, modeLbl: 'Lire ou réciter', reciteLong: 'Réciter de mémoire',
      ofGoal: (g) => 'sur ' + g + NBSP + 'min aujourd’hui',
      goalDone: 'Objectif du jour atteint ✓',
      sessionLbl: (d) => 'dont ' + d + ' cette séance',
      saved: (d) => 'Séance enregistrée · ' + d,
      tooShort: 'Séance trop courte, non enregistrée',
      staleRun: (d) => 'Le chrono tourne depuis ' + d + '. Combien as-tu vraiment lu' + NBSP + '?',
      keepSome: 'Saisir la durée', keepAll: 'Tout garder', discardRun: 'Ignorer',
      askMin: 'Minutes réellement lues' + NBSP + '?', discarded: 'Séance ignorée',
      start: 'Commencer', stop: 'Arrêter',
      recordingSR: 'Chrono démarré',
      chronoStart: 'Démarrer le chrono', pillLabel: 'Chrono en cours, touche pour arrêter',
      resumeCap: 'Reprendre la lecture',
      memoCap: 'Continuer à mémoriser', memoCount: (n) => n + ' ' + fr(n, 'sourate', 'sourates') + ' en cours',
      revCap: 'Réviser', revResumeCap: 'Reprendre la révision',
      startCap: 'Commencer à mémoriser', startSub: 'Choisis une sourate',
      ofN: (i, n) => i + ' sur ' + n,
      verseN: (v) => 'verset ' + v,
      undo: 'Annuler',
      surahsTitle: 'Sourates',
      surahsSub: (a, b) => a + ' ' + fr(a, 'mémorisée', 'mémorisées') + ' sur ' + b, ofMushaf: (p) => p + NBSP + '% du Mushaf',
      filters: { all: 'Toutes', p: 'En cours', l: 'Mémorisées' },
      sorts: { mushaf: 'Mushaf', length: 'Courtes', status: 'État' },
      sortLabel: 'Tri',
      searchPh: 'Nom ou numéro de sourate', clearSearch: 'Effacer la recherche',
      status: { l: 'mémorisée', p: 'en cours', none: 'à apprendre' },
      statusSeg: { l: 'Mémorisée', p: 'En cours', none: 'À apprendre' },
      statusLegend: 'Touche le cercle d’une sourate pour changer son état' + NBSP + ':',
      versesCount: (n) => n + NBSP + fr(n, 'verset', 'versets'),
      meccan: 'mecquoise', medinan: 'médinoise',
      statusBtn: (name, st) => 'État de la sourate ' + name + NBSP + ': ' + st,
      statusChanged: (name, st) => name + NBSP + ': ' + st,
      openSurah: (name) => 'Ouvrir la sourate ' + name,
      emptyCat: 'Aucune sourate ici pour l’instant. Dans «' + NBSP + 'Toutes' + NBSP + '», touche le cercle d’une sourate' + NBSP + ': une fois = en cours, deux fois = mémorisée.',
      noResults: 'Aucun résultat pour cette recherche',
      readerHint: 'Touche un verset pour y poser ton signet',
      bmSet: (name, v) => 'Signet' + NBSP + ': ' + name + ' · verset ' + v,
      bmHere: 'Ton signet est ici', bmRemove: 'Retirer', bmRemoved: 'Signet retiré',
      gotoLabel: 'Aller au verset', gotoPh: 'N°',
      gotoBm: (v) => 'Au signet · verset ' + v,
      nextSurah: 'Sourate suivante',
      statusRow: 'État de la sourate',
      poolCount: (n) => n + ' ' + fr(n, 'sourate mémorisée', 'sourates mémorisées'),
      passage: (a, b) => 'versets ' + a + '–' + b,
      revHint: 'Récite la suite de mémoire, puis révèle-la',
      revealNext: (n) => 'Révéler le verset ' + n,
      revDone: 'Révisée ✓', revDoneSR: 'Révision terminée',
      revealAll: 'Tout révéler', anotherSurah: 'Autre sourate', nextPassage: 'Passage suivant',
      restart: 'Recommencer', closeRev: 'Terminer',
      revReplaced: 'Révision précédente remplacée',
      maskedVerse: (n) => 'Verset ' + n + ' masqué, touche pour le révéler',
      streakCap: (n) => fr(n, 'jour', 'jours') + ' d’affilée', record: (n) => 'record' + NBSP + n,
      totalCap: 'de lecture au total',
      daysCap: '7 derniers jours', weeksCap: '6 dernières semaines', chartDays: 'Jours', chartWeeks: 'Semaines',
      weekOf: (d) => 'Semaine du ' + d, noReadDay: 'aucune lecture',
      goalLine: (d) => 'Objectif quotidien' + NBSP + ': ' + d,
      setTitle: 'Réglages',
      grpReading: 'Lecture', grpData: 'Données', grpApp: 'Application',
      themeRow: 'Mode', themeNight: 'Nuit', themeDay: 'Jour',
      goalCap: 'Objectif quotidien', goalUnit: () => 'min',
      goalDec: 'Diminuer l’objectif', goalInc: 'Augmenter l’objectif',
      textSize: 'Taille du texte', qsDec: 'Réduire le texte', qsInc: 'Agrandir le texte',
      tajRow: 'Tajwid coloré', tajOff: 'Non', tajOn: 'Oui',
      tajNote: 'Coloration automatique et indicative' + NBSP + ': elle ne remplace pas un enseignant.',
      tajFail: 'Impossible de charger le tajwid (hors ligne' + NBSP + '?)',
      tajLegend: {
        m2: 'Madd 2 temps', m4: 'Madd 4–5 temps', m6: 'Madd 6 (lāzim)',
        gh: 'Ghunna, idghām, ikhfāʾ, iqlāb', ql: 'Qalqala', sl: 'Non prononcé'
      },
      exportBtn: 'Exporter une sauvegarde',
      lastExport: (d) => 'Dernière' + NBSP + ': ' + d, noExport: 'Séances et états des sourates dans un fichier', exportOk: 'Sauvegarde exportée',
      importBtn: 'Importer une sauvegarde', importOk: 'Sauvegarde importée', importBad: 'Fichier invalide',
      importConfirm: (n, l, d) => 'Remplacer tes données actuelles par cette sauvegarde' + (d ? ' du ' + d : '') + NBSP + '?\n' +
        n + ' ' + fr(n, 'séance', 'séances') + ' · ' + l + ' ' + fr(l, 'sourate mémorisée', 'sourates mémorisées'),
      resetBtn: 'Réinitialiser les données', resetAct: 'Effacer', resetSure: 'Confirmer',
      resetNote: 'Efface séances, états des sourates, signet et révisions. Les réglages et la séance en cours restent.',
      resetConfirm: 'Touche «' + NBSP + 'Confirmer' + NBSP + '» pour tout effacer.',
      resetDone: 'Données réinitialisées',
      updBtn: 'Rechercher une mise à jour',
      updChecking: 'Vérification…', updReloading: 'Mise à jour installée · rechargement…', updInstalling: 'Nouvelle version trouvée, installation…',
      updLatest: (v) => 'Tu as déjà la dernière version (' + v + ')',
      updFail: 'Échec de la mise à jour, réessaie plus tard', updOffline: 'Tu es hors ligne',
      updateReady: 'Nouvelle version prête', updateBtn: 'Actualiser',
      versionRow: 'Version',
      noStorage: 'Stockage indisponible' + NBSP + ': tes données ne seront pas conservées',
      attribution: 'Texte du Mushaf' + NBSP + ': projet Tanzil (riwāya Ḥafṣ ʿan ʿĀṣim) · Police' + NBSP + ': Complexe du Roi Fahd (KFGQPC)',
      durS: (s) => s + NBSP + 's',
      durHM: (h, m) => h > 0 ? h + NBSP + 'h' + (m ? NBSP + m + NBSP + 'min' : '') : m + NBSP + 'min'
    }
  };

  // ── État ────────────────────────────────────────────────
  function defaultLang() {
    const l = (navigator.languages && navigator.languages[0]) || navigator.language || '';
    return /^ar\b/i.test(l) ? 'ar' : 'fr';
  }
  function freshState() {
    return {
      statuses: {},        // n -> 'l' (محفوظة) | 'p' (قيد الحفظ)
      sessions: [],        // { d: 'YYYY-MM-DD', t: epoch_ms, s: secondes }
      lastReviewed: {},    // n -> epoch_ms de la dernière révision terminée
      revCursor: {},       // n -> premier verset du prochain passage (longues sourates)
      bookmark: null,      // { surah, verse } signet de reprise
      best: 0,             // plus longue série atteinte
      goalMin: 20,
      quranScale: 1,       // facteur de taille du texte coranique (1 → 2)
      tajweed: false,      // coloration tajwid
      theme: 'night',
      lang: defaultLang(),
      tab: 'home',
      view: null,          // null (onglets) | 'reader' | 'session'
      runningSince: null,  // epoch_ms si une séance est en cours
      reader: null,        // { surah, verse } sourate ouverte (survit à une relance)
      rev: null,           // révision en cours, même si on en est sorti
      lastExport: 0
    };
  }

  let state = loadState();
  let QURAN = null;          // { bismillah, surahs: [{n,name,tr,fr,medinan,verses}] }
  let TAJ = null;            // { groups: [classe par règle], spans: {'s:v': [[a,b,r],…]} }
  let tajLoading = null;
  let filter = 'all';        // filtre de la liste des sourates
  let query = '';            // recherche dans la liste
  let sortMode = 'mushaf';   // mushaf | length | status
  let revSession = null;     // { surah, from, to, revealed: bool[], manual }
  let revDoneAt = 0;         // fin de révision : ignore le tap de trop juste après
  let recentDraws = [];
  let panelOpen = false;     // options d'affichage dépliées
  let readPos = null;        // position exacte du lecteur, au cas où l'on ne fait qu'essayer la récitation
  let chartMode = 'days';    // graphique de l'accueil : days | weeks
  let picked = null;         // barre touchée dans ce graphique
  let tabPos = {};           // position de défilement de chaque onglet
  let savedUntil = 0;        // affichage transitoire « séance enregistrée »
  let savedText = '';
  let tickId = null, lastTickDay = '', prevTodaySec = null;
  let resetArmed = false, resetArmedAt = 0, resetTimer = null, updTimer = null;
  let toastActs = [];
  let storageWarned = false;

  function loadState() {
    const base = freshState();
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const old = JSON.parse(raw);
        const s = Object.assign(base, old);
        // une donnée abîmée ne doit jamais empêcher l'app de démarrer
        for (const k of ['statuses', 'lastReviewed', 'revCursor']) if (!s[k] || typeof s[k] !== 'object') s[k] = {};
        if (!Array.isArray(s.sessions)) s.sessions = [];
        if (!STR[s.lang]) s.lang = defaultLang();
        if (!THEME_COLOR[s.theme]) s.theme = 'night';
        if (!(s.goalMin >= GOAL_MIN && s.goalMin <= GOAL_MAX)) s.goalMin = 20;
        if (!(s.quranScale >= 1 && s.quranScale <= 2)) s.quranScale = 1;
        if (TABS.indexOf(s.tab) === -1) s.tab = 'home';
        // jusqu'à la 1.3 le lecteur et la révision vivaient dans leur onglet
        if (!('view' in old)) s.view = old.tab === 'surahs' && s.reader ? 'reader' : old.tab === 'review' && s.rev ? 'session' : null;
        if (s.view === 'reader' && !s.reader) s.view = null;
        if (s.view === 'session' && !s.rev) s.view = null;
        if (!s.view) s.reader = null;
        return s;
      }
    } catch (e) { /* stockage indisponible : on reste en mémoire */ }
    return base;
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) {
      if (!storageWarned) { storageWarned = true; setTimeout(() => toast(t().noStorage, { duration: 8000 }), 0); }
    }
  }

  // ── Helpers ─────────────────────────────────────────────
  const $ = (sel) => document.querySelector(sel);
  const appEl = $('#app');
  const rootEl = $('#root'), topEl = $('#topbar'), bodyEl = $('#body'), tabbarEl = $('#tabbar');
  const layerEl = $('#layer'), layerTopEl = $('#layer-top'), panelEl = $('#panel'), textEl = $('#text'), dockEl = $('#dock');
  const slotEl = $('#toast-slot');
  const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  const t = () => STR[state.lang];
  const isAr = () => state.lang === 'ar';
  const arNum = (v) => String(v).replace(/[0-9]/g, (d) => AR_DIGITS[d]);
  const num = (v) => isAr() ? arNum(v) : String(v);
  const westNum = (s) => String(s).replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)));
  const surahOf = (n) => QURAN.surahs[n - 1];
  const surahLabel = (s) => (isAr() ? s.name : s.tr);
  /* « Ya-Sin · Ya-Sin » : le nom français n'est répété que s'il diffère de la translittération */
  const sameNames = (s) => norm(s.fr) === norm(s.tr);
  /* le point médian ressemble au zéro arabe « ٠ » : virgule arabe en arabe */
  const SEP = () => (isAr() ? '، ' : ' · ');
  const COLON = () => (isAr() ? ': ' : NBSP + ': ');

  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function norm(s) {
    return String(s).toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036F]/g, '')              // accents latins
      .replace(/[\u064B-\u0655\u0670\u0640]/g, '')                    // harakāt, hamza décomposée, tatwīl
      .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')               // hamzas → alif
      .replace(/\u0649/g, '\u064A').replace(/\u0629/g, '\u0647')      // ى→ي · ة→ه
      .replace(/['’ʻʿʾ\-\s]/g, '');
  }
  /* clé phonétique tolérante aux graphies françaises : nour, yassine, rahmane… */
  function fk(s) {
    return norm(s).replace(/ou/g, 'u').replace(/(.)\1+/g, '$1').replace(/e$/, '');
  }
  function trBase(s) {
    return fk(s.tr.replace(/^(A[lnrstdz]|Ash|Adh|Ath)[-’' ]/i, ''));
  }

  function pad2(n) { return String(n).padStart(2, '0'); }
  function dayKey(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function mondayOf(d) { const x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
  function nextMidnight(ms) { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime(); }

  function fmtClock(sec) {
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    const str = h > 0 ? h + ':' + pad2(m) + ':' + pad2(s) : m + ':' + pad2(s);
    return num(str);
  }
  /* un span par chiffre. Les chiffres arabes-indiens n'ont pas tous la même chasse : les deux
     des secondes sont en largeur fixe, sinon l'heure tremblerait à chaque tick */
  function clockHTML(sec) {
    const s = fmtClock(sec);
    return s.split('').map((c, i) => '<span' + (i > s.length - 3 ? ' class="s"' : '') + '>' + c + '</span>').join('');
  }
  /* chaque seconde, seuls les chiffres qui changent sont touchés */
  function setClock(el, sec) {
    if (!el) return;
    const s = fmtClock(sec);
    if (el.children.length !== s.length) { el.innerHTML = clockHTML(sec); return; }
    for (let i = 0; i < s.length; i++) if (el.children[i].textContent !== s[i]) el.children[i].textContent = s[i];
  }
  function setText(el, txt) { if (el && el.textContent !== txt) el.textContent = txt; }
  function fmtDur(sec) {
    if (!sec) return '—';
    if (sec < 60) return t().durS(sec);
    const tm = Math.floor(sec / 60);
    return t().durHM(Math.floor(tm / 60), tm % 60);
  }

  // ── Taille du texte coranique : échelle 1 → 10 (100 % → 200 %) ──
  const QS_LEVELS = 10;
  function qsLevel() {
    return Math.min(QS_LEVELS, Math.max(1, Math.round((state.quranScale - 1) * (QS_LEVELS - 1) + 1)));
  }
  function setQsLevel(lvl) {
    const l = Math.min(QS_LEVELS, Math.max(1, lvl));
    state.quranScale = Math.round((1 + (l - 1) / (QS_LEVELS - 1)) * 1000) / 1000;
  }
  function normalizeQuranScale() { setQsLevel(qsLevel()); }

  // ── Dates ───────────────────────────────────────────────
  const dLocale = () => (isAr() ? 'ar-u-nu-arab' : 'fr-FR');
  function dateLine() {
    const now = new Date();
    try {
      if (isAr()) {
        return { g: new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-arab',
          { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(now), h: '' };
      }
      const g = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(now);
      let h = '';
      try {
        h = new Intl.DateTimeFormat('fr-u-ca-islamic-umalqura',
          { day: 'numeric', month: 'long', year: 'numeric' }).format(now).replace(/\s?AH$/, NBSP + 'H');
      } catch (e) { /* calendrier non supporté */ }
      return { g: g.charAt(0).toUpperCase() + g.slice(1), h: h };
    } catch (e) {
      return { g: now.toLocaleDateString(isAr() ? 'ar' : 'fr-FR'), h: '' };
    }
  }
  function dateHTML() {
    const dl = dateLine();
    return esc(dl.g) + (dl.h ? ' · <span class="nowrap">' + esc(dl.h) + '</span>' : '');
  }
  function shortDate(d) {
    try {
      return new Intl.DateTimeFormat(dLocale(), { weekday: 'short', day: 'numeric', month: 'short' }).format(d);
    } catch (e) { return dayKey(d); }
  }
  function dayMonth(d) {
    try { return new Intl.DateTimeFormat(dLocale(), { day: 'numeric', month: 'long' }).format(d); }
    catch (e) { return dayKey(d); }
  }
  function barDay(d) {
    try {
      if (isAr()) return new Intl.DateTimeFormat('ar-u-nu-arab', { weekday: 'narrow' }).format(d);
      return new Intl.DateTimeFormat('fr-FR', { weekday: 'short' }).format(d).replace('.', '').slice(0, 2);
    } catch (e) { return ''; }
  }

  /* « 23/11 » : début de semaine sous une barre du graphique */
  function dayNum(d) {
    try { return new Intl.DateTimeFormat(dLocale(), { day: 'numeric', month: 'numeric' }).format(d); }
    catch (e) { return pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1); }
  }

  // ── Agrégats de lecture ─────────────────────────────────
  /* découpe [a, b[ en morceaux par jour local (gère minuit et l'heure d'été) */
  function splitByDay(a, b) {
    const out = [];
    let s = a;
    while (s < b) {
      const e = Math.min(nextMidnight(s), b);
      const sec = Math.floor((e - s) / 1000);
      if (sec > 0) out.push({ d: dayKey(new Date(s)), t: e, s: sec });
      s = e;
    }
    return out;
  }
  function dayTotals() {
    const m = {};
    for (const s of state.sessions) m[s.d] = (m[s.d] || 0) + s.s;
    return m;
  }
  /* totaux enregistrés + part de la session en cours, jour par jour */
  function liveTotals() {
    const m = dayTotals();
    if (state.runningSince) {
      for (const p of splitByDay(state.runningSince, Date.now())) m[p.d] = (m[p.d] || 0) + p.s;
    }
    return m;
  }
  function runningElapsed() {
    return state.runningSince ? Math.max(0, Math.floor((Date.now() - state.runningSince) / 1000)) : 0;
  }
  function todaySec(totals) { return totals[dayKey(new Date())] || 0; }
  function streakOf(totals) {
    let d = new Date(), n = 0;
    const todayActive = (totals[dayKey(d)] || 0) > 0 || !!state.runningSince;
    if (todayActive) n = 1;
    d = addDays(d, -1);
    if (!todayActive && !((totals[dayKey(d)] || 0) > 0)) return 0;
    while ((totals[dayKey(d)] || 0) > 0) { n++; d = addDays(d, -1); }
    return n;
  }
  function last7(totals) {
    const out = [];
    for (let i = 6; i >= 0; i--) {
      const d = addDays(new Date(), -i);
      out.push({ date: d, sec: totals[dayKey(d)] || 0 });
    }
    return out;
  }
  function weekTotals(totals, count) {
    const out = [];
    let start = mondayOf(new Date());
    for (let w = 0; w < count; w++) {
      let sec = 0;
      for (let i = 0; i < 7; i++) sec += totals[dayKey(addDays(start, i))] || 0;
      out.push({ start: new Date(start), sec });
      start = addDays(start, -7);
    }
    return out;
  }
  function learnedCount() {
    return Object.values(state.statuses).filter((s) => s === 'l').length;
  }

  // ── Tajwid ──────────────────────────────────────────────
  /* Annotations dérivées de cpfair/quran-tajweed (BSD), réalignées et
     vérifiées caractère par caractère sur notre texte Tanzil. */
  const TJ_GROUP = {
    ghunnah: 'gh', idghaam_ghunnah: 'gh', idghaam_no_ghunnah: 'sl',
    idghaam_mutajanisayn: 'gh', idghaam_mutaqaribayn: 'gh', idghaam_shafawi: 'gh',
    ikhfa: 'gh', ikhfa_shafawi: 'gh', iqlab: 'gh',
    madd_2: 'm2', madd_246: 'm4', madd_muttasil: 'm4', madd_munfasil: 'm4', madd_6: 'm6',
    qalqalah: 'ql', hamzat_wasl: 'sl', lam_shamsiyyah: 'sl', silent: 'sl'
  };

  function loadTajweed() {
    if (TAJ) return Promise.resolve(TAJ);
    if (tajLoading) return tajLoading;
    tajLoading = fetch('data/tajweed.json')
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then((d) => {
        TAJ = { groups: d.rules.map((r) => TJ_GROUP[r] || 'sl'), spans: d.spans };
        return TAJ;
      })
      .catch((e) => { tajLoading = null; throw e; });
    return tajLoading;
  }

  /* HTML d'un verset, coloré si le tajwid est actif et les données chargées */
  function verseHTML(surah, verseNum, text) {
    if (!state.tajweed || !TAJ) return esc(text);
    const ann = TAJ.spans[surah + ':' + verseNum];
    if (!ann) return esc(text);
    let out = '', pos = 0;
    for (const sp of ann) {
      if (sp[0] > pos) out += esc(text.slice(pos, sp[0]));
      out += '<i class="tj-' + TAJ.groups[sp[2]] + '">' + esc(text.slice(sp[0], sp[1])) + '</i>';
      pos = sp[1];
    }
    return out + esc(text.slice(pos));
  }
  function bismillahHTML() {
    // la basmala est le verset 1:1 : on réutilise ses annotations
    return verseHTML(1, 1, QURAN.bismillah);
  }
  /* la police du Mushaf dessine elle-même le médaillon : le chiffre suffit */
  const verseNumHTML = (n) => NBSP + '<span class="verse-num">' + arNum(n) + '</span>';

  // ── Icônes ──────────────────────────────────────────────
  const icon = (d, size, cls) => '<svg' + (cls ? ' class="' + cls + '"' : '') + ' width="' + size + '" height="' + size +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + d + '</svg>';
  const CHECK_SVG = '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true" focusable="false">' +
    '<path d="M2.5 6.2L5 8.7l4.5-5.4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"></path></svg>';
  const SUN_SVG = icon('<circle cx="12" cy="12" r="4.2"></circle><path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5 5l1.7 1.7M17.3 17.3L19 19M19 5l-1.7 1.7M6.7 17.3L5 19"></path>', 21);
  const MOON_SVG = icon('<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"></path>', 20);
  const CHEV_SVG = icon('<path d="M9 5l7 7-7 7"></path>', 18, 'chev');
  const BACK_SVG = icon('<path d="M9 5l7 7-7 7"></path>', 24, 'chev');
  const SORT_SVG = icon('<path d="M7 4v16M3.5 16.5 7 20l3.5-3.5M17 20V4M13.5 7.5 17 4l3.5 3.5"></path>', 15);
  const STOP_SVG = '<svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true" focusable="false"><rect x="1" y="1" width="10" height="10" rx="2" fill="currentColor"></rect></svg>';
  const TIMER_SVG = icon('<circle cx="12" cy="13.5" r="7.5"></circle><path d="M12 9.5v4l2.6 1.6M9.5 2.8h5"></path>', 22);
  const TAB_ICONS = {
    home: icon('<path d="M5 20v-7.5C5 8 8 5 12 5s7 3 7 7.5V20"></path><path d="M3 20h18"></path><path d="M12 5V3.5"></path>', 23),
    surahs: icon('<path d="M4 5.5C6.4 4 9.6 4 12 5.5c2.4-1.5 5.6-1.5 8 0v13c-2.4-1.5-5.6-1.5-8 0-2.4-1.5-5.6-1.5-8 0z"></path><path d="M12 5.5v13"></path>', 23),
    settings: icon('<path d="M4 7h8.8M17.2 7H20M4 12h2.8M11.2 12H20M4 17h9.8M18.2 17H20"></path><circle cx="15" cy="7" r="2.2"></circle><circle cx="9" cy="12" r="2.2"></circle><circle cx="16" cy="17" r="2.2"></circle>', 23)
  };

  // ── Accueil ─────────────────────────────────────────────
  /* L'arc fait un tour par minute, d'un cran par seconde. Il ne s'affiche que pendant une séance ;
     l'objectif du jour est la petite barre sous l'heure. */
  const RING_R = 117, RING_C = 2 * Math.PI * RING_R;
  function ringDash(today) {
    const s = today % 60 || (today > 0 ? 60 : 0);
    return (RING_C * s / 60).toFixed(2) + ' ' + RING_C.toFixed(2);
  }
  const goalWidth = (today) => Math.round(Math.min(1, today / (state.goalMin * 60)) * 1000) / 10 + '%';

  function ringLabel(today) {
    const run = runningElapsed();
    // une séance d'une minute au moins, et ce n'est pas la première du jour : on précise sa part
    if (run >= 60 && today - run >= 60) return { text: t().sessionLbl(fmtDur(run)), ok: false };
    if (!run && Date.now() < savedUntil) return { text: savedText, ok: true };
    if (today >= state.goalMin * 60) return { text: t().goalDone, ok: true };
    return { text: t().ofGoal(state.goalMin), ok: false };
  }

  function rowHTML(action, cap, main) {
    return '<button class="row" data-action="' + action + '"><span class="row-txt"><span class="cap">' + cap + '</span>' +
      '<span class="row-main">' + esc(main) + '</span></span>' + CHEV_SVG + '</button>';
  }
  const withStatus = (st) => QURAN.surahs.filter((s) => state.statuses[s.n] === st);
  const revPending = () => !!revSession && !revComplete();

  /* lire, mémoriser, réviser : chaque suite possible est à un tap */
  function homeRowsHTML() {
    const out = [];
    const bm = state.bookmark;
    if (bm && surahOf(bm.surah)) out.push(rowHTML('resume', t().resumeCap, surahLabel(surahOf(bm.surah)) + SEP() + t().verseN(bm.verse)));
    const prog = withStatus('p'), pool = revPool();
    if (prog.length) out.push(rowHTML('memorize', t().memoCap, prog.length < 3 ? prog.map(surahLabel).join(SEP()) : t().memoCount(prog.length)));
    if (revPending()) out.push(rowHTML('resume-rev', t().revResumeCap, surahLabel(surahOf(revSession.surah)) + SEP() + t().ofN(revDoneCount(), revSession.revealed.length)));
    else if (pool.length) out.push(rowHTML('draw', t().revCap, t().poolCount(pool.length)));
    if (!prog.length && !pool.length) out.push(rowHTML('go-surahs', t().startCap, t().startSub));
    return out.join('');
  }

  function homeHTML() {
    const totals = liveTotals();
    const today = todaySec(totals);
    const running = !!state.runningSince;
    const lbl = ringLabel(today);
    return '<section class="home' + (running ? ' running' : '') + '" id="home">' +
      '<h1 class="sr-only">' + t().tabs.home + '</h1>' +
      '<p class="home-date" id="home-date">' + dateHTML() + '</p>' +
      '<div class="home-run">' +
        '<p class="sr-only" id="today-sr"></p>' +
        '<div class="ring" data-action="toggle-run" aria-hidden="true">' +
          '<svg viewBox="0 0 240 240" focusable="false">' +
            '<circle class="ring-track" cx="120" cy="120" r="' + RING_R + '"></circle>' +
            '<circle class="ring-arc" id="ring-sec" cx="120" cy="120" r="' + RING_R + '" stroke-dasharray="' + ringDash(today) + '" transform="rotate(-90 120 120)"></circle>' +
          '</svg>' +
          '<div class="ring-in">' +
            '<span class="ring-time clk' + (today >= 3600 ? ' long' : '') + '" id="clock">' + clockHTML(today) + '</span>' +
            '<span class="goal" id="goal"><i></i></span>' +
            '<span class="ring-label" id="ring-label">' + esc(lbl.text) + '</span>' +
          '</div>' +
        '</div>' +
        '<button class="btn run-btn" id="run-btn" data-action="toggle-run"></button>' +
      '</div>' +
      homeRowsHTML() +
    '</section>' +
    '<section class="past" id="past"></section>';
  }

  /* met à jour l'accueil en place, sans rien recréer */
  function patchHome(totals) {
    const home = $('#home');
    if (!home) return;
    totals = totals || liveTotals();
    const today = todaySec(totals);
    const running = !!state.runningSince;
    home.classList.toggle('running', running);
    const clock = $('#clock');
    setClock(clock, today);
    clock.classList.toggle('long', today >= 3600);
    $('#ring-sec').setAttribute('stroke-dasharray', ringDash(today));
    const lbl = ringLabel(today), el = $('#ring-label');
    setText(el, lbl.text);
    el.classList.toggle('ok', lbl.ok);
    const goal = $('#goal'), w = goalWidth(today);
    if (goal.firstChild.style.width !== w) goal.firstChild.style.width = w;
    goal.classList.toggle('done', today >= state.goalMin * 60);
    const btn = $('#run-btn');
    btn.classList.toggle('quiet', running);
    if (btn.dataset.on !== String(running)) {
      btn.dataset.on = String(running);
      btn.innerHTML = (running ? STOP_SVG : '') + '<span>' + (running ? t().stop : t().start) + '</span>';
    }
    paintPast(totals);
    setText($('#today-sr'), t().durHM(0, Math.floor(today / 60)) + ' ' + t().ofGoal(state.goalMin));
  }

  // ── Progression : sous l'accueil, dans son prolongement ─
  const CHART_H = 92;
  /* 7 jours ou 6 semaines, du plus ancien au plus récent */
  function chartData(totals) {
    if (chartMode === 'weeks') {
      return weekTotals(totals, 6).reverse().map((w) => ({ sec: w.sec, lbl: dayNum(w.start), name: t().weekOf(dayMonth(w.start)) }));
    }
    return last7(totals).map((d) => ({ sec: d.sec, lbl: barDay(d.date), name: shortDate(d.date) }));
  }
  /* « 3 h 25 » ou « 25 min » : l'unité en petit */
  function figDur(sec) {
    const tm = Math.floor(sec / 60), h = Math.floor(tm / 60), m = tm % 60;
    const u = (x) => '<small>' + x + '</small>';
    if (isAr()) return h ? arNum(h) + u('س') + (m ? ' ' + arNum(m) + u('د') : '') : arNum(m) + u('د');
    return h ? h + u('h') + (m ? ' ' + pad2(m) : '') : m + u('min');
  }
  function pastHTML() {
    const weeks = chartMode === 'weeks';
    const bars = Array.from({ length: weeks ? 6 : 7 }, (_, i) =>
      '<button class="bar" data-action="pick-bar" data-i="' + i + '"><span class="bar-plot"><i></i></span><span class="bar-lbl"></span></button>');
    return '<div class="figs">' +
        '<p class="fig"><b id="fig-run"></b><span class="cap" id="fig-run-cap"></span></p>' +
        '<p class="fig"><b id="fig-sum"></b><span class="cap">' + t().totalCap + '</span></p>' +
      '</div>' +
      '<div class="sec-head"><h2 id="chart-lbl">' + (weeks ? t().weeksCap : t().daysCap) + '</h2>' +
        segHTML('chart-mode', [
          { v: 'days', label: t().chartDays, on: !weeks }, { v: 'weeks', label: t().chartWeeks, on: weeks }
        ], ' aria-labelledby="chart-lbl"') + '</div>' +
      '<p class="chart-val" id="chart-val"></p>' +
      '<div class="chart">' + bars.join('') + '<span class="chart-goal" id="chart-goal"></span></div>' +
      '<p class="cap chart-key' + (weeks ? ' off' : '') + '">' + t().goalLine(fmtDur(state.goalMin * 60)) + '</p>';
  }
  /* remplit la progression en place : appelée à chaque tick, elle ne travaille que si un chiffre affiché change */
  function paintPast(totals) {
    const box = $('#past');
    if (!box) return;
    const on = state.sessions.length > 0;              // rien à montrer avant la première séance
    if (on !== !!box.firstChild) { box.innerHTML = on ? pastHTML() : ''; box.dataset.key = ''; }
    if (!on) return;
    const sum = Object.values(totals).reduce((a, b) => a + b, 0), today = todaySec(totals);
    const key = [state.sessions.length, Math.floor(sum / 60), Math.floor(today / 60), chartMode, picked, dayKey(new Date())].join();
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    const run = streakOf(totals);
    setText($('#fig-run'), num(run));
    setText($('#fig-run-cap'), t().streakCap(run) + SEP() + t().record(Math.max(state.best, run)));
    $('#fig-sum').innerHTML = figDur(sum);
    const data = chartData(totals), goal = chartMode === 'days' ? state.goalMin * 60 : 0;
    const top = Math.max(goal, 60, ...data.map((d) => d.sec)) * 1.12;
    const p = picked === null ? null : data[picked];
    setText($('#chart-val'), p ? p.name + SEP() + (p.sec ? fmtDur(p.sec) : t().noReadDay) : fmtDur(data.reduce((a, d) => a + d.sec, 0)));
    $('#chart-goal').hidden = !goal;
    $('#chart-goal').style.top = (CHART_H - goal / top * CHART_H).toFixed(1) + 'px';
    box.querySelectorAll('.bar').forEach((b, i) => {
      const d = data[i];
      b.classList.toggle('now', i === data.length - 1);
      b.setAttribute('aria-pressed', String(picked === i));
      b.setAttribute('aria-label', d.name + COLON() + (d.sec ? fmtDur(d.sec) : t().noReadDay));
      b.querySelector('i').style.height = d.sec ? Math.max(3, d.sec / top * CHART_H).toFixed(1) + 'px' : '0';
      setText(b.lastChild, d.lbl);
    });
  }

  // ── Liste des sourates ──────────────────────────────────
  const dotHTML = (st) => '<span class="dot ' + (st || '') + '">' + (st === 'l' ? CHECK_SVG : '') + '</span>';

  function surahRowHTML(s) {
    const st = state.statuses[s.n] || '';
    const meta = (isAr() || sameNames(s) ? '' : esc(s.fr) + ' · ') + t().versesCount(s.verses.length);
    return '<div class="srow" data-row="' + s.n + '">' +
      '<div class="srow-n" data-action="open-surah" data-n="' + s.n + '" aria-hidden="true">' + num(s.n) + '</div>' +
      '<div class="srow-main" data-action="open-surah" data-n="' + s.n + '" role="button" tabindex="0" aria-label="' + esc(t().openSurah(surahLabel(s))) + '">' +
        '<span class="srow-name">' + esc(surahLabel(s)) + '</span>' +
        (isAr() ? '<span></span>' : '<span class="srow-ar" lang="ar" dir="rtl">' + esc(s.name) + '</span>') +
        '<span class="srow-meta">' + meta + '</span>' +
      '</div>' +
      '<button class="st" data-action="cycle" data-n="' + s.n + '" aria-label="' +
        esc(t().statusBtn(surahLabel(s), t().status[st || 'none'])) + '">' + dotHTML(st) + '</button>' +
    '</div>';
  }

  function qRank(s, fq) {
    let r = 3;
    for (const k of [fk(s.tr), trBase(s), fk(s.fr)]) {
      r = Math.min(r, k === fq ? 0 : k.startsWith(fq) ? 1 : k.includes(fq) ? 2 : 3);
    }
    return r;
  }

  function filteredSurahs() {
    let arr = QURAN.surahs.filter((s) => filter === 'all' || state.statuses[s.n] === filter);
    const raw = query.trim();
    const q = norm(raw);
    const qn = westNum(raw);
    const byNumber = /^\d+$/.test(qn);
    const fq = q ? fk(raw) : '';
    if (q) {
      arr = arr.filter((s) =>
        norm(s.name).includes(q) || norm(s.tr).includes(q) || norm(s.fr).includes(q) ||
        (fq && (fk(s.tr).includes(fq) || trBase(s).includes(fq) || fk(s.fr).includes(fq))) ||
        (byNumber && String(s.n).startsWith(qn)));
    }
    if (sortMode === 'length') {
      arr = arr.slice().sort((a, b) => a.verses.length - b.verses.length || a.n - b.n);
    } else if (sortMode === 'status') {
      const rank = { p: 0, l: 1, '': 2 };       // ce qu'on est en train d'apprendre d'abord
      arr = arr.slice().sort((a, b) =>
        rank[state.statuses[a.n] || ''] - rank[state.statuses[b.n] || ''] || a.n - b.n);
    }
    if (q && !byNumber) arr = arr.slice().sort((a, b) => qRank(a, fq) - qRank(b, fq));
    return arr;
  }

  function surahListHTML() {
    const rows = filteredSurahs();
    if (!rows.length) return '<p class="empty">' + (query.trim() ? t().noResults : t().emptyCat) + '</p>';
    return rows.map(surahRowHTML).join('');
  }
  function refreshList() { const l = $('#surah-list'); if (l) l.innerHTML = surahListHTML(); }
  const sortHTML = () => SORT_SVG + '<span>' + t().sorts[sortMode] + '</span>';
  const sortLabel = () => t().sortLabel + COLON() + t().sorts[sortMode];

  function surahsHTML() {
    const flt = ['all', 'p', 'l'].map((f) =>
      '<button class="flt' + (filter === f ? ' on' : '') + '" data-action="filter" data-f="' + f + '" aria-pressed="' + (filter === f) + '">' + t().filters[f] + '</button>'
    ).join('');
    const legend = Object.keys(state.statuses).length ? '' :
      '<div class="legend">' + t().statusLegend + '<div class="legend-keys">' +
        [['', 'none'], ['p', 'p'], ['l', 'l']].map((x) => '<span>' + dotHTML(x[0]) + t().status[x[1]] + '</span>').join('') +
      '</div></div>';
    return '<section>' +
      '<div class="scr-head"><h1 class="title">' + t().surahsTitle + '</h1>' +
        '<p class="sub" id="learned-sub"></p><div class="meter" id="learned-bar"><i></i></div></div>' +
      '<div class="search-wrap">' +
        '<input type="search" class="field" data-input="search" value="' + esc(query) + '" placeholder="' + esc(t().searchPh) + '" aria-label="' + esc(t().searchPh) + '" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="search">' +
        '<button class="search-clear" data-action="clear-search" aria-label="' + esc(t().clearSearch) + '"' + (query ? '' : ' hidden') + '><span aria-hidden="true">×</span></button>' +
      '</div>' +
      '<div class="filters">' + flt +
        '<button class="flt sort" data-action="sort-next" aria-label="' + esc(sortLabel()) + '">' + sortHTML() + '</button>' +
      '</div>' +
      legend +
      '<div id="surah-list">' + surahListHTML() + '</div>' +
    '</section>';
  }

  /* « 6 mémorisées sur 114 · 2 % du Mushaf » (part comptée en versets) et la barre correspondante */
  function paintLearned() {
    const sub = $('#learned-sub'), bar = $('#learned-bar');
    if (!sub) return;
    const count = (arr) => arr.reduce((a, s) => a + s.verses.length, 0);
    const part = count(withStatus('l')) / count(QURAN.surahs) * 100;
    setText(sub, t().surahsSub(learnedCount(), 114) + (part ? SEP() + t().ofMushaf(Math.max(1, Math.round(part))) : ''));
    bar.hidden = !part;
    bar.firstChild.style.width = part.toFixed(2) + '%';
  }

  // ── Texte coranique : parties communes à la lecture et à la récitation ──
  function surahHeadHTML(s, sub, after) {
    return '<header class="sh"><h1 class="sh-name" id="sh-name" lang="ar" dir="rtl" tabindex="-1">' + esc(s.name) + '</h1>' +
      '<p class="sh-sub">' + sub + '</p>' + after + '</header>';
  }
  const frNames = (s) => esc(s.tr) + (sameNames(s) ? '' : ' · ' + esc(s.fr));
  const bismHTML = (s) => (s.n !== 1 && s.n !== 9 ? '<p class="bism" lang="ar" dir="rtl">' + bismillahHTML() + '</p>' : '');

  // ── Lire ────────────────────────────────────────────────
  function readerHTML() {
    const s = surahOf(state.reader.surah);
    const bm = state.bookmark;
    const st = state.statuses[s.n] || 'none';
    const segs = s.verses.map((v, i) => {
      const n = i + 1;
      const marked = bm && bm.surah === s.n && bm.verse === n;
      return '<span class="verse-seg' + (marked ? ' bookmarked' : '') + '" data-action="mark-verse" data-v="' + n + '" role="button" tabindex="0"' +
        (marked ? ' aria-current="true"' : '') + '>' + verseHTML(s.n, n, v) + verseNumHTML(n) + '</span>';
    }).join(' ');
    const next = s.n < 114 ? surahOf(s.n + 1) : null;
    const facts = t().versesCount(s.verses.length) + SEP() + (s.medinan ? t().medinan : t().meccan);
    return '<section>' +
      surahHeadHTML(s, (isAr() ? '' : frNames(s) + ' · ') + '<span class="nowrap">' + facts + '</span>', '<div class="sh-slot" id="bm-slot">' + bmSlotHTML(s.n) + '</div>') +
      bismHTML(s) +
      '<p class="reader-text" lang="ar" dir="rtl">' + segs + '</p>' +
      '<div class="reader-end">' +
        '<span class="cap" id="st-lbl">' + t().statusRow + '</span>' +
        segHTML('set-status', ['none', 'p', 'l'].map((v) => ({ v: v, label: t().statusSeg[v], on: st === v })), ' aria-labelledby="st-lbl"', 'wide') +
        '<button class="btn" data-action="recite">' + t().reciteLong + '</button>' +
        (next ? '<button class="btn quiet" data-action="open-surah" data-n="' + next.n + '"><span>' +
          t().nextSurah + SEP() + esc(surahLabel(next)) + '</span></button>' : '') +
      '</div>' +
    '</section>';
  }
  /* sous le titre : aller au signet s'il est dans cette sourate, sinon expliquer comment en poser un */
  function bmSlotHTML(n) {
    const bm = state.bookmark;
    if (bm && bm.surah === n) return '<button class="link" data-action="goto-bookmark">' + esc(t().gotoBm(bm.verse)) + '</button>';
    return bm ? '' : t().readerHint;
  }
  /* déplace le signet à l'écran (lecteur ouvert) sans recréer le texte */
  function paintBookmark() {
    if (state.view !== 'reader') return;
    const n = state.reader.surah, bm = state.bookmark;
    textEl.querySelectorAll('.verse-seg.bookmarked').forEach((x) => { x.classList.remove('bookmarked'); x.removeAttribute('aria-current'); });
    const seg = bm && bm.surah === n ? verseEl(bm.verse) : null;
    if (seg) { seg.classList.add('bookmarked'); seg.setAttribute('aria-current', 'true'); }
    const slot = $('#bm-slot');
    if (slot) slot.innerHTML = bmSlotHTML(n);
  }

  // ── Position dans le texte ──────────────────────────────
  const verseEl = (v) => textEl.querySelector('.reader-text [data-v="' + v + '"]');
  const textTop = () => textEl.getBoundingClientRect().top;

  function scrollToVerse(v, flash) {
    const seg = verseEl(v);
    if (!seg) return;
    const r = seg.getClientRects()[0] || seg.getBoundingClientRect();
    textEl.scrollTop += r.top - textTop() - (flash ? 56 : 8);
    if (flash) {
      seg.classList.remove('flash');
      void seg.offsetWidth;
      seg.classList.add('flash');
    }
  }
  /* verset lu en haut de l'écran. Les versets s'enchaînent sur une même ligne : si un
     verset commence sur la première ligne visible, c'est lui (et non la fin du précédent) qui compte. */
  function currentVerse() {
    const top = textTop() + 6;
    const segs = textEl.querySelectorAll('.reader-text .verse-seg');
    for (let i = 0; i < segs.length; i++) {
      const rs = segs[i].getClientRects();
      let vis = null;
      for (const r of rs) if (r.bottom > top + 4) { vis = r; break; }
      if (!vis) continue;
      if (Math.abs(rs[0].top - vis.top) < 4) return Number(segs[i].dataset.v);
      const nx = segs[i + 1] && segs[i + 1].getClientRects()[0];
      if (nx && Math.abs(nx.top - vis.top) < 4) return Number(segs[i + 1].dataset.v);
      return Number(segs[i].dataset.v);
    }
    return segs.length ? Number(segs[0].dataset.v) : 1;
  }
  /* garde le même passage sous les yeux pendant que le texte change de taille ou de forme */
  function keepPlace(change) {
    const seg = state.view && textEl.scrollTop > 0 ? verseEl(currentVerse()) : null;
    const top = textTop();
    let f = 0;
    if (seg) { const r = seg.getBoundingClientRect(); f = (top - r.top) / r.height; }
    const v = seg ? seg.dataset.v : null;
    const y = textEl.scrollTop;
    change();
    const now = v && verseEl(v);
    if (!now) { textEl.scrollTop = y; return; }
    const r = now.getBoundingClientRect();
    textEl.scrollTop += r.top + f * r.height - textTop();
  }
  let trackTimer = null, viewVerse = 1;      // verset lu, tenu à jour pour survivre à une rotation
  function trackText() {
    layerTopEl.classList.toggle('scrolled', textEl.scrollTop > 4);
    if (!state.view) return;
    clearTimeout(trackTimer);
    trackTimer = setTimeout(() => {
      if (!state.view) return;
      viewVerse = currentVerse();
      if (state.view === 'reader') { state.reader.verse = viewVerse; save(); }
    }, 300);
  }

  // ── Réciter de mémoire ──────────────────────────────────
  const revPool = () => withStatus('l').map((s) => s.n);

  function makeSession(n, from, manual) {
    const len = surahOf(n).verses.length;
    let a = 1, b = len;
    if (len > LONG_SURAH) {
      a = Math.min(Math.max(1, from || 1), len);
      if (len - a < 5) a = Math.max(1, len - PASSAGE + 1);   // jamais de passage minuscule en fin de sourate
      b = Math.min(len, a + PASSAGE - 1);
      if (len - b < 6) b = len;          // pas de minuscule reste en fin de sourate
    }
    return { surah: n, from: a, to: b, revealed: firstOnly(b - a + 1), manual: !!manual };
  }
  const firstOnly = (len) => Array.from({ length: len }, (_, i) => i === 0);
  function persistRev() {
    state.rev = revSession ? {
      surah: revSession.surah, from: revSession.from, to: revSession.to, manual: revSession.manual,
      revealed: revSession.revealed.map((b) => (b ? 1 : 0)).join('')
    } : null;
    save();
  }
  function restoreRev() {
    const r = state.rev;
    revSession = null;
    const s = r && surahOf(r.surah);
    if (!s || !(r.from >= 1 && r.to <= s.verses.length && r.from <= r.to) || typeof r.revealed !== 'string' ||
        r.revealed.length !== r.to - r.from + 1 || (!r.manual && state.statuses[r.surah] !== 'l')) {
      state.rev = null;
      if (state.view === 'session') state.view = state.reader ? 'reader' : null;
      return;
    }
    revSession = { surah: r.surah, from: r.from, to: r.to, manual: !!r.manual, revealed: r.revealed.split('').map((c) => c === '1') };
  }
  const revDoneCount = () => revSession.revealed.filter(Boolean).length;
  const revComplete = () => revSession.revealed.every(Boolean);
  /* premier verset encore masqué, ou 0 */
  const nextMasked = () => { const i = revSession.revealed.indexOf(false); return i < 0 ? 0 : revSession.from + i; };
  const revPartial = () => !(revSession.from === 1 && revSession.to === surahOf(revSession.surah).verses.length);

  /* fin d'un passage ou d'une sourate : on enregistre la révision et on avance le curseur */
  function completeRev() {
    const n = revSession.surah, len = surahOf(n).verses.length;
    state.lastReviewed[n] = Date.now();
    if (len > LONG_SURAH) state.revCursor[n] = revSession.to >= len ? 1 : revSession.to + 1;
    revDoneAt = Date.now();
    announce(t().revDoneSR);
  }

  /* masque qui garde la largeur réelle du texte : aucun décalage à la révélation */
  function maskedSegHTML(n, v, isNext) {
    return '<span class="verse-seg masked' + (isNext ? ' next' : '') + '" data-action="reveal-verse" data-v="' + n + '" role="button" tabindex="0" aria-label="' +
      esc(t().maskedVerse(n)) + '"><span class="mask" aria-hidden="true">' + esc(v) + '</span>' + verseNumHTML(n) + '</span>';
  }
  function sessionHTML() {
    const s = surahOf(revSession.surah);
    const segs = [];
    const nx = nextMasked();
    for (let n = revSession.from; n <= revSession.to; n++) {
      const v = s.verses[n - 1];
      segs.push(revSession.revealed[n - revSession.from]
        ? '<span class="verse-seg" data-v="' + n + '">' + verseHTML(s.n, n, v) + verseNumHTML(n) + '</span>'
        : maskedSegHTML(n, v, n === nx));
    }
    const sub = [isAr() ? '' : frNames(s), revPartial() ? t().passage(revSession.from, revSession.to) : isAr() ? t().versesCount(s.verses.length) : ''];
    return '<section>' +
      surahHeadHTML(s, sub.filter(Boolean).join(' · '), '<p class="sh-slot' + (revDoneCount() > 1 ? ' off' : '') + '" id="rev-hint">' + t().revHint + '</p>') +
      (revSession.from === 1 ? bismHTML(s) : '') +
      '<p class="reader-text" lang="ar" dir="rtl">' + segs.join(' ') + '</p>' +
    '</section>';
  }

  /* pied de la récitation : une action principale sous le pouce, deux secondaires en dessous.
     Mis à jour en place tant que ses boutons sont les mêmes : le focus et VoiceOver y restent. */
  function renderDock() {
    dockEl.hidden = state.view !== 'session';
    if (dockEl.hidden) return;
    const s = surahOf(revSession.surah);
    const canDraw = !revSession.manual && revPool().some((n) => n !== s.n);
    const done = revComplete(), count = revDoneCount(), total = revSession.revealed.length;
    let main, left, right;
    if (done) {
      const more = s.verses.length > LONG_SURAH && revSession.to < s.verses.length;
      main = more ? ['next-passage', t().nextPassage] : canDraw ? ['draw', t().anotherSurah] : ['close-rev', t().closeRev];
      left = ['restart-rev', t().restart];
      right = main[0] === 'close-rev' ? null : ['close-rev', t().closeRev];
    } else {
      main = ['reveal-next', t().revealNext(nextMasked())];
      left = ['reveal-all', t().revealAll];
      right = canDraw ? ['draw', t().anotherSurah] : count > 1 ? ['restart-rev', t().restart] : null;
    }
    const shape = [main[0], left[0], right && right[0], state.lang].join(' ');
    if (dockEl.dataset.shape !== shape) {
      const link = (b) => (b ? '<button class="link" data-action="' + b[0] + '">' + b[1] + '</button>' : '<span></span>');
      dockEl.dataset.shape = shape;
      dockEl.innerHTML = '<div class="prog"><i></i></div><button class="btn" data-action="' + main[0] + '"></button>' +
        '<div class="dock-more">' + link(left) + '<span class="dock-count"></span>' + link(right) + '</div>';
    }
    const prog = $('.prog'), c = $('.dock-count');
    prog.classList.toggle('done', done);
    prog.firstChild.style.width = (count / total * 100).toFixed(1) + '%';
    setText($('.dock .btn'), main[1]);
    c.classList.toggle('ok', done);
    setText(c, done ? t().revDone : num(count) + ' / ' + num(total));
  }

  /* Tirage pondéré : plus une sourate n'a pas été révisée depuis longtemps,
     plus elle a de chances de sortir (jamais révisée = prioritaire). */
  function drawSurah() {
    const pool = revPool();
    if (!pool.length) return false;
    let candidates = pool;
    const avoid = recentDraws.concat(revSession ? [revSession.surah] : []);
    if (pool.length > avoid.length) candidates = pool.filter((n) => avoid.indexOf(n) === -1);
    else if (revSession && pool.length > 1) candidates = pool.filter((n) => n !== revSession.surah);
    const now = Date.now();
    const weights = candidates.map((n) => Math.max(0.5, (now - (state.lastReviewed[n] || 0)) / 3600000));
    let r = Math.random() * weights.reduce((a, b) => a + b, 0);
    let next = candidates[candidates.length - 1];
    for (let i = 0; i < candidates.length; i++) {
      r -= weights[i];
      if (r <= 0) { next = candidates[i]; break; }
    }
    recentDraws = recentDraws.concat(next).slice(-2);
    revSession = makeSession(next, state.revCursor[next] || 1, false);
    return true;
  }

  /* une révision entamée n'est jamais perdue : la remplacer propose de l'annuler */
  function offerUndoRev(prev) {
    if (!prev || prev.revealed.every(Boolean) || prev.revealed.filter(Boolean).length < 2) return;
    toast(t().revReplaced, { duration: 7000, actions: [{ label: t().undo, fn: () => {
      revSession = prev;
      persistRev();
      if (state.view === 'session') enterSession(true);
    } }] });
  }
  /* affiche la récitation en cours : depuis le haut, ou au premier verset encore masqué */
  function enterSession(atMasked) {
    state.view = 'session';
    panelOpen = false;
    viewVerse = revSession.from;
    persistRev();
    showText(() => { if (atMasked) revPosition(); else textEl.scrollTop = 0; });
  }
  function revPosition() {
    const m = nextMasked() && verseEl(nextMasked());
    if (!m) { textEl.scrollTop = 0; return; }
    const h = textEl.clientHeight;
    const y = textEl.scrollTop + m.getClientRects()[0].top - textTop() - h * 0.35;
    textEl.scrollTop = y < h * 0.25 ? 0 : y;       // encore tout en haut : le titre reste entier
  }

  function unmask(seg, s) {
    const v = Number(seg.dataset.v);
    seg.classList.remove('masked', 'next');
    ['data-action', 'role', 'tabindex', 'aria-label'].forEach((a) => seg.removeAttribute(a));
    seg.innerHTML = verseHTML(s.n, v, s.verses[v - 1]) + verseNumHTML(v);
  }
  function revealVerse(v) {
    const seg = verseEl(v);
    if (!revSession || !seg || !seg.classList.contains('masked')) return;
    revSession.revealed[v - revSession.from] = true;
    unmask(seg, surahOf(revSession.surah));
    const nx = nextMasked();
    const old = textEl.querySelector('.verse-seg.next');
    if (old) old.classList.remove('next');
    if (nx) verseEl(nx).classList.add('next'); else completeRev();
    persistRev();
    const hint = $('#rev-hint');
    if (hint) hint.classList.add('off');
    renderDock();
    revealScroll(seg, nx ? verseEl(nx) : null);
  }
  /* garde à l'écran le verset révélé et le début du suivant, sans défiler à chaque tap */
  function revealScroll(cur, next) {
    const box = textEl.getBoundingClientRect();
    const first = cur.getClientRects()[0], rs = cur.getClientRects();
    const goal = next ? next.getClientRects()[0] : rs[rs.length - 1];
    let d = 0;
    if (first.top < box.top) d = first.top - box.top - 12;
    else if (goal.bottom > box.bottom - 12) d = Math.min(goal.bottom - box.bottom + box.height * 0.35, first.top - box.top - 12);
    if (Math.abs(d) > 1) textEl.scrollBy({ top: d, behavior: reducedMotion() ? 'auto' : 'smooth' });
  }

  // ── Réglages et options d'affichage ─────────────────────
  function segHTML(action, options, label, cls) {
    return '<div class="seg' + (cls ? ' ' + cls : '') + '" role="group"' + label + '>' + options.map((o) =>
      '<button class="seg-btn' + (o.on ? ' on' : '') + '" data-action="' + action + '" data-v="' + o.v + '" aria-pressed="' + !!o.on + '">' + esc(o.label) + '</button>'
    ).join('') + '</div>';
  }
  /* bascule un choix sans recréer la ligne */
  function pressSeg(btn) {
    btn.parentNode.querySelectorAll('.seg-btn').forEach((b) => {
      b.classList.toggle('on', b === btn);
      b.setAttribute('aria-pressed', String(b === btn));
    });
  }
  function stepperHTML(dec, inc, decLabel, incLabel, id, valHTML) {
    return '<div class="stepper">' +
      '<button class="step-btn" data-action="' + dec + '" aria-label="' + esc(decLabel) + '"><span aria-hidden="true">−</span></button>' +
      '<span class="step-val" id="' + id + '">' + valHTML + '</span>' +
      '<button class="step-btn" data-action="' + inc + '" aria-label="' + esc(incLabel) + '"><span aria-hidden="true">+</span></button>' +
    '</div>';
  }
  const goalValHTML = () => num(state.goalMin) + '<small>' + t().goalUnit(state.goalMin) + '</small>';
  const qsValHTML = () => num(qsLevel()) + '<small>/ ' + num(QS_LEVELS) + '</small>';
  const setRow = (label, ctrl, id) => '<div class="set-row"><span class="set-label"' + (id ? ' id="' + id + '"' : '') + '>' + label + '</span>' + ctrl + '</div>';

  /* bouton « Aa » de la sourate : tout ce qui touche à l'affichage du texte, sous les yeux de qui lit */
  function panelHTML() {
    return setRow(t().textSize, stepperHTML('qs-dec', 'qs-inc', t().qsDec, t().qsInc, 'qs-val', qsValHTML())) +
      setRow(t().themeRow, segHTML('set-theme', [
        { v: 'night', label: t().themeNight, on: state.theme === 'night' }, { v: 'cream', label: t().themeDay, on: state.theme === 'cream' }
      ], ' aria-labelledby="lbl-theme"'), 'lbl-theme') +
      setRow(t().tajRow, segHTML('set-taj', [
        { v: 'off', label: t().tajOff, on: !state.tajweed }, { v: 'on', label: t().tajOn, on: state.tajweed }
      ], ' aria-labelledby="lbl-taj"'), 'lbl-taj') +
      (state.tajweed ? '<div class="tj-legend">' + ['m2', 'm4', 'm6', 'gh', 'ql', 'sl'].map((g) =>
        '<span class="tj-key"><i class="tj-dot tj-' + g + '"></i>' + esc(t().tajLegend[g]) + '</span>').join('') +
        '<p class="set-note">' + t().tajNote + '</p></div>' : '') +
      (state.view === 'reader' ? '<div class="set-row"><label class="set-label" for="goto">' + t().gotoLabel + '</label>' +
        '<input class="field num" id="goto" type="text" inputmode="numeric" enterkeyhint="go" data-input="goto-verse" placeholder="' + esc(t().gotoPh) + '" autocomplete="off"></div>' : '');
  }

  function settingsHTML() {
    const act = (action, label, note) => '<button class="set-row" data-action="' + action + '"><span class="set-label">' + label +
      (note ? '<span class="set-note">' + esc(note) + '</span>' : '') + '</span>' + CHEV_SVG + '</button>';
    const sec = (title, rows) => '<section class="set-sec"><h2>' + title + '</h2>' + rows + '</section>';
    return '<section>' +
      '<div class="scr-head"><h1 class="title">' + t().setTitle + '</h1></div>' +
      sec(t().grpReading, setRow(t().goalCap, stepperHTML('goal-dec', 'goal-inc', t().goalDec, t().goalInc, 'goal-val', goalValHTML()))) +
      sec(t().grpData,
        act('export-data', t().exportBtn, state.lastExport ? t().lastExport(dayMonth(new Date(state.lastExport))) : t().noExport) +
        act('import-data', t().importBtn, '') +
        '<div class="set-row"><span class="set-label">' + t().resetBtn + '<span class="set-note" id="reset-note">' + t().resetNote + '</span></span>' +
          '<button class="link danger" data-action="reset-data">' + t().resetAct + '</button></div>') +
      sec(t().grpApp,
        act('check-update', t().updBtn, '') +
        '<p class="upd-status" id="upd-status" role="status" aria-live="polite"></p>' +
        '<div class="set-row"><span class="set-label">' + t().versionRow + '</span><span class="set-value">' + num(APP_VERSION) + '</span></div>') +
      '<input type="file" id="import-file" class="file" accept="application/json,.json" tabindex="-1" aria-hidden="true">' +
      '<p class="attribution">' + t().attribution + '</p>' +
    '</section>';
  }

  // ── Export / import / réinitialisation ──────────────────
  function downloadJson(json, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  function exportDone() {
    state.lastExport = Date.now();
    save();
    toast(t().exportOk);
    if (!state.view && state.tab === 'settings') rerenderRoot();
  }
  function exportData() {
    const live = state.runningSince ? splitByDay(state.runningSince, Date.now()) : [];
    const payload = Object.assign(
      { _app: 'wird', _version: APP_VERSION, _exported: new Date().toISOString() },
      state, { runningSince: null, tab: 'home', view: null, reader: null, rev: null, sessions: state.sessions.concat(live) });
    const json = JSON.stringify(payload, null, 2);
    const name = 'wird-' + dayKey(new Date()) + '.json';
    let file = null;
    try { file = new File([json], name, { type: 'application/json' }); } catch (e) { /* ancien WebKit */ }
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: name })
        .then(exportDone)
        .catch((e) => { if (e && e.name === 'NotAllowedError') { downloadJson(json, name); exportDone(); } });
      return;
    }
    downloadJson(json, name);
    exportDone();
  }

  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  /* lit une sauvegarde sans rien supposer de son contenu ; null si ce n'en est pas une */
  function parseBackup(txt) {
    let obj;
    try { obj = JSON.parse(txt); } catch (e) { return null; }
    if (!obj || typeof obj !== 'object' || obj._app !== 'wird' ||
        typeof obj.statuses !== 'object' || !obj.statuses || !Array.isArray(obj.sessions)) return null;
    const verses = (n) => surahOf(n).verses.length;
    const perSurah = (src, ok) => {
      const out = {};
      if (src && typeof src === 'object') {
        for (const k of Object.keys(src)) {
          const n = Number(k);
          if (Number.isInteger(n) && n >= 1 && n <= 114 && ok(src[k], n)) out[n] = src[k];
        }
      }
      return out;
    };
    const bm = obj.bookmark, bs = bm && Number(bm.surah);
    const exp = typeof obj._exported === 'string' ? new Date(obj._exported) : null;
    return {
      when: exp && !isNaN(exp) ? dayMonth(exp) : '',
      data: {
        statuses: perSurah(obj.statuses, (v) => v === 'l' || v === 'p'),
        sessions: obj.sessions
          .filter((s) => s && DATE_RE.test(s.d) && dayKey(new Date(s.d + 'T12:00:00')) === s.d && Number(s.s) >= 1 && Number(s.s) <= 86400)
          .map((s) => ({ d: s.d, t: Number(s.t) || 0, s: Math.floor(Number(s.s)) })),
        lastReviewed: perSurah(obj.lastReviewed, (v) => typeof v === 'number' && v > 0),
        revCursor: perSurah(obj.revCursor, (v, n) => Number.isInteger(v) && v >= 1 && v <= verses(n)),
        bookmark: Number.isInteger(bs) && bs >= 1 && bs <= 114
          ? { surah: bs, verse: Math.min(verses(bs), Math.max(1, Math.floor(Number(bm.verse)) || 1)) } : null,
        best: Math.max(0, Math.floor(Number(obj.best)) || 0)
      },
      prefs: {
        goalMin: Number(obj.goalMin) ? Math.min(GOAL_MAX, Math.max(GOAL_MIN, Math.round(Number(obj.goalMin) / GOAL_STEP) * GOAL_STEP)) : undefined,
        quranScale: Number(obj.quranScale) || undefined,
        tajweed: typeof obj.tajweed === 'boolean' ? obj.tajweed : undefined,
        theme: obj.theme === 'cream' || obj.theme === 'night' ? obj.theme : undefined,
        lang: obj.lang === 'fr' || obj.lang === 'ar' ? obj.lang : undefined
      }
    };
  }
  function importData(fileObj) {
    fileObj.text().then((txt) => {
      const b = parseBackup(txt);
      if (!b) { toast(t().importBad); return; }
      const nL = Object.values(b.data.statuses).filter((x) => x === 'l').length;
      if (!window.confirm(t().importConfirm(b.data.sessions.length, nL, b.when))) return;
      const backup = JSON.stringify(state);
      const keep = { goalMin: state.goalMin, quranScale: state.quranScale, tajweed: state.tajweed, theme: state.theme, lang: state.lang,
        lastExport: state.lastExport, runningSince: state.runningSince };
      for (const k of Object.keys(b.prefs)) if (b.prefs[k] !== undefined) keep[k] = b.prefs[k];
      replaceState(Object.assign(freshState(), b.data, keep, { tab: 'settings' }));
      if (state.tajweed && !TAJ) loadTajweed().catch(() => {});
      toast(t().importOk, { actions: [{ label: t().undo, fn: () => restoreBackup(backup) }], duration: 8000 });
    }).catch(() => toast(t().importBad));
  }
  function replaceState(next) {
    state = next;
    normalizeQuranScale();
    panelOpen = false; readPos = null; picked = null; tabPos = {};
    restoreRev();
    save();
    render();
    bodyEl.scrollTop = 0;
    tick();
  }
  function restoreBackup(json) {
    try { replaceState(Object.assign(freshState(), JSON.parse(json), { tab: state.tab, view: null, reader: null })); } catch (e) { /* ignore */ }
  }

  function resetData(btn) {
    const note = $('#reset-note');
    if (!resetArmed) {
      resetArmed = true;
      resetArmedAt = Date.now();
      btn.textContent = t().resetSure;
      // la note garde sa hauteur : le bouton ne bouge pas sous le doigt
      note.style.minHeight = note.getBoundingClientRect().height + 'px';
      note.textContent = t().resetConfirm;
      note.classList.add('warn');
      announce(t().resetConfirm);
      clearTimeout(resetTimer);
      resetTimer = setTimeout(disarmReset, 5000);
      return;
    }
    if (Date.now() - resetArmedAt < 700) return;   // double-tap accidentel : on attend un vrai second geste
    disarmReset();
    const backup = JSON.stringify(state);
    replaceState(Object.assign(freshState(), {
      theme: state.theme, lang: state.lang, goalMin: state.goalMin, quranScale: state.quranScale,
      tajweed: state.tajweed, lastExport: state.lastExport, runningSince: state.runningSince, tab: 'settings'
    }));
    toast(t().resetDone, { actions: [{ label: t().undo, fn: () => restoreBackup(backup) }], duration: 8000 });
  }
  function disarmReset() {
    resetArmed = false;
    clearTimeout(resetTimer);
    const btn = $('[data-action="reset-data"]'), note = $('#reset-note');
    if (btn) btn.textContent = t().resetAct;
    if (note) { note.textContent = t().resetNote; note.classList.remove('warn'); note.style.minHeight = ''; }
  }

  // ── Mise à jour de l'app ────────────────────────────────
  function setUpdStatus(msg) {
    const el = $('#upd-status');
    if (el) el.textContent = msg;
  }

  function checkUpdate() {
    if (!navigator.onLine) { setUpdStatus(t().updOffline); return; }
    setUpdStatus(t().updChecking);
    if (!('serviceWorker' in navigator)) { location.reload(); return; }
    navigator.serviceWorker.getRegistration().then((reg) => {
      const p = reg ? reg.update().catch(() => {}) : Promise.resolve();
      return p.then(() => {
        const ctrl = navigator.serviceWorker.controller;
        if (!ctrl) { location.reload(); return; }
        // un nouveau service worker a été trouvé : il s'installera et le bandeau le signalera
        if (reg && (reg.installing || reg.waiting)) {
          setUpdStatus(t().updInstalling);
          navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
          return;
        }
        ctrl.postMessage({ type: 'REFRESH_SHELL' });
        clearTimeout(updTimer);
        updTimer = setTimeout(() => setUpdStatus(t().updFail), 25000);
      });
    }).catch(() => setUpdStatus(t().updFail));
  }

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', (e) => {
      if (!e.data || e.data.type !== 'SHELL_REFRESHED') return;
      clearTimeout(updTimer);
      if (e.data.ok && e.data.changed) {
        setUpdStatus(t().updReloading);
        setTimeout(() => location.reload(), 600);
      } else if (e.data.ok) {
        setUpdStatus(t().updLatest(APP_VERSION));
      } else {
        setUpdStatus(t().updFail);
      }
    });
  }

  // ── Message ponctuel ────────────────────────────────────
  function toast(msg, opts) {
    opts = opts || {};
    closeToast();
    toastActs = opts.actions || [];
    const el = document.createElement('div');
    el.id = 'toast';
    el.className = 'toast';
    el.dataset.action = 'dismiss-toast'; // un tap hors des boutons referme le message
    el.innerHTML = '<span class="toast-msg">' + esc(msg) + '</span>' +
      (toastActs.length ? '<span class="toast-acts">' + toastActs.map((a, i) =>
        '<button class="link" data-action="toast-act" data-i="' + i + '">' + esc(a.label) + '</button>').join('') + '</span>' : '');
    slotEl.appendChild(el);
    placeToast();
    announce(msg);
    if (!opts.sticky) setTimeout(() => el.remove(), opts.duration || (toastActs.length ? 5000 : 3500));
  }
  function closeToast() { const el = $('#toast'); if (el) el.remove(); toastActs = []; }
  /* posé juste au-dessus du pied du plan visible : les onglets, ou les boutons de la récitation */
  function placeToast() { (state.view ? dockEl : tabbarEl).before(slotEl); }
  function announce(msg) {
    const sr = $('#sr-status');
    if (!sr) return;
    sr.textContent = '';
    setTimeout(() => { sr.textContent = msg; }, 60);
  }

  // ── Barres : onglets et sourate ─────────────────────────
  const tbHTML = (action, label, inner, extra) => '<button class="tb" data-action="' + action + '" aria-label="' + esc(label) + '"' + (extra || '') + '>' + inner + '</button>';
  const pillHTML = () => '<button class="pill" data-action="toggle-run" aria-label="' + esc(t().pillLabel) + '">' + STOP_SVG +
    '<span class="clk pill-clock">' + clockHTML(runningElapsed()) + '</span></button>';

  /* thème à gauche, langue à droite, dans tous les onglets et dans les deux langues */
  function renderTop() {
    topEl.innerHTML = tbHTML('theme', t().themeBtn, state.theme === 'night' ? SUN_SVG : MOON_SVG) +
      (state.tab === 'home' ? '<span class="brand" lang="ar" aria-hidden="true">وِرد</span>' : '<span class="run-slot"></span>') +
      tbHTML('lang', t().langBtn, isAr() ? 'FR' : 'ع', ' lang="' + (isAr() ? 'fr' : 'ar') + '"');
    topEl.classList.toggle('scrolled', bodyEl.scrollTop > 4);
    renderRunSlots();
  }
  function renderTabs() {
    if (tabbarEl.dataset.lang !== state.lang) {
      tabbarEl.dataset.lang = state.lang;
      tabbarEl.innerHTML = TABS.map((id) => '<button class="tab" data-action="tab" data-tab="' + id + '">' +
        TAB_ICONS[id] + '<span>' + t().tabs[id] + '</span></button>').join('');
    }
    for (const b of tabbarEl.children) {
      const on = b.dataset.tab === state.tab;
      b.classList.toggle('on', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    }
  }
  /* barre de la sourate : retour, lire ou réciter, chrono, affichage du texte. Toujours les mêmes places. */
  function renderLayerTop() {
    if (layerTopEl.dataset.lang !== state.lang) {
      layerTopEl.dataset.lang = state.lang;
      layerTopEl.innerHTML = tbHTML('back', t().back, BACK_SVG) +
        segHTML('mode', ['reader', 'session'].map((v) => ({ v: v, label: t().modes[v] })), ' aria-label="' + esc(t().modeLbl) + '"') +
        '<span class="run-slot"></span>' +
        tbHTML('panel', t().displayBtn, '<span class="aa" aria-hidden="true">' + (isAr() ? 'أ<small>أ</small>' : 'A<small>a</small>') + '</span>', ' aria-controls="panel"');
    }
    pressSeg(layerTopEl.querySelector('[data-v="' + state.view + '"]'));
    renderRunSlots();
  }
  /* chrono dans les barres : le temps en cours (un tap l'arrête) ; à l'arrêt, une icône dans la sourate seulement */
  function renderRunSlots() {
    document.querySelectorAll('.run-slot').forEach((slot) => {
      slot.innerHTML = state.runningSince ? pillHTML() : layerEl.contains(slot) ? tbHTML('toggle-run', t().chronoStart, TIMER_SVG) : '';
    });
  }
  function renderPanel() {
    panelEl.hidden = !panelOpen;
    panelEl.innerHTML = panelOpen ? panelHTML() : '';
    $('[data-action="panel"]').setAttribute('aria-expanded', String(panelOpen));
  }

  function applyChrome() {
    const root = document.documentElement;
    root.lang = state.lang;
    root.dir = isAr() ? 'rtl' : 'ltr';
    root.dataset.theme = state.theme;
    appEl.style.setProperty('--qs', state.quranScale);
    appEl.classList.toggle('qs-big', qsLevel() >= 7);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = THEME_COLOR[state.theme];
  }

  // ── Rendu ───────────────────────────────────────────────
  /* l'onglet courant */
  function renderRoot() {
    if (!QURAN) return;
    disarmReset();
    bodyEl.innerHTML = { home: homeHTML, surahs: surahsHTML, settings: settingsHTML }[state.tab]();
    if (state.tab === 'home') patchHome();
    if (state.tab === 'surahs') paintLearned();
  }
  function rerenderRoot() { const y = bodyEl.scrollTop; renderRoot(); bodyEl.scrollTop = y; }
  /* la sourate ouverte, dans son mode */
  function renderLayer() {
    layerEl.dataset.mode = state.view;
    renderLayerTop();
    renderPanel();
    textEl.innerHTML = state.view === 'reader' ? readerHTML() : sessionHTML();
    renderDock();
  }
  function render() {
    applyChrome();
    renderTop();
    renderTabs();
    renderRoot();
    if (!state.view) dropLayer();
  }
  const reducedMotion = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // ── Écran allumé pendant la lecture et la révision ─────
  let wakeLock = null, wakePending = false;
  function wantWake() { return !!state.view && document.visibilityState === 'visible'; }
  function syncWakeLock() {
    if (!('wakeLock' in navigator)) return;
    const want = wantWake();
    if (want && !wakeLock && !wakePending) {
      wakePending = true;
      navigator.wakeLock.request('screen').then((l) => {
        wakeLock = l;
        l.addEventListener('release', () => { if (wakeLock === l) wakeLock = null; });
        if (!wantWake()) syncWakeLock();
      }).catch(() => {}).then(() => { wakePending = false; });
    } else if (!want && wakeLock) {
      const l = wakeLock;
      wakeLock = null;
      l.release().catch(() => {});
    }
  }

  // ── Chrono ──────────────────────────────────────────────
  /* tick calé sur les secondes de la séance ; ne touche que ce qui change à l'écran */
  function tick() {
    clearTimeout(tickId);
    tickId = null;
    if (!QURAN) return;
    const today = dayKey(new Date());
    if (lastTickDay && lastTickDay !== today && !state.view) {      // passage de minuit (ou retour le lendemain)
      picked = null;
      rerenderRoot();
    }
    lastTickDay = today;
    if (!state.runningSince) {
      prevTodaySec = null;
      tickId = setTimeout(tick, nextMidnight(Date.now()) - Date.now() + 1000);   // au repos : réveil à minuit
      return;
    }
    const totals = liveTotals();
    const ts = todaySec(totals);
    document.querySelectorAll('.pill-clock').forEach((el) => setClock(el, runningElapsed()));
    if (!state.view) patchHome(totals);
    const goalSec = state.goalMin * 60;
    if (prevTodaySec !== null && prevTodaySec < goalSec && ts >= goalSec) toast(t().goalDone);
    prevTodaySec = ts;
    tickId = setTimeout(tick, 1000 - ((Date.now() - state.runningSince) % 1000) + 15);
  }

  /* chrono oublié : on demande avant d'enregistrer des heures fantômes */
  function checkStaleRun() {
    if (!state.runningSince || runningElapsed() <= MAX_RUN_SEC) return false;
    toast(t().staleRun(fmtDur(runningElapsed())), {
      sticky: true,
      actions: [
        { label: t().keepSome, fn: () => {
          const m = parseInt(westNum(window.prompt(t().askMin, String(state.goalMin)) || ''), 10);
          if (m > 0) stopRun(true, state.runningSince + Math.min(m * 60, runningElapsed()) * 1000);
          else checkStaleRun();
        } },
        { label: t().keepAll, fn: () => stopRun(true) },
        { label: t().discardRun, fn: () => {
          const since = state.runningSince;
          state.runningSince = null;
          save();
          afterRunChange();
          toast(t().discarded, { duration: 8000, actions: [{ label: t().undo, fn: () => {
            state.runningSince = since; save(); afterRunChange(); checkStaleRun();
          } }] });
        } }
      ]
    });
    return true;
  }

  function afterRunChange() {
    renderRunSlots();
    if (!state.view) patchHome();
    tick();
  }

  /* endMs : fin retenue (chrono oublié, durée saisie) ; par défaut, maintenant */
  function stopRun(force, endMs) {
    if (!force && checkStaleRun()) return;
    const since = state.runningSince;
    const end = Math.min(endMs || Date.now(), Date.now());
    const sec = Math.max(0, Math.floor((end - since) / 1000));
    state.runningSince = null;
    savedUntil = 0;
    if (sec < MIN_SESSION_SEC) {
      save();
      afterRunChange();
      toast(t().tooShort);
      return;
    }
    const parts = splitByDay(since, since + sec * 1000);
    const prevBest = state.best;
    state.sessions.push(...parts);
    state.best = Math.max(state.best, streakOf(dayTotals()));
    save();
    savedText = t().saved(fmtDur(sec));
    savedUntil = Date.now() + 3200;
    setTimeout(() => { if (!state.runningSince) patchHome(); }, 3400);
    afterRunChange();
    toast(savedText, {
      duration: 6000,
      actions: [{ label: t().undo, fn: () => {
        state.sessions = state.sessions.filter((s) => parts.indexOf(s) === -1);
        state.best = prevBest;
        savedUntil = 0;
        save();
        afterRunChange();
      } }]
    });
  }

  function toggleRun() {
    if (state.runningSince) { stopRun(false); return; }
    state.runningSince = Date.now();
    savedUntil = 0;
    save();
    closeToast();
    afterRunChange();
    announce(t().recordingSR);
  }

  // ── État des sourates ───────────────────────────────────
  function setSurahStatus(n, next, fromList) {
    const cur = state.statuses[n];
    if (next) state.statuses[n] = next; else delete state.statuses[n];
    // une révision tirée au sort n'a plus lieu d'être si la sourate n'est plus mémorisée
    const dropped = next !== 'l' && revSession && !revSession.manual && revSession.surah === n ? revSession : null;
    if (dropped) { revSession = null; persistRev(); }
    save();
    const s = surahOf(n);
    // mise à jour en place : la ligne ne saute pas et ne disparaît pas
    const btn = bodyEl.querySelector('[data-row="' + n + '"] .st');
    if (btn) {
      btn.innerHTML = dotHTML(next || '');
      btn.setAttribute('aria-label', t().statusBtn(surahLabel(s), t().status[next || 'none']));
    }
    paintLearned();
    const seg = state.view === 'reader' && state.reader.surah === n && textEl.querySelector('[data-action="set-status"][data-v="' + (next || 'none') + '"]');
    if (seg) pressSeg(seg);
    if (fromList && cur === 'l' && !next) {
      toast(t().statusChanged(surahLabel(s), t().status.none), {
        actions: [{ label: t().undo, fn: () => {
          setSurahStatus(n, 'l', true);
          if (dropped) { revSession = dropped; persistRev(); }
        } }]
      });
    }
  }
  function cycleSurah(n) {
    const cur = state.statuses[n];
    setSurahStatus(n, cur === 'l' ? undefined : cur === 'p' ? 'l' : 'p', true);
  }

  // ── Navigation ──────────────────────────────────────────
  const hasFocus = () => !!document.activeElement && document.activeElement !== document.body;

  function goTab(id) {
    if (id === state.tab) {
      // déjà là : retour en haut, en douceur sur une courte distance
      const far = bodyEl.scrollTop > 3 * bodyEl.clientHeight;
      bodyEl.scrollTo({ top: 0, behavior: reducedMotion() || far ? 'auto' : 'smooth' });
      return;
    }
    tabPos[state.tab] = query ? 0 : bodyEl.scrollTop;      // chaque onglet se retrouve où on l'a laissé
    query = '';
    picked = null;
    state.tab = id;
    save();
    renderTabs();
    renderRoot();
    bodyEl.scrollTop = tabPos[id] || 0;
    renderTop();
  }
  function showSurahs(f) {
    filter = f; query = ''; sortMode = 'mushaf'; tabPos.surahs = 0;
    if (state.tab === 'surahs') { renderRoot(); bodyEl.scrollTop = 0; } else goTab('surahs');
  }

  // ── La sourate glisse au-dessus de l'onglet ─────────────
  let layerOn = false;                  // ouverte ; faux dès qu'elle commence à partir
  let layerAt = 0;                      // première image affichée : un double-tap ne doit pas toucher un verset
  let byKeyboard = false;               // ouverte au clavier : on rendra le focus à la ligne d'où l'on vient
  let motion = null;                    // glissement en cours

  /* arrête le glissement en cours ; renvoie où en est la vue, en pixels */
  function stopSlide() {
    if (!motion) return 0;
    const at = new DOMMatrix(getComputedStyle(layerEl).transform).m41;
    motion.onfinish = null;
    motion.cancel();
    motion = null;
    return at;
  }
  /* translation de « from » à « to » pixels ; durée proportionnelle au chemin restant */
  function slide(from, to, done) {
    stopSlide();
    layerEl.style.transform = '';
    if (from === to || reducedMotion() || !layerEl.animate || document.hidden) { if (done) done(); return; }
    const ms = Math.min(320, Math.max(160, Math.abs(to - from) / layerEl.clientWidth * 320));
    const m = motion = layerEl.animate(
      [{ transform: 'translateX(' + from + 'px)' }, { transform: 'translateX(' + to + 'px)' }],
      { duration: ms, easing: 'cubic-bezier(.32,.72,0,1)', fill: 'forwards' });
    m.onfinish = () => { motion = null; if (done) done(); m.cancel(); };
  }
  function dropLayer() {
    layerOn = false;
    slide(0, 0);
    layerEl.hidden = true;
    textEl.textContent = '';
    rootEl.inert = false;
    syncWakeLock();
  }

  /* montre la sourate dans le mode demandé, placée par « place ». Elle entre en glissant si elle n'était
     pas là ; passer de lire à réciter, ou à la sourate suivante, remplace simplement le texte. */
  function showText(place, still) {
    const opening = !layerOn;
    if (opening) {
      layerOn = true;
      layerAt = Infinity;                                  // le second tap peut attendre la fin du rendu
      requestAnimationFrame(() => { layerAt = Date.now(); });
      const a = document.activeElement;
      byKeyboard = hasFocus() && !a.matches('input');
      if (hasFocus()) a.blur();                            // referme le clavier de la recherche
      layerEl.hidden = false;
      rootEl.inert = true;
    }
    renderLayer();
    place();
    layerTopEl.classList.toggle('scrolled', textEl.scrollTop > 4);
    if (opening) slide(still ? 0 : layerEl.clientWidth, 0);
    if ($('#toast')) placeToast();
    if (opening) $('#sh-name').focus({ preventScroll: true });
    syncWakeLock();
  }
  /* l'onglet est resté en place : on n'y rafraîchit que ce que la sourate a pu changer (signet, récitation, chrono) */
  function refreshRoot() {
    renderTop();
    if (state.tab === 'home') rerenderRoot();
  }
  /* referme la sourate. « from » : où le doigt l'a déjà poussée (px, négatif vers la gauche) */
  function closeText(from) {
    if (!layerOn) return;
    layerOn = false;
    const n = state.view === 'reader' ? state.reader.surah : revSession.surah;
    if (revSession && revComplete()) revSession = null;
    state.view = null;
    state.reader = null;
    readPos = null;
    panelOpen = false;
    persistRev();
    refreshRoot();
    rootEl.inert = false;
    slide(from || 0, (from < 0 ? -1 : 1) * layerEl.clientWidth, dropLayer);
    if ($('#toast')) placeToast();
    const row = byKeyboard && bodyEl.querySelector('[data-row="' + n + '"] .srow-main');
    if (row) row.focus();
    syncWakeLock();
  }

  function openReader(n, verse, flash) {
    state.view = 'reader';
    state.reader = { surah: n, verse: verse || 1 };
    viewVerse = verse || 1;
    readPos = null;
    panelOpen = false;
    save();
    showText(() => { textEl.scrollTop = 0; if (verse > 1) scrollToVerse(verse, flash); });
  }

  /* lire → réciter : reprend la récitation en cours sur ce passage, sinon part du verset lu */
  function recite() {
    const n = state.reader.surah;
    const at = currentVerse(), bm = state.bookmark;
    const from = at > 1 ? at : (bm && bm.surah === n ? bm.verse : (state.revCursor[n] || 1));
    const same = revPending() && revSession.surah === n && (from >= revSession.from && from <= revSession.to);
    const prev = !same && revSession ? revSession : null;
    state.reader.verse = at;
    readPos = textEl.scrollTop;
    if (!same) revSession = makeSession(n, from, true);
    enterSession(same && revDoneCount() > 1);
    if (prev) offerUndoRev(prev);
  }
  /* réciter → lire : même sourate, au verset où l'on en est ; rien récité, on retrouve exactement sa page */
  function readHere() {
    const n = revSession.surah;
    const y = state.reader && state.reader.surah === n && revDoneCount() < 2 && textEl.scrollTop < 4 ? readPos : null;
    const v = y === null ? currentVerse() : state.reader.verse;
    state.view = 'reader';
    state.reader = { surah: n, verse: v };
    viewVerse = v;
    panelOpen = false;
    persistRev();
    showText(() => { textEl.scrollTop = y || 0; if (y === null && v > 1) scrollToVerse(v); });
  }

  function restoreFocus(sel) {
    if (!sel) return;
    const a = document.activeElement;
    if (a && a !== document.body && a.isConnected) return;
    const x = document.querySelector(sel);
    if (x) x.focus({ preventScroll: true });
  }
  function focusSelector(el) {
    if (!(el === document.activeElement || el.contains(document.activeElement))) return null;
    let sel = '[data-action="' + el.dataset.action + '"]';
    for (const k of ['tab', 'f', 'v', 'n', 'i']) if (el.dataset[k]) sel += '[data-' + k + '="' + el.dataset[k] + '"]';
    return sel;
  }

  // ── Actions ─────────────────────────────────────────────
  const justDone = () => Date.now() - revDoneAt < 600;   // le dernier « révéler » ne doit pas déclencher la suite

  const ACTIONS = {
    'tab': (el) => goTab(el.dataset.tab),
    'back': () => closeText(),
    'mode': (el) => { if (el.dataset.v !== state.view) (state.view === 'reader' ? recite : readHere)(); },
    'recite': recite,
    'toggle-run': toggleRun,
    'panel': () => { panelOpen = !panelOpen; renderPanel(); },

    // accueil
    'resume': () => { if (state.bookmark) openReader(state.bookmark.surah, state.bookmark.verse, true); },
    'memorize': () => {
      const p = withStatus('p'), bm = state.bookmark;
      if (p.length === 1) openReader(p[0].n, bm && bm.surah === p[0].n ? bm.verse : 0, true);
      else showSurahs('p');
    },
    'go-surahs': () => showSurahs('all'),
    'pick-bar': (el) => { const i = Number(el.dataset.i); picked = picked === i ? null : i; patchHome(); },
    'chart-mode': (el) => { chartMode = el.dataset.v; picked = null; $('#past').textContent = ''; patchHome(); },

    // liste
    'cycle': (el) => cycleSurah(Number(el.dataset.n)),
    'filter': (el) => {
      filter = el.dataset.f;
      bodyEl.querySelectorAll('.flt[data-f]').forEach((b) => {
        b.classList.toggle('on', b === el);
        b.setAttribute('aria-pressed', String(b === el));
      });
      refreshList();
    },
    'sort-next': (el) => {
      sortMode = { mushaf: 'length', length: 'status', status: 'mushaf' }[sortMode];
      el.innerHTML = sortHTML();
      el.setAttribute('aria-label', sortLabel());
      refreshList();
    },
    'clear-search': (el) => {
      query = '';
      const i = $('[data-input="search"]');
      i.value = '';
      i.focus();
      el.hidden = true;
      refreshList();
    },
    'open-surah': (el) => openReader(Number(el.dataset.n)),

    // lire
    'mark-verse': (el) => {
      const n = state.reader.surah, v = Number(el.dataset.v), prev = state.bookmark;
      const move = (bm) => { state.bookmark = bm; save(); paintBookmark(); };
      if (prev && prev.surah === n && prev.verse === v) {
        toast(t().bmHere, { actions: [{ label: t().bmRemove, fn: () => {
          move(null);
          toast(t().bmRemoved, { actions: [{ label: t().undo, fn: () => move(prev) }] });
        } }] });
        return;
      }
      move({ surah: n, verse: v });
      toast(t().bmSet(surahLabel(surahOf(n)), v), { actions: [{ label: t().undo, fn: () => move(prev) }] });
    },
    'goto-bookmark': () => { if (state.bookmark) scrollToVerse(state.bookmark.verse, true); },
    'set-status': (el) => { setSurahStatus(state.reader.surah, el.dataset.v === 'none' ? undefined : el.dataset.v, false); },

    // réciter
    'draw': () => {
      if (justDone()) return;
      const prev = revSession;
      if (!drawSurah()) return;
      state.reader = null;
      enterSession(false);
      offerUndoRev(prev);
    },
    'resume-rev': () => { if (revSession) enterSession(true); },
    'next-passage': () => {
      if (justDone()) return;
      revSession = makeSession(revSession.surah, revSession.to + 1, revSession.manual);
      enterSession(false);
    },
    'restart-rev': () => {
      const prev = revSession;
      revSession = Object.assign({}, prev, { revealed: firstOnly(prev.revealed.length) });
      enterSession(false);
      offerUndoRev(prev);
    },
    'close-rev': () => { if (!justDone()) closeText(); },
    'reveal-verse': (el) => revealVerse(Number(el.dataset.v)),
    'reveal-next': () => revealVerse(nextMasked()),
    'reveal-all': () => {
      const s = surahOf(revSession.surah);
      keepPlace(() => {
        revSession.revealed = revSession.revealed.map(() => true);
        textEl.querySelectorAll('.verse-seg.masked').forEach((seg) => unmask(seg, s));
      });
      completeRev();
      persistRev();
      renderDock();
    },

    // apparence et réglages
    'theme': () => setTheme(state.theme === 'night' ? 'cream' : 'night'),
    'set-theme': (el) => { pressSeg(el); setTheme(el.dataset.v); },
    'lang': () => setLang(isAr() ? 'fr' : 'ar'),
    'goal-dec': () => setGoal(-GOAL_STEP),
    'goal-inc': () => setGoal(GOAL_STEP),
    'qs-dec': () => setTextLevel(qsLevel() - 1),
    'qs-inc': () => setTextLevel(qsLevel() + 1),
    'set-taj': (el) => { pressSeg(el); setTajweed(el.dataset.v === 'on'); },

    // données et application
    'export-data': exportData,
    'import-data': () => $('#import-file').click(),
    'reset-data': resetData,
    'check-update': checkUpdate,
    'toast-act': (el) => {
      const a = toastActs[Number(el.dataset.i)];
      closeToast();
      if (a) a.fn();
      if (!state.view) refreshRoot();                      // annulé depuis l'accueil : ses lignes suivent
    },
    'dismiss-toast': closeToast,
    'retry': boot
  };

  function setTheme(v) {
    state.theme = v;
    save();
    applyChrome();
    renderTop();
  }
  function setLang(v) {
    state.lang = v;
    save();
    const y = bodyEl.scrollTop;
    render();
    bodyEl.scrollTop = y;
  }
  function setGoal(d) {
    state.goalMin = Math.min(GOAL_MAX, Math.max(GOAL_MIN, state.goalMin + d));
    save();
    $('#goal-val').innerHTML = goalValHTML();
  }
  /* taille du texte : seule la variable CSS change, le passage lu reste en place */
  function setTextLevel(lvl) {
    const before = qsLevel();
    setQsLevel(lvl);
    if (qsLevel() === before) return;
    keepPlace(applyChrome);
    readPos = null;                           // position en pixels : plus valable à une autre taille
    save();
    const v = $('#qs-val');
    if (v) v.innerHTML = qsValHTML();
  }
  /* même texte, autres couleurs : la page lue ne bouge pas */
  function repaintText() { keepPlace(() => { textEl.innerHTML = state.view === 'reader' ? readerHTML() : sessionHTML(); }); }
  function setTajweed(on) {
    state.tajweed = on;
    save();
    const show = () => { if (state.view) { renderPanel(); repaintText(); } };
    if (!on || TAJ) { show(); return; }
    loadTajweed().then(() => { if (state.tajweed) show(); }).catch(() => {
      state.tajweed = false;
      save();
      show();
      toast(t().tajFail);
    });
  }

  // ── Événements ──────────────────────────────────────────
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    const act = el && ACTIONS[el.dataset.action];
    if (!act) return;
    // la sourate arrive ou s'en va : ses versets ne répondent pas encore, ou plus
    if (layerEl.contains(el) && (!layerOn || Date.now() - layerAt < 350)) return;
    const refocus = focusSelector(el);
    act(el);
    restoreFocus(refocus);
  });

  document.addEventListener('keydown', (e) => {
    const tg = e.target;
    if (e.key === 'Escape' && state.view) {
      if (panelOpen) ACTIONS.panel(); else closeText();
      return;
    }
    if (!tg || !tg.matches) return;
    if (e.key === 'Enter' && tg.matches('[data-input="search"]')) {
      e.preventDefault();
      tg.blur();
      const rows = filteredSurahs();
      if (rows.length === 1) openReader(rows[0].n);
      return;
    }
    if (e.key === 'Enter' && tg.matches('[data-input="goto-verse"]')) {
      e.preventDefault();
      gotoVerse(tg);
      return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && tg.matches('[role="button"][data-action]')) {
      e.preventDefault();
      tg.click();
    }
  });

  function gotoVerse(input) {
    const v = parseInt(westNum(input.value), 10);
    input.value = '';
    input.blur();
    if (state.view !== 'reader' || !v) return;
    if (panelOpen) ACTIONS.panel();
    scrollToVerse(Math.min(Math.max(1, v), surahOf(state.reader.surah).verses.length), true);
  }

  document.addEventListener('input', (e) => {
    if (e.target.matches && e.target.matches('[data-input="search"]')) {
      query = e.target.value;
      $('.search-clear').hidden = !query;
      refreshList();
    }
  });

  document.addEventListener('change', (e) => {
    if (e.target.id === 'import-file' && e.target.files && e.target.files[0]) {
      importData(e.target.files[0]);
      e.target.value = '';
    } else if (e.target.matches && e.target.matches('[data-input="goto-verse"]') && e.target.value) {
      gotoVerse(e.target);
    }
  });

  function keepReaderVerse() { if (QURAN && state.view === 'reader') state.reader.verse = currentVerse(); }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      keepReaderVerse();
      save();
    } else if (QURAN) {
      const hd = $('#home-date');
      if (hd) hd.innerHTML = dateHTML();
      patchHome();
      tick();
      checkStaleRun();
    }
    syncWakeLock();
  });
  window.addEventListener('pagehide', () => { keepReaderVerse(); save(); });

  /* l'app ouverte deux fois (onglet + app installée) : on reprend ce que l'autre vient d'écrire */
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY || !e.newValue || !QURAN) return;
    state = Object.assign(loadState(), { tab: state.tab, view: state.view, reader: state.reader, rev: state.rev });
    applyChrome();
    renderTop();
    rerenderRoot();
    paintBookmark();
    tick();
  });

  bodyEl.addEventListener('scroll', () => topEl.classList.toggle('scrolled', bodyEl.scrollTop > 4), { passive: true });
  textEl.addEventListener('scroll', trackText, { passive: true });
  /* clavier refermé : iOS peut laisser la page décalée, or rien ne défile ici en dehors des écrans */
  document.addEventListener('focusout', () => setTimeout(() => { if (!hasFocus()) window.scrollTo(0, 0); }, 80));

  /* rotation de l'écran : le texte se recompose, on reste sur le même verset */
  let lastWidth = window.innerWidth;
  window.addEventListener('resize', () => {
    if (window.innerWidth === lastWidth) return;     // clavier iOS : la largeur ne change pas
    lastWidth = window.innerWidth;
    if (!state.view || !QURAN) return;
    clearTimeout(trackTimer);
    if (viewVerse > (state.view === 'session' ? revSession.from : 1)) scrollToVerse(viewVerse);
  });

  // ── Gestes sur la sourate : la pousser pour revenir, pincer pour agrandir le texte ──
  let drag = null, pinch = null;
  const spread = (e) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);

  layerEl.addEventListener('touchstart', (e) => {
    endDrag(false);
    pinch = null;
    if (!layerOn) return;
    if (e.touches.length === 2) pinch = { d: spread(e), scale: state.quranScale };
    else if (e.touches.length === 1 && !e.target.closest('input')) {
      drag = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: e.timeStamp, on: false, d: 0, dir: 1, trail: [] };
    }
  }, { passive: true });

  /* non passif : une fois le geste reconnu comme horizontal, le texte ne doit plus défiler */
  layerEl.addEventListener('touchmove', (e) => {
    if (pinch) {
      if (e.touches.length !== 2) return;
      const scale = Math.min(2, Math.max(1, pinch.scale * spread(e) / pinch.d));
      setTextLevel(Math.round((scale - 1) * (QS_LEVELS - 1) + 1));
      return;
    }
    if (!drag) return;
    const x = e.touches[0].clientX, dx = x - drag.x, dy = e.touches[0].clientY - drag.y;
    if (!drag.on) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      // franchement horizontal, de gauche à droite ; l'arabe accepte aussi le sens d'iOS en écriture droite-gauche.
      // Un appui long d'abord : on sélectionne du texte, la vue ne bouge pas.
      if (!e.cancelable || Math.abs(dx) < 1.5 * Math.abs(dy) || (dx < 0 && !isAr()) || e.timeStamp - drag.t > 450) { drag = null; return; }
      drag.on = true;
      drag.dir = dx < 0 ? -1 : 1;
      drag.x = x - stopSlide();          // la vue part de là où elle est, même si elle n'a pas fini d'arriver
      refreshRoot();
    }
    e.preventDefault();
    drag.d = Math.max(0, (x - drag.x) * drag.dir);
    drag.trail = drag.trail.filter((p) => e.timeStamp - p.t < 100).concat({ t: e.timeStamp, d: drag.d });
    layerEl.style.transform = 'translateX(' + drag.d * drag.dir + 'px)';
  }, { passive: false });

  /* au lâcher : la vue s'en va si elle est poussée assez loin ou d'un geste vif, sinon elle reprend sa place */
  function endDrag(mayLeave, now) {
    const g = drag;
    drag = null;
    if (!g || !g.on) return;
    const a = g.trail[0], z = g.trail[g.trail.length - 1];
    const speed = a && now - z.t < 80 && z.t > a.t ? (z.d - a.d) / (z.t - a.t) : 0;      // px par ms
    const leave = mayLeave && (speed > 0.35 || (g.d > layerEl.clientWidth * 0.35 && speed > -0.2));
    if (leave) closeText(g.d * g.dir || g.dir); else slide(g.d * g.dir, 0);
  }
  layerEl.addEventListener('touchend', (e) => { if (!e.touches.length) { pinch = null; endDrag(true, e.timeStamp); } }, { passive: true });
  layerEl.addEventListener('touchcancel', () => { pinch = null; endDrag(false); }, { passive: true });

  // ── Démarrage ───────────────────────────────────────────
  /* métadonnées de sourates (pas le texte coranique) : graphies corrigées */
  const NAME_FIX = {
    3: { fr: 'La famille d’Imran' }, 30: { fr: 'Les Romains' }, 21: { tr: 'Al-Anbiya' },
    14: { name: 'إبراهيم' }, 76: { name: 'الإنسان' }, 82: { name: 'الانفطار' }, 84: { name: 'الانشقاق' }
  };
  function prepareData(data) {
    for (const s of data.surahs) {
      Object.assign(s, NAME_FIX[s.n] || {});
      s.fr = s.fr.replace(/'/g, '’');
      s.tr = s.tr.replace(/'/g, '’');
      /* Affichage uniquement : la police KFGQPC n'a pas de glyphe combinant pour
         U+06ED (petit mîm bas) et dessine un cercle pointillé. Après une kasra (U+0650),
         U+06E2 y est positionné sous la lettre, comme dans le Mushaf de Médine.
         Même longueur : les indices du tajwid restent valides. */
      s.verses = s.verses.map((v) => v.replace(/\u0650\u06ED/g, '\u0650\u06E2'));
    }
    return data;
  }

  /* se replacer dans le texte rouvert au lancement, puis une fois la police du Mushaf chargée */
  function placeView() {
    if (state.view === 'session') revPosition();
    else if (state.view === 'reader' && state.reader.verse > 1) scrollToVerse(state.reader.verse);
  }

  function boot() {
    normalizeQuranScale();
    applyChrome();
    if (navigator.storage && navigator.storage.persist) {
      navigator.storage.persisted().then((p) => p || navigator.storage.persist()).catch(() => {});
    }
    const font = document.fonts && document.fonts.load ? document.fonts.load('24px "Uthmanic Hafs"', 'ب').catch(() => {}) : Promise.resolve();
    fetch('data/quran.json')
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then((data) => {
        QURAN = prepareData(data);
        if (state.reader && !surahOf(state.reader.surah)) { state.reader = null; if (state.view === 'reader') state.view = null; }
        restoreRev();
        renderTop();
        renderTabs();
        if (state.view) {
          // relancée sur une sourate : on l'affiche d'abord, l'onglet se prépare dessous
          viewVerse = state.view === 'reader' ? state.reader.verse : revSession.from;
          showText(placeView, true);
          const y = textEl.scrollTop;
          font.then(() => { if (state.view && Math.abs(textEl.scrollTop - y) < 2) placeView(); });
          setTimeout(() => {
            renderRoot();
            const row = state.reader && bodyEl.querySelector('[data-row="' + state.reader.surah + '"]');
            if (row) row.scrollIntoView({ block: 'center' });
          }, 0);
        } else renderRoot();
        lastTickDay = dayKey(new Date());
        tick();
        checkStaleRun();
        if (state.tajweed) {
          loadTajweed().then(() => { if (state.view) repaintText(); }).catch(() => {});
        }
      })
      .catch(() => {
        bodyEl.innerHTML = '<div class="empty"><p>تعذّر تحميل بيانات المصحف<br>Impossible de charger les données du Mushaf</p>' +
          '<button class="link" data-action="retry">إعادة المحاولة · Réessayer</button></div>';
      });
  }

  boot();

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').then((reg) => {
        // signale les nouvelles versions installées en arrière-plan
        reg.addEventListener('updatefound', () => {
          // au tout premier install il n'y a pas encore de contrôleur : ce n'est pas une mise à jour
          const isUpdate = !!navigator.serviceWorker.controller;
          const w = reg.installing;
          if (!w || !isUpdate) return;
          w.addEventListener('statechange', () => {
            if (w.state === 'activated') {
              toast(t().updateReady, { sticky: true, actions: [{ label: t().updateBtn, fn: () => location.reload() }] });
            }
          });
        });
      }).catch(() => { /* hors https / non supporté */ });
    });
  }
})();
