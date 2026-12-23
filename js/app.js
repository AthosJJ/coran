/* وِرد — suivi de lecture & mémorisation du Coran (Hafs)
   Vanilla JS · état en localStorage · données coraniques locales (data/quran.json)

   Deux niveaux d'écran, pas plus :
   - cinq onglets : accueil, sourates, révision, statistiques, réglages ;
   - deux vues plein écran, sans barre d'onglets, où seul le texte compte :
     le lecteur (view « reader ») et la révision masquée (view « session »).
   On quitte une vue par la flèche ou en glissant de gauche à droite. */
(function () {
  'use strict';

  // ── Constantes ──────────────────────────────────────────
  const KEY = 'wird:v1';
  const APP_VERSION = '1.4.0';
  const TABS = ['home', 'surahs', 'review', 'stats', 'settings'];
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
    dayRun: { zero: 'يوم', one: 'يوم', two: 'يومان متتاليان', few: 'أيام متتالية', many: 'يومًا متتاليًا', other: 'يوم متتالٍ' },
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
  /* « يوم واحد », « يومان متتاليان », « ٣ أيام متتالية », « ١١ يومًا متتاليًا » */
  const arRun = (n) => (n === 1 ? AR_ONE.day : n === 2 ? AR_U.dayRun.two : arNum(n) + ' ' + ar(n, 'dayRun'));

  // ── i18n ────────────────────────────────────────────────
  /* Toutes les fonctions reçoivent des nombres BRUTS : la conversion en
     chiffres arabes-indiens se fait ici, jamais avant une comparaison. */
  const STR = {
    ar: {
      tabs: { home: 'الرئيسية', surahs: 'السور', review: 'المراجعة', stats: 'الإحصاء', settings: 'الإعدادات' },
      themeBtn: 'تبديل المظهر', langBtn: 'Français', back: 'رجوع',
      displayBtn: 'خيارات العرض', testBtn: 'اختبر حفظك (النص مخفي)', testLong: 'اختبر حفظك',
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
      streak: (n) => arRun(n) + ' من القراءة',
      resumeCap: 'متابعة القراءة',
      memoCap: 'متابعة الحفظ', memoCount: (n) => arCount(n, 'surah') + ' قيد الحفظ',
      revCap: 'المراجعة', revResumeCap: 'متابعة المراجعة',
      startCap: 'ابدأ الحفظ', startSub: 'اختر سورة من القائمة',
      ofN: (i, n) => arNum(i) + ' من ' + arNum(n),
      verseN: (v) => 'الآية ' + arNum(v),
      undo: 'تراجع',
      surahsTitle: 'السور',
      surahsSub: (a, b) => arNum(a) + ' من ' + arNum(b) + ' سورة محفوظة',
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
      revTitle: 'المراجعة',
      revLead: 'تظهر السورة مخفيّة: اتلُ كل آية من حفظك، ثم اكشفها لتتحقّق.',
      revEmpty: 'لا سور محفوظة بعد. في قائمة السور اضغط الدائرة بجانب السورة مرتين لتصبح محفوظة.',
      goSurahs: 'إلى قائمة السور',
      draw: 'اختر لي سورة', drawOther: 'اختر لي سورة أخرى', resume: 'متابعة',
      poolCount: (n) => arCount(n, 'surahL'), poolOrder: 'الأقدم مراجعةً أولًا',
      passage: (a, b) => 'الآيات ' + arNum(a) + '–' + arNum(b),
      revHint: 'اتلُ ما بعدها من حفظك، ثم اكشفه',
      revealedOf: (i, n) => 'كُشِف ' + arNum(i) + ' من ' + arCount(n, 'verse'),
      revealNext: (n) => 'اكشف الآية ' + arNum(n),
      revDone: 'تمّت ✓', revDoneSR: 'تمّت المراجعة',
      revealAll: 'كشف الكل', anotherSurah: 'سورة أخرى', nextPassage: 'المقطع التالي',
      restart: 'من البداية', closeRev: 'إنهاء',
      revReplaced: 'استُبدلت المراجعة السابقة',
      maskedVerse: (n) => 'الآية ' + arNum(n) + ' مخفية، اضغط لكشفها',
      statsTitle: 'الإحصاء',
      learnedCap: 'سور محفوظة', of114: '/ ١١٤',
      streakCap: 'أيام متتالية', record: (n) => 'الأطول ' + arNum(n),
      totalCap: 'مجموع القراءة',
      shareCap: 'المحفوظ من المصحف', pct: (p) => arNum(p) + '٪',
      versesShare: (a, b) => arCount(a, 'verse') + ' من ' + arNum(b),
      weekCap: 'آخر ٧ أيام',
      goalLine: (d) => 'الهدف اليومي: ' + d,
      histCap: 'السجلّ', histDays: 'الأيام', histWeeks: 'الأسابيع',
      thisWeek: 'هذا الأسبوع', weekOf: (d) => 'أسبوع ' + d,
      noReading: 'لا قراءة بعد', noReadDay: 'لا قراءة',
      setTitle: 'الإعدادات',
      grpLook: 'المظهر', grpReading: 'القراءة', grpData: 'البيانات', grpApp: 'التطبيق',
      themeRow: 'الوضع', themeNight: 'ليلي', themeDay: 'نهاري',
      langRow: 'اللغة',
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
      tabs: { home: 'Accueil', surahs: 'Sourates', review: 'Révision', stats: 'Stats', settings: 'Réglages' },
      themeBtn: 'Changer de thème', langBtn: 'العربية', back: 'Retour',
      displayBtn: 'Options d’affichage', testBtn: 'Réviser de mémoire (texte masqué)', testLong: 'Réviser de mémoire',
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
      streak: (n) => n + ' ' + fr(n, 'jour de lecture', 'jours de lecture consécutifs'),
      resumeCap: 'Reprendre la lecture',
      memoCap: 'Continuer à mémoriser', memoCount: (n) => n + ' ' + fr(n, 'sourate', 'sourates') + ' en cours',
      revCap: 'Réviser', revResumeCap: 'Reprendre la révision',
      startCap: 'Commencer à mémoriser', startSub: 'Choisis une sourate',
      ofN: (i, n) => i + ' sur ' + n,
      verseN: (v) => 'verset ' + v,
      undo: 'Annuler',
      surahsTitle: 'Sourates',
      surahsSub: (a, b) => a + ' ' + fr(a, 'mémorisée', 'mémorisées') + ' sur ' + b,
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
      revTitle: 'Révision',
      revLead: 'Une sourate s’affiche masquée. Récite chaque verset de mémoire, puis révèle-le pour vérifier.',
      revEmpty: 'Aucune sourate mémorisée pour l’instant. Dans la liste, touche deux fois le cercle d’une sourate pour la marquer mémorisée.',
      goSurahs: 'Voir les sourates',
      draw: 'Tirer une sourate', drawOther: 'Tirer une autre sourate', resume: 'Reprendre',
      poolCount: (n) => n + ' ' + fr(n, 'sourate mémorisée', 'sourates mémorisées'), poolOrder: 'les moins revues d’abord',
      passage: (a, b) => 'versets ' + a + '–' + b,
      revHint: 'Récite la suite de mémoire, puis révèle-la',
      revealedOf: (i, n) => i + ' ' + fr(i, 'verset révélé', 'versets révélés') + ' sur ' + n,
      revealNext: (n) => 'Révéler le verset ' + n,
      revDone: 'Révisée ✓', revDoneSR: 'Révision terminée',
      revealAll: 'Tout révéler', anotherSurah: 'Autre sourate', nextPassage: 'Passage suivant',
      restart: 'Recommencer', closeRev: 'Terminer',
      revReplaced: 'Révision précédente remplacée',
      maskedVerse: (n) => 'Verset ' + n + ' masqué, touche pour le révéler',
      statsTitle: 'Statistiques',
      learnedCap: 'sourates mémorisées', of114: '/ 114',
      streakCap: 'jours d’affilée', record: (n) => 'record ' + n,
      totalCap: 'de lecture au total',
      shareCap: 'Mushaf mémorisé', pct: (p) => p + NBSP + '%',
      versesShare: (a, b) => a + ' ' + fr(a, 'verset', 'versets') + ' sur ' + frInt(b),
      weekCap: '7 derniers jours',
      goalLine: (d) => 'Objectif quotidien' + NBSP + ': ' + d,
      histCap: 'Historique', histDays: 'Jours', histWeeks: 'Semaines',
      thisWeek: 'Cette semaine', weekOf: (d) => 'Semaine du ' + d,
      noReading: 'Pas encore de lecture', noReadDay: 'aucune lecture',
      setTitle: 'Réglages',
      grpLook: 'Apparence', grpReading: 'Lecture', grpData: 'Données', grpApp: 'Application',
      themeRow: 'Mode', themeNight: 'Nuit', themeDay: 'Jour',
      langRow: 'Langue',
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
  let listScroll = null;     // position de la liste à restaurer en fermant le lecteur
  let readerPos = null;      // position exacte du lecteur pendant une révision lancée depuis lui
  let revSession = null;     // { surah, from, to, revealed: bool[], manual }
  let revDoneAt = 0;         // fin de révision : ignore le tap de trop juste après
  let recentDraws = [];
  let panelOpen = false;     // options d'affichage dépliées
  let histMode = 'days';     // historique : days | weeks
  let pickedDay = null;      // barre touchée dans les 7 derniers jours
  let savedUntil = 0;        // affichage transitoire « séance enregistrée »
  let savedText = '';
  let tickId = null, lastTickDay = '', prevTodaySec = null, lastStatsMin = -1;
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
        if (!('view' in old)) s.view = s.tab === 'surahs' && s.reader ? 'reader' : s.tab === 'review' && s.rev ? 'session' : null;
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
  const appEl = $('#app'), topbarEl = $('#topbar'), bodyEl = document.getElementById('body');
  const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  const t = () => STR[state.lang];
  const isAr = () => state.lang === 'ar';
  const arNum = (v) => String(v).replace(/[0-9]/g, (d) => AR_DIGITS[d]);
  const num = (v) => isAr() ? arNum(v) : String(v);
  const frInt = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, '\u202F');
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
  const DISPLAY_SVG = icon('<path d="M4 8h9.4M18.6 8H20M4 16h1.4M10.6 16H20"></path><circle cx="16" cy="8" r="2.6"></circle><circle cx="8" cy="16" r="2.6"></circle>', 22);
  const HIDE_SVG = icon('<path d="M3.5 3.5l17 17M10.6 10.7a2 2 0 0 0 2.8 2.8M6.7 6.9C4.4 8.2 3 10.2 2.4 12c1.2 3.2 4.7 6.8 9.6 6.8 1.8 0 3.3-.5 4.7-1.2M9.7 5.5c.7-.2 1.5-.3 2.3-.3 4.9 0 8.4 3.6 9.6 6.8-.4 1.1-1.1 2.2-2 3.3"></path>', 22);
  const TAB_ICONS = {
    home: icon('<path d="M5 20v-7.5C5 8 8 5 12 5s7 3 7 7.5V20"></path><path d="M3 20h18"></path><path d="M12 5V3.5"></path>', 23),
    surahs: icon('<path d="M4 5.5C6.4 4 9.6 4 12 5.5c2.4-1.5 5.6-1.5 8 0v13c-2.4-1.5-5.6-1.5-8 0-2.4-1.5-5.6-1.5-8 0z"></path><path d="M12 5.5v13"></path>', 23),
    review: icon('<path d="M19.6 14.5A8 8 0 1 1 18 6.7l2 2"></path><path d="M20 4.2v4.5h-4.5"></path>', 23),
    stats: icon('<path d="M5 20v-7"></path><path d="M12 20V6"></path><path d="M19 20v-10"></path>', 23),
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
  const streakText = (totals) => { const n = streakOf(totals); return n ? t().streak(n) : ''; };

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
      '<p class="home-streak" id="streak">' + streakText(totals) + '</p>' +
    '</section>';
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
    setText($('#streak'), streakText(totals));
    setText($('#today-sr'), t().durHM(0, Math.floor(today / 60)) + ' ' + t().ofGoal(state.goalMin));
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
        '<p class="sub" id="learned-sub">' + t().surahsSub(learnedCount(), 114) + '</p></div>' +
      '<div class="search-wrap">' +
        '<input type="search" class="field" data-input="search" value="' + esc(query) + '" placeholder="' + esc(t().searchPh) + '" aria-label="' + esc(t().searchPh) + '" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="search">' +
        '<button class="search-clear" data-action="clear-search" aria-label="' + esc(t().clearSearch) + '"' + (query ? '' : ' hidden') + '><span aria-hidden="true">×</span></button>' +
      '</div>' +
      '<div class="filters">' + flt +
        '<button class="flt sort" data-action="sort-next" aria-label="' + esc(t().sortLabel + COLON() + t().sorts[sortMode]) + '">' + SORT_SVG + '<span>' + t().sorts[sortMode] + '</span></button>' +
      '</div>' +
      legend +
      '<div id="surah-list">' + surahListHTML() + '</div>' +
    '</section>';
  }

  // ── Texte coranique : parties communes au lecteur et à la révision ──
  function surahHeadHTML(s, sub, after) {
    return '<header class="sh"><h1 class="sh-name" id="sh-name" lang="ar" dir="rtl" tabindex="-1">' + esc(s.name) + '</h1>' +
      '<p class="sh-sub">' + sub + '</p>' + after + '</header>';
  }
  const frNames = (s) => esc(s.tr) + (sameNames(s) ? '' : ' · ' + esc(s.fr));
  const bismHTML = (s) => (s.n !== 1 && s.n !== 9 ? '<p class="bism" lang="ar" dir="rtl">' + bismillahHTML() + '</p>' : '');

  // ── Lecteur ─────────────────────────────────────────────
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
        segHTML('set-status', ['none', 'p', 'l'].map((v) => ({ v: v, label: t().statusSeg[v], on: st === v })), 'st-lbl', 'wide') +
        '<button class="btn" data-action="review-this">' + t().testLong + '</button>' +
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
    document.querySelectorAll('.verse-seg.bookmarked').forEach((x) => { x.classList.remove('bookmarked'); x.removeAttribute('aria-current'); });
    const seg = bm && bm.surah === n ? verseEl(bm.verse) : null;
    if (seg) { seg.classList.add('bookmarked'); seg.setAttribute('aria-current', 'true'); }
    const slot = $('#bm-slot');
    if (slot) slot.innerHTML = bmSlotHTML(n);
  }

  // ── Position dans le texte ──────────────────────────────
  const verseEl = (v) => $('#body .reader-text [data-v="' + v + '"]');
  const bodyTop = () => bodyEl.getBoundingClientRect().top;

  function scrollToVerse(v, flash) {
    const seg = verseEl(v);
    if (!seg) return;
    const r = seg.getClientRects()[0] || seg.getBoundingClientRect();
    bodyEl.scrollTop += r.top - bodyTop() - (flash ? 56 : 8);
    if (flash) {
      seg.classList.remove('flash');
      void seg.offsetWidth;
      seg.classList.add('flash');
    }
  }
  /* verset lu en haut de l'écran. Les versets s'enchaînent sur une même ligne : si un
     verset commence sur la première ligne visible, c'est lui (et non la fin du précédent) qui compte. */
  function currentVerse() {
    const top = bodyTop() + 6;
    const segs = document.querySelectorAll('#body .reader-text .verse-seg');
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
    const seg = state.view && bodyEl.scrollTop > 0 ? verseEl(currentVerse()) : null;
    const top = bodyTop();
    let f = 0;
    if (seg) { const r = seg.getBoundingClientRect(); f = (top - r.top) / r.height; }
    const v = seg ? seg.dataset.v : null;
    const y = bodyEl.scrollTop;
    change();
    const now = v && verseEl(v);
    if (!now) { bodyEl.scrollTop = y; return; }
    const r = now.getBoundingClientRect();
    bodyEl.scrollTop += r.top + f * r.height - bodyTop();
  }
  let trackTimer = null, viewVerse = 1;      // verset lu, tenu à jour pour survivre à une rotation
  function trackScroll() {
    topbarEl.classList.toggle('scrolled', bodyEl.scrollTop > 4);
    if (!state.view) return;
    clearTimeout(trackTimer);
    trackTimer = setTimeout(() => {
      if (!state.view) return;
      viewVerse = currentVerse();
      if (state.view === 'reader') { state.reader.verse = viewVerse; save(); }
    }, 300);
  }

  // ── Révision ────────────────────────────────────────────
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

  /* onglet Révision : reprendre, tirer une sourate, ou expliquer comment commencer */
  function reviewHTML() {
    const pool = revPool();
    const btn = (cls, action, label) => '<button class="' + cls + '" data-action="' + action + '">' + label + '</button>';
    let mid;
    if (revPending()) {
      const s = surahOf(revSession.surah);
      mid = '<p class="stage-name" lang="ar" dir="rtl">' + esc(s.name) + '</p>' +
        '<p class="stage-lead">' + (isAr() ? '' : esc(s.tr) + ' · ') +
          (revPartial() ? t().passage(revSession.from, revSession.to) + SEP() : '') +
          t().revealedOf(revDoneCount(), revSession.revealed.length) + '</p>' +
        btn('btn', 'resume-rev', t().resume) +
        (pool.length ? btn('link', 'draw', t().drawOther) : '');
    } else if (pool.length) {
      mid = '<p class="stage-lead">' + t().revLead + '</p>' + btn('btn', 'draw', t().draw) +
        '<p class="cap">' + t().poolCount(pool.length) + (pool.length > 2 ? SEP() + t().poolOrder : '') + '</p>';
    } else {
      mid = '<p class="stage-lead">' + t().revEmpty + '</p>' + btn('btn', 'go-surahs', t().goSurahs);
    }
    return '<section class="stage"><h1 class="title">' + t().revTitle + '</h1><div class="stage-mid">' + mid + '</div></section>';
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

  /* pied de la révision : une action principale sous le pouce, deux secondaires en dessous.
     Mis à jour en place tant que ses boutons sont les mêmes : le focus et VoiceOver y restent. */
  function renderDock() {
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
    const foot = $('#foot'), shape = [main[0], left[0], right && right[0], state.lang].join(' ');
    if (!foot.firstChild || foot.firstChild.dataset.shape !== shape) {
      const link = (b) => (b ? '<button class="link" data-action="' + b[0] + '">' + b[1] + '</button>' : '<span></span>');
      foot.innerHTML = '<div class="dock" data-shape="' + shape + '"><div class="prog"><i></i></div>' +
        '<button class="btn" data-action="' + main[0] + '"></button>' +
        '<div class="dock-more">' + link(left) + '<span class="dock-count"></span>' + link(right) + '</div></div>';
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
      if (state.view === 'session') enterSession(true); else if (!state.view) rerenderHere();
    } }] });
  }
  function enterSession(atMasked) {
    leaveListOrReader();
    state.view = 'session';
    panelOpen = false;
    persistRev();
    renderChrome();
    renderBody();
    viewVerse = revSession.from;
    if (atMasked) revPosition(); else bodyEl.scrollTop = 0;
  }
  /* reprise : le premier verset encore masqué, dans le haut de l'écran */
  function revPosition() {
    const m = nextMasked() && verseEl(nextMasked());
    if (!m) { bodyEl.scrollTop = 0; return; }
    bodyEl.scrollTop += m.getClientRects()[0].top - bodyTop() - bodyEl.clientHeight * 0.35;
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
    const old = $('#body .verse-seg.next');
    if (old) old.classList.remove('next');
    if (nx) verseEl(nx).classList.add('next'); else completeRev();
    persistRev();
    const hint = $('#rev-hint');
    if (hint) hint.classList.add('off');
    renderFoot();
    revealScroll(seg, nx ? verseEl(nx) : null);
  }
  /* garde à l'écran le verset révélé et le début du suivant, sans défiler à chaque tap */
  function revealScroll(cur, next) {
    const box = bodyEl.getBoundingClientRect();
    const first = cur.getClientRects()[0], rs = cur.getClientRects();
    const goal = next ? next.getClientRects()[0] : rs[rs.length - 1];
    let d = 0;
    if (first.top < box.top) d = first.top - box.top - 12;
    else if (goal.bottom > box.bottom - 12) d = Math.min(goal.bottom - box.bottom + box.height * 0.35, first.top - box.top - 12);
    if (Math.abs(d) > 1) bodyEl.scrollBy({ top: d, behavior: reducedMotion() ? 'auto' : 'smooth' });
  }

  // ── Statistiques ────────────────────────────────────────
  function weekHTML(week) {
    const goalSec = state.goalMin * 60, H = 92;
    const cap = Math.max(goalSec, ...week.map((d) => d.sec)) * 1.12;
    return '<div class="week">' + week.map((d, i) =>
      '<button class="wday' + (i === 6 ? ' today' : '') + '" data-action="pick-day" data-i="' + i + '" aria-pressed="' + (pickedDay === i) +
        '" aria-label="' + esc(shortDate(d.date) + COLON() + (d.sec ? fmtDur(d.sec) : t().noReadDay)) + '">' +
        '<span class="wday-plot">' + (d.sec ? '<i style="height:' + Math.max(3, d.sec / cap * H).toFixed(1) + 'px"></i>' : '') + '</span>' +
        '<span class="wday-lbl">' + esc(barDay(d.date)) + '</span></button>').join('') +
      '<div class="wgoal" style="top:' + (H - goalSec / cap * H).toFixed(1) + 'px"></div></div>' +
      '<p class="cap wgoal-key">' + t().goalLine(fmtDur(goalSec)) + '</p>';
  }
  function weekValText(week) {
    const d = pickedDay === null ? null : week[pickedDay];
    return d ? shortDate(d.date) + SEP() + (d.sec ? fmtDur(d.sec) : t().noReadDay) : fmtDur(week.reduce((a, x) => a + x.sec, 0));
  }
  function histHTML(totals) {
    const row = (a, b) => '<div class="hist-row"><span>' + esc(a) + '</span><span>' + b + '</span></div>';
    if (histMode === 'weeks') {
      return weekTotals(totals, 6).map((w, i) => row(i === 0 ? t().thisWeek : t().weekOf(dayMonth(w.start)), fmtDur(w.sec))).join('');
    }
    const days = Object.keys(totals).filter((k) => totals[k] > 0).sort().reverse().slice(0, 10);
    return days.length ? days.map((k) => row(shortDate(new Date(k + 'T12:00:00')), fmtDur(totals[k]))).join('') : row(t().noReading, '');
  }
  /* « 3 h 25 » ou « 25 min » : l'unité en petit */
  function figDur(sec) {
    const tm = Math.floor(sec / 60), h = Math.floor(tm / 60), m = tm % 60;
    const u = (x) => '<small>' + x + '</small>';
    if (isAr()) return h ? arNum(h) + u('س') + (m ? ' ' + arNum(m) + u('د') : '') : arNum(m) + u('د');
    return h ? h + u('h') + (m ? ' ' + pad2(m) : '') : m + u('min');
  }

  function statsHTML() {
    const totals = liveTotals();
    const inProg = withStatus('p').length;
    const tv = QURAN.surahs.reduce((a, s) => a + s.verses.length, 0);
    const lv = withStatus('l').reduce((a, s) => a + s.verses.length, 0);
    const pct = lv ? Math.max(1, Math.round(lv / tv * 100)) : 0;
    const streak = streakOf(totals);
    const week = last7(totals);
    const fig = (big, cap, note) => '<div class="fig"><b>' + big + '</b><span class="cap">' + cap + (note ? '<br>' + note : '') + '</span></div>';
    return '<section>' +
      '<div class="scr-head"><h1 class="title">' + t().statsTitle + '</h1></div>' +
      '<div class="figs">' +
        fig(num(learnedCount()) + '<small>' + t().of114 + '</small>', t().learnedCap, '') +
        fig(num(streak), t().streakCap, t().record(Math.max(state.best, streak))) +
        fig(figDur(Object.values(totals).reduce((a, b) => a + b, 0)), t().totalCap, '') +
      '</div>' +
      '<div class="sec">' +
        '<div class="sec-head"><h2>' + t().shareCap + '</h2><span class="val">' + t().pct(pct) + '</span></div>' +
        '<div class="meter"><i style="width:' + (lv / tv * 100).toFixed(2) + '%"' + (lv ? '' : ' hidden') + '></i></div>' +
        '<p class="cap">' + t().versesShare(lv, tv) + (inProg ? SEP() + t().memoCount(inProg) : '') + '</p>' +
      '</div>' +
      '<div class="sec">' +
        '<div class="sec-head"><h2>' + t().weekCap + '</h2><span class="val" id="week-val" aria-live="polite">' + esc(weekValText(week)) + '</span></div>' +
        '<div id="week">' + weekHTML(week) + '</div>' +
      '</div>' +
      '<div class="sec">' +
        '<div class="sec-head"><h2 id="hist-lbl">' + t().histCap + '</h2>' + segHTML('hist-mode', [
          { v: 'days', label: t().histDays, on: histMode === 'days' }, { v: 'weeks', label: t().histWeeks, on: histMode === 'weeks' }
        ], 'hist-lbl') + '</div>' +
        '<div class="hist" id="hist">' + histHTML(totals) + '</div>' +
      '</div>' +
    '</section>';
  }

  // ── Réglages et options d'affichage ─────────────────────
  function segHTML(action, options, labelId, cls) {
    return '<div class="seg' + (cls ? ' ' + cls : '') + '" role="group"' + (labelId ? ' aria-labelledby="' + labelId + '"' : '') + '>' + options.map((o) =>
      '<button class="seg-btn' + (o.on ? ' on' : '') + '" data-action="' + action + '" data-v="' + o.v + '" aria-pressed="' + !!o.on + '"' +
        (o.lang ? ' lang="' + o.lang + '"' : '') + '>' + esc(o.label) + '</button>'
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

  /* mêmes lignes dans les Réglages et sous la barre du lecteur */
  const sizeRowHTML = () => setRow(t().textSize, stepperHTML('qs-dec', 'qs-inc', t().qsDec, t().qsInc, 'qs-val', qsValHTML()));
  const themeRowHTML = () => setRow(t().themeRow, segHTML('set-theme', [
    { v: 'night', label: t().themeNight, on: state.theme === 'night' }, { v: 'cream', label: t().themeDay, on: state.theme === 'cream' }
  ], 'lbl-theme'), 'lbl-theme');
  const tajRowHTML = () => setRow(t().tajRow, segHTML('set-taj', [
    { v: 'off', label: t().tajOff, on: !state.tajweed }, { v: 'on', label: t().tajOn, on: state.tajweed }
  ], 'lbl-taj'), 'lbl-taj');
  const tajLegendHTML = () => (state.tajweed ? '<div class="tj-legend">' + ['m2', 'm4', 'm6', 'gh', 'ql', 'sl'].map((g) =>
    '<span class="tj-key"><i class="tj-dot tj-' + g + '"></i>' + esc(t().tajLegend[g]) + '</span>').join('') + '</div>' : '');

  function panelHTML() {
    return sizeRowHTML() + themeRowHTML() + tajRowHTML() + tajLegendHTML() +
      (state.view === 'reader' ? '<div class="set-row"><label class="set-label" for="goto">' + t().gotoLabel + '</label>' +
        '<input class="field num" id="goto" type="text" inputmode="numeric" enterkeyhint="go" data-input="goto-verse" placeholder="' + esc(t().gotoPh) + '" autocomplete="off"></div>' : '');
  }

  function settingsHTML() {
    const act = (action, label, note) => '<button class="set-row" data-action="' + action + '"><span class="set-label">' + label +
      (note ? '<span class="set-note">' + esc(note) + '</span>' : '') + '</span>' + CHEV_SVG + '</button>';
    const sec = (title, rows) => '<section class="set-sec"><h2>' + title + '</h2>' + rows + '</section>';
    return '<section>' +
      '<div class="scr-head"><h1 class="title">' + t().setTitle + '</h1></div>' +
      sec(t().grpLook, themeRowHTML() +
        setRow(t().langRow, segHTML('set-lang', [
          { v: 'ar', label: 'العربية', on: isAr(), lang: 'ar' }, { v: 'fr', label: 'Français', on: !isAr(), lang: 'fr' }
        ], 'lbl-lang'), 'lbl-lang')) +
      sec(t().grpReading,
        setRow(t().goalCap, stepperHTML('goal-dec', 'goal-inc', t().goalDec, t().goalInc, 'goal-val', goalValHTML())) +
        sizeRowHTML() +
        '<div class="reader-text qs-preview" lang="ar" dir="rtl" aria-hidden="true">' + bismillahHTML() + '</div>' +
        tajRowHTML() + tajLegendHTML() +
        (state.tajweed ? '<p class="set-note">' + t().tajNote + '</p>' : '')) +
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
    if (!state.view && state.tab === 'settings') rerenderHere();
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
    panelOpen = false; readerPos = null; listScroll = null; pickedDay = null;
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
    $('#toast-slot').appendChild(el);
    announce(msg);
    if (!opts.sticky) setTimeout(() => el.remove(), opts.duration || (toastActs.length ? 5000 : 3500));
  }
  function closeToast() { const el = $('#toast'); if (el) el.remove(); toastActs = []; }
  function announce(msg) {
    const sr = $('#sr-status');
    if (!sr) return;
    sr.textContent = '';
    setTimeout(() => { sr.textContent = msg; }, 60);
  }

  // ── Barre du haut, pied, options d'affichage ────────────
  const tbHTML = (action, label, inner, extra) => '<button class="tb" data-action="' + action + '" aria-label="' + esc(label) + '"' + (extra || '') + '>' + inner + '</button>';
  const pillHTML = () => '<button class="pill" data-action="toggle-run" aria-label="' + esc(t().pillLabel) + '">' + STOP_SVG +
    '<span class="clk" id="pill-clock">' + clockHTML(runningElapsed()) + '</span></button>';

  /* emplacement du chrono dans la barre : icône à l'arrêt (vues plein écran), temps en cours sinon */
  const runSlotHTML = () => (state.runningSince ? pillHTML() : state.view ? tbHTML('toggle-run', t().chronoStart, TIMER_SVG) : '');

  function renderTop() {
    const top = topbarEl;
    top.classList.toggle('root', !state.view);
    if (!state.view) {
      top.innerHTML = tbHTML('theme', t().themeBtn, state.theme === 'night' ? SUN_SVG : MOON_SVG) +
        (state.tab === 'home' ? '<span class="brand" lang="ar" aria-hidden="true">وِرد</span>' : '<span class="run-slot">' + runSlotHTML() + '</span>') +
        tbHTML('lang', t().langBtn, isAr() ? 'FR' : 'ع', ' lang="' + (isAr() ? 'fr' : 'ar') + '"');
      return;
    }
    const s = surahOf(state.view === 'reader' ? state.reader.surah : revSession.surah);
    top.innerHTML = tbHTML('back', t().back, BACK_SVG) +
      '<span class="tb-title" id="bar-title" aria-hidden="true">' + esc(surahLabel(s)) + '</span>' +
      '<span class="run-slot">' + runSlotHTML() + '</span>' +
      tbHTML('panel', t().displayBtn, DISPLAY_SVG, ' aria-expanded="' + panelOpen + '" aria-controls="panel"') +
      (state.view === 'reader' ? tbHTML('review-this', t().testBtn, HIDE_SVG) : '');
    observeTitle();
  }
  function renderPanel() {
    const p = $('#panel'), on = !!state.view && panelOpen;
    p.hidden = !on;
    p.innerHTML = on ? panelHTML() : '';
  }
  function renderFoot() {
    const foot = $('#foot');
    foot.hidden = state.view === 'reader';
    if (state.view === 'session') { renderDock(); return; }
    foot.innerHTML = state.view === 'reader' ? '' : '<nav class="tabbar">' + TABS.map((id) =>
        '<button class="tab' + (state.tab === id ? ' on' : '') + '" data-action="tab" data-tab="' + id + '"' + (state.tab === id ? ' aria-current="page"' : '') + '>' +
          TAB_ICONS[id] + '<span>' + t().tabs[id] + '</span></button>').join('') + '</nav>';
  }
  function renderChrome() {
    const app = $('#app');
    app.classList.toggle('focus-view', !!state.view);
    app.classList.toggle('no-foot', state.view === 'reader');
    renderTop();
    renderPanel();
    renderFoot();
  }

  function applyChrome() {
    const root = document.documentElement;
    root.lang = state.lang;
    root.dir = isAr() ? 'rtl' : 'ltr';
    root.dataset.theme = state.theme;
    const app = $('#app');
    app.style.setProperty('--qs', state.quranScale);
    app.classList.toggle('qs-big', qsLevel() >= 7);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = THEME_COLOR[state.theme];
  }

  // ── Rendu ───────────────────────────────────────────────
  function renderBody() {
    if (!QURAN) return;
    resetArmed = false;
    clearTimeout(resetTimer);
    const html = state.view === 'reader' ? readerHTML : state.view === 'session' ? sessionHTML :
      { home: homeHTML, surahs: surahsHTML, review: reviewHTML, stats: statsHTML, settings: settingsHTML }[state.tab];
    bodyEl.innerHTML = html();
    if (state.view) observeTitle();
    else if (state.tab === 'home') patchHome();
    syncWakeLock();
  }
  function render() { applyChrome(); renderChrome(); renderBody(); }
  /* même écran, mêmes yeux : le contenu change, la position non */
  function rerenderHere() { keepPlace(renderBody); }

  /* le nom de la sourate n'apparaît dans la barre qu'une fois le titre défilé */
  let titleObs = null;
  function observeTitle() {
    if (titleObs) titleObs.disconnect();
    const title = $('#sh-name'), name = $('#bar-title');
    if (!title || !name) return;
    if (!('IntersectionObserver' in window)) { name.classList.add('show'); return; }
    titleObs = new IntersectionObserver((es) => name.classList.toggle('show', !es[es.length - 1].isIntersecting), { root: bodyEl });
    titleObs.observe(title);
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
      pickedDay = null;
      rerenderHere();
    }
    lastTickDay = today;
    if (!state.runningSince) {
      prevTodaySec = null;
      tickId = setTimeout(tick, nextMidnight(Date.now()) - Date.now() + 1000);   // au repos : réveil à minuit
      return;
    }
    const totals = liveTotals();
    const ts = todaySec(totals);
    setClock($('#pill-clock'), runningElapsed());
    if (!state.view && state.tab === 'home') patchHome(totals);
    else if (!state.view && state.tab === 'stats') {
      const m = Math.floor(runningElapsed() / 60);
      if (m !== lastStatsMin && lastStatsMin !== -1) rerenderHere();
      lastStatsMin = m;
    }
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
    const slot = $('.run-slot');
    if (slot) slot.innerHTML = runSlotHTML();
    if (!state.view) {
      if (state.tab === 'home') patchHome();
      else if (state.tab === 'stats') rerenderHere();
    }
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
    const btn = $('#body [data-row="' + n + '"] .st');
    if (btn) {
      btn.innerHTML = dotHTML(next || '');
      btn.setAttribute('aria-label', t().statusBtn(surahLabel(s), t().status[next || 'none']));
    }
    setText($('#learned-sub'), t().surahsSub(learnedCount(), 114));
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
    state.tab = id;
    if (id === 'surahs') query = '';
    pickedDay = null;
    lastStatsMin = -1;
    save();
    renderChrome();
    renderBody();
    bodyEl.scrollTop = 0;
  }
  function showSurahs(f) {
    filter = f; query = ''; sortMode = 'mushaf';
    if (state.tab === 'surahs') { renderBody(); bodyEl.scrollTop = 0; } else goTab('surahs');
  }

  /* avant d'ouvrir une vue : retenir où l'on était */
  function leaveListOrReader() {
    if (state.view === 'reader') { state.reader.verse = currentVerse(); readerPos = bodyEl.scrollTop; }
    else if (!state.view) { listScroll = bodyEl.scrollTop; state.reader = null; readerPos = null; }
  }

  function openReader(n, verse, flash) {
    if (!state.view) leaveListOrReader();      // « sourate suivante » garde la position de la liste
    const kb = hasFocus();
    state.view = 'reader';
    state.reader = { surah: n, verse: verse || 1 };
    readerPos = null;
    panelOpen = false;
    save();
    renderChrome();
    renderBody();
    bodyEl.scrollTop = 0;
    viewVerse = state.reader.verse;
    if (verse > 1) scrollToVerse(verse, flash);
    if (kb) $('#sh-name').focus({ preventScroll: true });
  }

  /* flèche ou glissement : révision → lecteur (si elle en vient) → onglet */
  function goBack() {
    const kb = hasFocus();
    panelOpen = false;
    if (state.view === 'session') {
      if (revSession && revComplete()) revSession = null;
      persistRev();
      if (state.reader) {
        state.view = 'reader';
        save();
        renderChrome();
        renderBody();
        viewVerse = state.reader.verse;
        if (readerPos !== null) bodyEl.scrollTop = readerPos; else scrollToVerse(viewVerse);
        readerPos = null;
        return;
      }
    }
    const n = state.reader ? state.reader.surah : 0;
    state.view = null;
    state.reader = null;
    save();
    renderChrome();
    renderBody();
    if (state.tab !== 'surahs') { bodyEl.scrollTop = 0; return; }
    const row = n && bodyEl.querySelector('[data-row="' + n + '"]');
    if (listScroll !== null) bodyEl.scrollTop = listScroll;
    else if (row) row.scrollIntoView({ block: 'center' });
    listScroll = null;
    if (kb && row) row.querySelector('.srow-main').focus({ preventScroll: true });
  }

  /* le lecteur devient révision : reprend celle en cours sur ce passage, sinon part du verset lu */
  function reviewThis() {
    const n = state.reader.surah;
    const at = currentVerse(), bm = state.bookmark;
    const from = at > 1 ? at : (bm && bm.surah === n ? bm.verse : (state.revCursor[n] || 1));
    const same = revPending() && revSession.surah === n && (from >= revSession.from && from <= revSession.to);
    const prev = !same && revSession ? revSession : null;
    if (!same) revSession = makeSession(n, from, true);
    enterSession(same && revDoneCount() > 1);
    if (prev) offerUndoRev(prev);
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
    'back': goBack,
    'toggle-run': toggleRun,
    'panel': () => {
      panelOpen = !panelOpen;
      $('[data-action="panel"]').setAttribute('aria-expanded', String(panelOpen));
      renderPanel();
    },

    // accueil
    'resume': () => { if (state.bookmark) openReader(state.bookmark.surah, state.bookmark.verse, true); },
    'memorize': () => {
      const p = withStatus('p'), bm = state.bookmark;
      if (p.length === 1) openReader(p[0].n, bm && bm.surah === p[0].n ? bm.verse : 0, true);
      else showSurahs('p');
    },
    'go-surahs': () => showSurahs('all'),

    // liste
    'cycle': (el) => cycleSurah(Number(el.dataset.n)),
    'filter': (el) => { filter = el.dataset.f; renderBody(); },
    'sort-next': () => { sortMode = { mushaf: 'length', length: 'status', status: 'mushaf' }[sortMode]; renderBody(); },
    'clear-search': (el) => {
      query = '';
      const i = $('[data-input="search"]');
      i.value = '';
      i.focus();
      el.hidden = true;
      refreshList();
    },
    'open-surah': (el) => openReader(Number(el.dataset.n)),

    // lecteur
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
    'set-status': (el) => { setSurahStatus(state.reader.surah, el.dataset.v === 'none' ? undefined : el.dataset.v, false); pressSeg(el); },
    'review-this': reviewThis,

    // révision
    'draw': () => {
      if (justDone()) return;
      const prev = revSession;
      if (!drawSurah()) return;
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
    'close-rev': () => { if (!justDone()) goBack(); },
    'reveal-verse': (el) => revealVerse(Number(el.dataset.v)),
    'reveal-next': () => revealVerse(nextMasked()),
    'reveal-all': () => {
      const s = surahOf(revSession.surah);
      keepPlace(() => {
        revSession.revealed = revSession.revealed.map(() => true);
        document.querySelectorAll('#body .verse-seg.masked').forEach((seg) => unmask(seg, s));
      });
      completeRev();
      persistRev();
      renderFoot();
    },

    // statistiques
    'pick-day': (el) => {
      const i = Number(el.dataset.i);
      pickedDay = pickedDay === i ? null : i;
      document.querySelectorAll('.wday').forEach((b, k) => b.setAttribute('aria-pressed', String(pickedDay === k)));
      setText($('#week-val'), weekValText(last7(liveTotals())));
    },
    'hist-mode': (el) => { histMode = el.dataset.v; pressSeg(el); $('#hist').innerHTML = histHTML(liveTotals()); },

    // apparence et réglages
    'theme': () => setTheme(state.theme === 'night' ? 'cream' : 'night'),
    'set-theme': (el) => setTheme(el.dataset.v),
    'lang': () => setLang(isAr() ? 'fr' : 'ar'),
    'set-lang': (el) => setLang(el.dataset.v),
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
    },
    'dismiss-toast': closeToast,
    'retry': boot
  };

  function setTheme(v) {
    state.theme = v;
    save();
    applyChrome();
    if (!state.view) renderTop();
    const b = $('[data-action="set-theme"][data-v="' + v + '"]');
    if (b) pressSeg(b);
  }
  function setLang(v) {
    state.lang = v;
    save();
    applyChrome();
    renderChrome();
    rerenderHere();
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
    readerPos = null;                         // position en pixels : plus valable à une autre taille
    save();
    const v = $('#qs-val');
    if (v) v.innerHTML = qsValHTML();
  }
  function setTajweed(on) {
    state.tajweed = on;
    save();
    const show = () => { renderPanel(); rerenderHere(); };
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
    const refocus = focusSelector(el);
    act(el);
    restoreFocus(refocus);
  });

  document.addEventListener('keydown', (e) => {
    const tg = e.target;
    if (e.key === 'Escape' && state.view) {
      if (panelOpen) ACTIONS.panel(); else goBack();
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
    if (!state.view) rerenderHere(); else paintBookmark();
    tick();
  });

  bodyEl.addEventListener('scroll', trackScroll, { passive: true });

  /* rotation de l'écran : le texte se recompose, on reste sur le même verset */
  let lastWidth = window.innerWidth;
  window.addEventListener('resize', () => {
    if (window.innerWidth === lastWidth) return;     // clavier iOS : la largeur ne change pas
    lastWidth = window.innerWidth;
    if (!state.view || !QURAN) return;
    clearTimeout(trackTimer);
    if (viewVerse > (state.view === 'session' ? revSession.from : 1)) scrollToVerse(viewVerse);
  });

  // ── Gestes : glisser pour revenir, pincer pour agrandir le texte ──
  let swipe = null, pinch = null;
  const spread = (e) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  appEl.addEventListener('touchstart', (e) => {
    swipe = pinch = null;
    if (!state.view) return;
    if (e.touches.length === 1 && !(e.target.closest && e.target.closest('input'))) {
      swipe = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
    } else if (e.touches.length === 2) {
      pinch = { d: spread(e), scale: state.quranScale };
    }
  }, { passive: true });
  appEl.addEventListener('touchmove', (e) => {
    if (!pinch || e.touches.length !== 2) return;
    const scale = Math.min(2, Math.max(1, pinch.scale * spread(e) / pinch.d));
    setTextLevel(Math.round((scale - 1) * (QS_LEVELS - 1) + 1));
  }, { passive: true });
  appEl.addEventListener('touchcancel', () => { swipe = pinch = null; }, { passive: true });
  appEl.addEventListener('touchend', (e) => {
    const s = swipe;
    swipe = null;
    if (!s || pinch || !state.view || !e.changedTouches.length) return;
    const dx = e.changedTouches[0].clientX - s.x, dy = Math.abs(e.changedTouches[0].clientY - s.y);
    // geste franchement horizontal uniquement (une diagonale en lisant ne ferme rien)
    if (Date.now() - s.t > 700 || Math.abs(dx) < 70 || dy > 45 || Math.abs(dx) < 2.5 * dy) return;
    // de gauche à droite dans les deux langues ; l'arabe accepte aussi le sens d'iOS en écriture droite-gauche
    if (dx > 0 || isAr()) goBack();
  }, { passive: true });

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
        renderChrome();
        renderBody();
        placeView();
        if (state.view) {
          const y = bodyEl.scrollTop;
          font.then(() => { if (Math.abs(bodyEl.scrollTop - y) < 2) placeView(); });
        }
        lastTickDay = dayKey(new Date());
        tick();
        checkStaleRun();
        if (state.tajweed) {
          loadTajweed().then(() => { if (state.view || state.tab === 'settings') rerenderHere(); }).catch(() => {});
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
