/* EGO FOCUS — core logic (no DOM). Port of the iOS app's Swift logic.
   Works in the browser (window.EGOCore) and in Node (module.exports) for tests. */
(function (root) {
  'use strict';

  // ---------- Dates ----------
  const D = {
    startOfDay(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; },
    addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; },
    addMinutes(d, n) { return new Date(d.getTime() + n * 60000); },
    daysInMonth(y, m) { return new Date(y, m + 1, 0).getDate(); },
    sameDay(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); },
    atTime(day, h, m) { const x = new Date(day); x.setHours(h, m, 0, 0); return x; },
    startOfMonth(d) { return new Date(d.getFullYear(), d.getMonth(), 1); },
    addMonths(d, n) { return new Date(d.getFullYear(), d.getMonth() + n, 1); },
    startOfWeek(d) { const s = D.startOfDay(d); return D.addDays(s, -s.getDay()); }, // Sunday
    suggestedDue(now) {
      const h = now.getHours();
      if (h >= 22) return D.atTime(D.addDays(now, 1), 9, 0);
      const x = new Date(now); x.setHours(h + 1, 0, 0, 0); return x;
    }
  };

  // ---------- Recurrence ----------
  // Flexible options (5.0), all optional: x = { every: N (every N days /
  // weeks / months), days: [0..6] (weekly on these weekdays, Sunday = 0),
  // last: true (monthly on the last day of the month) }. A task stores them
  // as recEvery / recDays / recLast; Recurrence.of(task) builds x.
  const DAY_NAMES = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
  const Recurrence = {
    of(t) { return t ? { every: t.recEvery, days: t.recDays, last: t.recLast } : {}; },
    every(x) { const n = Math.floor(+(x && x.every) || 1); return Math.min(99, Math.max(1, n)); },
    days(x) {
      const d = x && Array.isArray(x.days) ? [...new Set(x.days.map(Number).filter(n => n >= 0 && n <= 6))].sort((a, b) => a - b) : [];
      return d.length ? d : null;
    },
    dateIn(year, month, day, h, m) {
      const count = D.daysInMonth(year, month);
      return new Date(year, month, Math.min(Math.max(day, 1), count), h, m, 0, 0);
    },
    next(date, rule, anchorDay, x) {
      const every = Recurrence.every(x);
      switch (rule) {
        case 'daily': return D.addDays(date, every);
        case 'weekly': {
          const days = Recurrence.days(x);
          if (!days) return D.addDays(date, 7 * every);
          const wd = date.getDay(), later = days.find(d => d > wd);
          if (later != null) return D.addDays(date, later - wd);
          return D.addDays(date, (7 - wd) + 7 * (every - 1) + days[0]);
        }
        case 'monthly': {
          const nm = D.addMonths(date, every);
          const day = x && x.last ? D.daysInMonth(nm.getFullYear(), nm.getMonth()) : (anchorDay > 0 ? anchorDay : date.getDate());
          return Recurrence.dateIn(nm.getFullYear(), nm.getMonth(), day, date.getHours(), date.getMinutes());
        }
        default: return date;
      }
    },
    nextOccurrence(date, after, rule, anchorDay, x) {
      if (rule === 'none') return date;
      let r = Recurrence.next(date, rule, anchorDay, x), guard = 0;
      while (r <= after && guard++ < 5000) r = Recurrence.next(r, rule, anchorDay, x);
      return r;
    },
    occursOn(day, start, rule, anchorDay, x) {
      const d = D.startOfDay(day), s = D.startOfDay(start);
      if (rule === 'none') return d.getTime() === s.getTime();
      if (d < s) return false;
      const every = Recurrence.every(x);
      if (rule === 'daily') return Math.round((d - s) / 86400000) % every === 0;
      if (rule === 'weekly') {
        const days = Recurrence.days(x);
        if (!(days ? days.includes(day.getDay()) : day.getDay() === start.getDay())) return false;
        return Math.round((D.startOfWeek(day) - D.startOfWeek(start)) / (7 * 86400000)) % every === 0;
      }
      if (rule === 'monthly') {
        const months = (day.getFullYear() - start.getFullYear()) * 12 + day.getMonth() - start.getMonth();
        if (months % every !== 0) return false;
        const dim = D.daysInMonth(day.getFullYear(), day.getMonth());
        if (x && x.last) return day.getDate() === dim;
        const anchor = anchorDay > 0 ? anchorDay : start.getDate();
        return day.getDate() === Math.min(anchor, dim);
      }
      return false;
    },
    // Move a due date onto the rule (weekly days / last day of month), keeping the time.
    align(date, rule, x) {
      const days = rule === 'weekly' ? Recurrence.days(x) : null;
      if (days && !days.includes(date.getDay())) { let d = new Date(date); for (let i = 0; i < 7 && !days.includes(d.getDay()); i++) d = D.addDays(d, 1); return d; }
      if (rule === 'monthly' && x && x.last) { const d = new Date(date); d.setDate(D.daysInMonth(d.getFullYear(), d.getMonth())); return d; }
      return date;
    },
    // Clean option fields to store on a task.
    clean(rule, x) {
      if (rule === 'none' || !rule) return { recEvery: 1, recDays: null, recLast: false };
      return { recEvery: Recurrence.every(x), recDays: rule === 'weekly' ? Recurrence.days(x) : null, recLast: rule === 'monthly' && !!(x && x.last) };
    },
    // Arabic label: «يومياً», «كل يومين», «كل أحد وأربعاء», «كل أسبوعين»,
    // «آخر يوم في كل شهر», «كل 3 شهور»…
    label(rule, x) {
      const n = Recurrence.every(x), days = Recurrence.days(x);
      const many = (k, two, few, one) => k === 2 ? two : k <= 10 ? `كل ${k} ${few}` : `كل ${k} ${one}`;
      if (rule === 'daily') return n === 1 ? 'يومياً' : many(n, 'كل يومين', 'أيام', 'يوم');
      if (rule === 'weekly') {
        const unit = n === 1 ? '' : many(n, 'كل أسبوعين', 'أسابيع', 'أسبوع');
        if (days && (days.length > 1 || n === 1)) { const list = days.map(d => DAY_NAMES[d]).join(' و'); return n === 1 ? 'كل ' + list : unit + ': ' + list; }
        return n === 1 ? 'أسبوعياً' : unit;
      }
      if (rule === 'monthly') {
        if (x && x.last) return n === 1 ? 'آخر يوم في كل شهر' : 'آخر يوم ' + many(n, 'كل شهرين', 'شهور', 'شهر');
        return n === 1 ? 'شهرياً' : many(n, 'كل شهرين', 'شهور', 'شهر');
      }
      return 'بدون تكرار';
    },
    DAY_NAMES
  };

  // ---------- Arabic parser ----------
  const NUMBER_WORDS = {
    'واحد': 1, 'واحده': 1, 'الواحده': 1,
    'اتنين': 2, 'اثنين': 2, 'ثنتين': 2, 'اثنتين': 2, 'تنتين': 2,
    'تلاته': 3, 'ثلاثه': 3, 'ثلاث': 3, 'تلات': 3,
    'اربعه': 4, 'اربع': 4, 'خمسه': 5, 'خمس': 5, 'سته': 6, 'ست': 6, 'سبعه': 7, 'سبع': 7,
    'تمانيه': 8, 'ثمانيه': 8, 'ثماني': 8, 'ثمان': 8, 'تمن': 8, 'تسعه': 9, 'تسع': 9,
    'عشره': 10, 'عشر': 10,
    'حداشر': 11, 'احدعشر': 11, 'احد عشر': 11, 'احدي عشر': 11, 'احدي عشره': 11,
    'اتناشر': 12, 'اطناشر': 12, 'اثنا عشر': 12, 'اثني عشر': 12, 'اثنتا عشره': 12, 'اثنتي عشره': 12,
    'الاولي': 1, 'الثانيه': 2, 'الثالثه': 3, 'الرابعه': 4, 'الخامسه': 5, 'السادسه': 6,
    'السابعه': 7, 'الثامنه': 8, 'التاسعه': 9, 'العاشره': 10,
    'الحاديه عشر': 11, 'الحاديه عشره': 11, 'الثانيه عشر': 12, 'الثانيه عشره': 12
  };
  const NUM = '(\\d{1,2}|(?:' + Object.keys(NUMBER_WORDS).sort((a, b) => b.length - a.length).join('|') + ')(?![\\p{L}]))';
  const PERIOD_WORDS = 'صباحا|صباح|الصباح|الصبح|صبحا|فجرا|الفجر|فجر|ظهرا|الظهر|ظهر|بعد الظهر|عصرا|العصر|عصر|مساء|مساءا|المساء|المسا|مسا|مغربا|المغرب|ليلا|الليل|بالليل|بليل|am|pm|ص|م';
  const WEEKDAYS = [['احد', 0], ['اثنين', 1], ['اتنين', 1], ['ثلاثاء', 2], ['ثلاثا', 2], ['تلات', 2],
    ['اربعاء', 3], ['اربعا', 3], ['اربع', 3], ['خميس', 4], ['جمعه', 5], ['سبت', 6]];
  const WD = WEEKDAYS.map(x => x[0]).join('|');
  const MONTHS = [['يناير', 1], ['كانون الثاني', 1], ['فبراير', 2], ['شباط', 2], ['مارس', 3], ['اذار', 3],
    ['ابريل', 4], ['نيسان', 4], ['مايو', 5], ['ايار', 5], ['يونيو', 6], ['حزيران', 6], ['يوليو', 7], ['تموز', 7],
    ['اغسطس', 8], ['اب', 8], ['سبتمبر', 9], ['ايلول', 9], ['اكتوبر', 10], ['تشرين الاول', 10],
    ['نوفمبر', 11], ['تشرين الثاني', 11], ['ديسمبر', 12], ['كانون الاول', 12]];
  const MONTH_P = MONTHS.map(x => x[0]).sort((a, b) => b.length - a.length).join('|');
  const NEXT_WORDS = 'الجاي|الجايه|القادم|القادمه|المقبل|المقبله|اللي\\s*جاي';
  const ALLOWED_OFFSETS = [0, 15, 30, 60, 1440];

  const w = p => '(?<![\\p{L}\\p{N}])(?:' + p + ')(?![\\p{L}\\p{N}])';
  const number = t => { if (t == null) return null; t = t.trim(); if (!t) return null; return /^\d+$/.test(t) ? parseInt(t, 10) : (NUMBER_WORDS[t] ?? null); };
  const weekday = t => { const f = WEEKDAYS.find(x => x[0] === t); return f ? f[1] : null; };

  function periodFrom(word) {
    if (!word) return null;
    const x = word.trim().toLowerCase();
    if (!x) return null;
    if (x === 'بعد الظهر') return 'afternoon';
    if (x.includes('صب') || x.includes('فجر') || x === 'am' || x === 'ص') return 'morning';
    if (x.includes('ظهر')) return 'noon';
    if (x.includes('عصر')) return 'afternoon';
    if (x.includes('ليل')) return 'night';
    if (x.includes('مس') || x.includes('مغرب') || x === 'pm' || x === 'م') return 'evening';
    return null;
  }

  function clean(text) {
    let out = '';
    for (const ch of text) {
      const c = ch.codePointAt(0);
      if ((c >= 0x064B && c <= 0x0652) || c === 0x0670 || c === 0x0640) continue;
      if (c >= 0x0660 && c <= 0x0669) { out += String.fromCharCode(c - 0x0660 + 48); continue; }
      if (c >= 0x06F0 && c <= 0x06F9) { out += String.fromCharCode(c - 0x06F0 + 48); continue; }
      if (c === 0x060C) { out += ','; continue; }
      out += ch;
    }
    return out.replace(/\n/g, ' ').trim();
  }

  function normalizeLetters(text) { // one-to-one, keeps UTF-16 length
    const map = { 'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ٱ': 'ا', 'ى': 'ي', 'ة': 'ه', 'ؤ': 'و', 'ئ': 'ي' };
    let out = '';
    for (const ch of text) {
      if (map[ch]) out += map[ch];
      else if (ch >= 'A' && ch <= 'Z') out += ch.toLowerCase();
      else out += ch;
    }
    return out;
  }

  class Engine {
    constructor(input, now) {
      this.now = now;
      const cleaned = clean(input.trim());
      this.base = cleaned;
      this.norm = normalizeLetters(cleaned);
      this.dayOffset = null; this.explicitDay = null; this.weekdayTarget = null; this.relativeDate = null;
      this.hour = null; this.minute = 0; this.period = null; this.timeIsApproximate = false;
      this.recurrence = 'none'; this.monthlyDay = null; this.reminderOffsets = []; this.hasReminderVerb = false;
      this.recEvery = 1; this.recDays = null; this.recLast = false;
      // Voice keywords (3.6): priority/difficulty, category, top-3,
      // explicit no-recurrence and reminder-off, all stripped from title.
      this.priority = null; this.category = null; this.top3 = false;
      this.reminderOff = false; this.recurrenceExplicit = false;
      this.issues = []; this.hints = []; this.nextWeekRequested = false; this.weekdayNext = false;
    }

    take(pattern) {
      const re = new RegExp(pattern, 'iu');
      const m = re.exec(this.norm);
      if (!m) return null;
      const blank = ' '.repeat(m[0].length);
      this.norm = this.norm.slice(0, m.index) + blank + this.norm.slice(m.index + m[0].length);
      this.base = this.base.slice(0, m.index) + blank + this.base.slice(m.index + m[0].length);
      return Array.from(m, g => (g === undefined ? null : g));
    }

    run(defaultOffsets) {
      this.parseKeywords();
      this.parseRelativeTime();
      this.parseReminderOffsets();
      this.parseClockTime();
      this.parseRecurrence();
      this.parseDates();
      this.parseStandalonePeriod();
      this.removeCommandWords();
      let title = this.buildTitle();
      if (!title) this.issues.push('لم أتمكن من تحديد عنوان المهمة، اكتبه بنفسك.');
      let [date, dateDetected, timeDetected] = this.resolveDate();
      if (this.recLast && date < this.now) { // last day of this month already passed: next month's
        const nm = D.addMonths(date, 1); date = new Date(nm.getFullYear(), nm.getMonth(), D.daysInMonth(nm.getFullYear(), nm.getMonth()), date.getHours(), date.getMinutes());
      }
      let offsets = this.reminderOff ? [] : (this.reminderOffsets.length ? this.reminderOffsets : (this.hasReminderVerb ? [0] : defaultOffsets));
      if (dateDetected && timeDetected && date < this.now && !this.relativeDate) {
        this.issues.push('الموعد المفهوم في الماضي، راجع التاريخ والوقت.');
      }
      const anchor = this.monthlyDay ?? date.getDate();
      if (this.recurrence === 'monthly' && anchor > 28) {
        this.hints.push('في الأشهر الأقصر من اليوم ' + anchor + ' ستظهر المهمة في آخر يوم من الشهر.');
      }
      return {
        title, date, recurrence: this.recurrence,
        reminderOffsets: [...new Set(offsets)].sort((a, b) => a - b),
        dateDetected, timeDetected, issues: this.issues, hints: this.hints,
        needsClarification: this.issues.length > 0,
        priority: this.priority, category: this.category, top3: this.top3,
        reminderOff: this.reminderOff,
        recurrenceExplicit: this.recurrenceExplicit || this.recurrence !== 'none',
        recEvery: this.recEvery, recDays: this.recDays, recLast: this.recLast,
        reminderExplicit: this.reminderOff || this.reminderOffsets.length > 0 || this.hasReminderVerb,
        keywordDetected: !!(this.priority || this.category || this.top3 || this.reminderOff || this.recurrenceExplicit)
      };
    }

    // Spoken keywords for a complete task (3.6). Runs first so phrases
    // like «مش مستعجلة» (low) win over «مستعجلة» (urgent), «ما تتكررش»
    // wins over recurrence, and «أهم مهمة» is taken whole. Every matched
    // phrase is blanked out of the title; the preview chip shows all of it.
    parseKeywords() {
      // Reminder off: «بدون تذكير», «ما تذكرنيش», «من غير تذكير».
      if (this.take(w('بدون\\s*تذكير|من\\s*غير\\s*تذكير|ما\\s*تذكرنيش|لا\\s*تذكرني|مش\\s*عايز\\s*تذكير')))
        this.reminderOff = true;
      // Explicit no recurrence: «مرة واحدة», «بدون تكرار», «ما تتكررش».
      if (this.take(w('مره\\s*واحده|بدون\\s*تكرار|ما\\s*تتكررش|لا\\s*تتكرر|مش\\s*متكرره|غير\\s*متكرره'))) {
        this.recurrence = 'none'; this.recurrenceExplicit = true;
      }
      // «تتكرر كل شهر» — the verb itself is a keyword, not title text.
      this.take(w('تتكرر|يكرر') + '(?=\\s*كل)');
      // Top-3 star: «أهم مهمة», «من أهم 3».
      if (this.take(w('من\\s*اهم\\s*(?:3|ثلاثه|تلاته)|اهم\\s*مهمه|اهم\\s*(?:3|ثلاثه|تلاته)')))
        this.top3 = true;
      // Category only when clearly phrased: «تصنيف شغل», «تصنيفها صحة»…
      const cat = this.take(w('تصنيف(?:ها|ه)?\\s*(شغل|عمل|شخصي|بيت|صحه|ماليه|فلوس|تعلم|دراسه|اخري)'));
      if (cat) this.category = { 'شغل': 'work', 'عمل': 'work', 'شخصي': 'personal', 'بيت': 'personal',
        'صحه': 'health', 'ماليه': 'finance', 'فلوس': 'finance', 'تعلم': 'learning', 'دراسه': 'learning', 'اخري': 'other' }[cat[1]];
      // Priority / difficulty. Low phrases first («مش مستعجلة» contains
      // «مستعجلة»); «مهمة/مهم» alone counts only next to another keyword
      // or at the end, so «مهمة الجرد» keeps its title word.
      if (this.take(w('مش\\s*مستعجله|مش\\s*مستعجل|غير\\s*مستعجله|اولويه\\s*منخفضه|اولويه\\s*قليله|بسيطه|بسيط|سهله|سهل|مش\\s*مهمه|مش\\s*مهم')))
        this.priority = 'low';
      else if (this.take(w('عاجله|عاجل|ضروري\\s*جدا|ضروريه\\s*جدا|مستعجله\\s*جدا|مستعجل\\s*جدا|اولويه\\s*قصوي|طارئه|طارئ')))
        this.priority = 'urgent';
      else if (this.take(w('اولويه\\s*عاليه|اولويه\\s*مرتفعه|مهمه\\s*جدا|مهم\\s*جدا|صعبه|صعب')))
        this.priority = 'high';
      else if (this.take('(?<![\\p{L}\\p{N}])(?:مهمه|مهم)(?=\\s+(?:تتكرر|كل|ذكرني|تصنيف|بدون|مره)|\\s*$)'))
        this.priority = 'high';
      else if (this.take(w('اولويه\\s*عاديه|عاديه|عادي')))
        this.priority = 'normal';
      // «مهمة صعبة تتكرر…»: once a priority keyword matched, a neighbouring
      // «مهمة/مهم» or a second difficulty word is keyword filler, not title.
      if (this.priority) {
        this.take('(?<![\\p{L}\\p{N}])(?:مهمه|مهم)(?=\\s+(?:تتكرر|كل|ذكرني|تصنيف|بدون|مره)|\\s*$)');
        this.take(w('صعبه|صعب|سهله|سهل|بسيطه|بسيط|عاجله|عاجل'));
        this.take(w('مش\\s*مستعجله|مش\\s*مستعجل|غير\\s*مستعجله|مش\\s*مهمه|مش\\s*مهم'));
      }
      if (this.recurrenceExplicit)
        this.take(w('مره\\s*واحده|بدون\\s*تكرار|ما\\s*تتكررش|لا\\s*تتكرر|مش\\s*متكرره|غير\\s*متكرره'));
      if (this.reminderOff)
        this.take(w('بدون\\s*تذكير|من\\s*غير\\s*تذكير|ما\\s*تذكرنيش|لا\\s*تذكرني'));
    }

    parseRelativeTime() {
      let minutes = null, g;
      if ((g = this.take(w('(?:بعد|خلال)\\s*' + NUM + '\\s*(?:دقيقه|دقايق|دقائق|دقيقة)')))) minutes = number(g[1]);
      else if ((g = this.take(w('(?:بعد|خلال)\\s*(نص|نصف|ربع)\\s*ساعه')))) minutes = g[1] === 'ربع' ? 15 : 30;
      else if ((g = this.take(w('(?:بعد|خلال)\\s*(ساعتين|ساعه)')))) minutes = g[1] === 'ساعتين' ? 120 : 60;
      else if ((g = this.take(w('(?:بعد|خلال)\\s*' + NUM + '\\s*(?:ساعات|ساعه)')))) { const n = number(g[1]); minutes = n == null ? null : n * 60; }
      if (minutes && minutes > 0) this.relativeDate = D.addMinutes(this.now, minutes);
    }

    parseClockTime() {
      if (this.relativeDate) return;
      const minutePart = '(?:\\s*[:.]\\s*(\\d{2}))?';
      const fraction = '(?:\\s*(و\\s*(?:نص|النص|نصف|النصف|ربع|الربع|ثلث|الثلث|\\d{1,2}\\s*(?:دقيقه|دقايق|دقائق|د)?)|الا\\s*(?:ربع|الربع|ثلث|الثلث|\\d{1,2}\\s*(?:دقيقه|دقايق|دقائق|د)?)))?';
      const periodPart = '(?:\\s*(?:في\\s*|ب)?(' + PERIOD_WORDS + ')(?![\\p{L}]))';
      let g;
      if ((g = this.take('(?<![\\p{L}])(?:ال)?ساعه\\s*' + NUM + minutePart + fraction + periodPart + '?'))) return this.applyTime(g[1], g[2], g[3], g[4]);
      if ((g = this.take('(?<![\\p{L}\\p{N}/])' + NUM + minutePart + fraction + periodPart))) return this.applyTime(g[1], g[2], g[3], g[4]);
      if ((g = this.take('(?<![\\p{N}/])(\\d{1,2}):(\\d{2})(?![\\p{N}])' + periodPart + '?'))) return this.applyTime(g[1], g[2], null, g[3]);
      // Bare fraction time with no «الساعة» and no period word, the way it
      // is dictated: «اجتماع بكرة 9 ونص», «اتصال 10 وربع», «10 إلا ربع».
      // The fraction is required, so a plain number in a title («شراء 3 كتب»)
      // is never read as a time; the preview chip shows the interpretation.
      const fracReq = '(\\s*(?:و\\s*(?:نص|النص|نصف|النصف|ربع|الربع|ثلث|الثلث)|الا\\s*(?:ربع|الربع|ثلث|الثلث)))';
      if ((g = this.take('(?<![\\p{L}\\p{N}/])' + NUM + fracReq + periodPart + '?'))) return this.applyTime(g[1], null, g[2], g[3]);
      // Bare hour glued to a date phrase: «اجتماع بكرة 9», «اجتماع 9 بكرة»,
      // «جرد 27/12 10». Only the hour token is consumed; the date phrase
      // stays for parseDates. A number elsewhere in the title is untouched.
      const datePhrase = '(?:بعد\\s*(?:بكره|بكرا|غد|الغد)|بكره|بكرا|غدا|الغد|اليوم|النهارده|انهارده|(?:يوم\\s*(?:ال)?|ال)(?:' + WD + ')(?:\\s*(?:' + NEXT_WORDS + '))?|\\d{1,2}\\s*[/\\-]\\s*\\d{1,2}(?:\\s*[/\\-]\\s*\\d{2,4})?)';
      const bareHour = '(\\d{1,2}|' + Object.keys(NUMBER_WORDS).sort((a, b) => b.length - a.length).join('|') + ')';
      let m = new RegExp('(?<![\\p{L}\\p{N}])(?:' + datePhrase + ')\\s+(?:الساعه\\s*)?' + bareHour + '(?![\\p{L}\\p{N}])', 'iu').exec(this.norm);
      const hourLast = !!m; // hour after the date phrase is the last token
      if (!m) m = new RegExp('(?<![\\p{L}\\p{N}/])' + bareHour + '\\s+(?:' + datePhrase + ')(?![\\p{L}\\p{N}])', 'iu').exec(this.norm);
      if (m) {
        const h = number(m[1]);
        if (h != null && h >= 1 && h <= 12) {
          const at = m.index + (hourLast ? m[0].lastIndexOf(m[1]) : m[0].indexOf(m[1]));
          const blank = ' '.repeat(m[1].length);
          this.norm = this.norm.slice(0, at) + blank + this.norm.slice(at + m[1].length);
          this.base = this.base.slice(0, at) + blank + this.base.slice(at + m[1].length);
          this.applyTime(m[1], null, null, null);
        }
      }
    }

    applyTime(hourTok, minTok, fraction, periodWord) {
      let h = number(hourTok); if (h == null) return;
      let m = minTok ? parseInt(minTok, 10) : 0;
      if (fraction && fraction.trim()) {
        const f = fraction.trim(); const digits = parseInt(f.replace(/\D/g, '') || '0', 10);
        if (f.startsWith('الا')) {
          const minus = f.includes('ربع') ? 15 : (f.includes('ثلث') ? 20 : digits);
          h = h === 0 ? 23 : h - 1; m = 60 - minus;
        } else if (f.includes('نص')) m = 30;
        else if (f.includes('ربع')) m = 15;
        else if (f.includes('ثلث')) m = 20;
        else m = digits;
      }
      if (h < 0 || h > 24 || m < 0 || m > 59) { this.issues.push('الوقت المذكور غير صالح، حدّده يدوياً.'); return; }
      this.hour = h === 24 ? 0 : h; this.minute = m; this.period = periodFrom(periodWord);
    }

    parseStandalonePeriod() {
      if (this.take(w('الليله'))) {
        if (this.dayOffset == null && !this.explicitDay && this.weekdayTarget == null) this.dayOffset = 0;
        if (!this.period) this.period = 'evening';
      }
      if (this.period) return;
      const g = this.take(w('الصبح|الصباح|صباحا|الفجر|فجرا|الظهر|ظهرا|بعد الظهر|العصر|عصرا|المغرب|المساء|مساء|بالليل|ليلا'));
      if (!g) return;
      this.period = periodFrom(g[0]);
      if (this.hour == null) {
        const word = g[0];
        switch (this.period) {
          case 'morning': this.hour = word.includes('فجر') ? 5 : 9; break;
          case 'noon': this.hour = 12; break;
          case 'afternoon': this.hour = 15; this.minute = 30; break;
          case 'evening': this.hour = word.includes('مغرب') ? 18 : 19; break;
          case 'night': this.hour = 21; break;
        }
        this.timeIsApproximate = true;
      }
    }

    parseReminderOffsets() {
      const before = 'قبل(?:ها|ه|الموعد|\\s*الموعد)?\\s*(?:ب)?\\s*';
      let found = true, g;
      while (found) {
        found = false;
        if ((g = this.take(w(before + '(\\d{1,4})\\s*(?:دقيقه|دقايق|دقائق|د)')))) { this.addOffset(parseInt(g[1], 10)); found = true; }
        else if (this.take(w(before + '(?:ربع|الربع)\\s*ساعه'))) { this.addOffset(15); found = true; }
        else if (this.take(w(before + '(?:نص|نصف)\\s*ساعه'))) { this.addOffset(30); found = true; }
        else if (this.take(w(before + '(?:ساعه|بساعه)'))) { this.addOffset(60); found = true; }
        else if (this.take(w(before + '(?:يوم|بيوم)'))) { this.addOffset(1440); found = true; }
      }
    }

    addOffset(min) {
      if (ALLOWED_OFFSETS.includes(min)) { this.reminderOffsets.push(min); return; }
      const nearest = ALLOWED_OFFSETS.reduce((a, b) => (Math.abs(b - min) < Math.abs(a - min) ? b : a));
      this.reminderOffsets.push(nearest);
      this.hints.push('تم تقريب التذكير إلى ' + reminderLabel(nearest) + '.');
    }

    parseRecurrence() {
      let g;
      // Flexible rules first (5.0): several weekdays, every N units, last day of month.
      const wdOne = '(?:يوم\\s*)?(?:ال)?(?:' + WD + ')';
      if ((g = this.take(w('كل\\s*' + wdOne + '(?:\\s*(?:و|،|,)\\s*' + wdOne + ')+')))) {
        const found = [...g[0].matchAll(new RegExp('(?:ال)?(' + WD + ')(?![\\p{L}])', 'gu'))].map(m => weekday(m[1])).filter(d => d != null);
        this.recurrence = 'weekly'; this.recDays = [...new Set(found)].sort((a, b) => a - b);
        const fh = this.finalHour();
        let best = null, bestDelta = 99;
        for (const d of this.recDays) {
          let delta = (d - this.now.getDay() + 7) % 7;
          if (delta === 0 && !(fh != null && D.atTime(this.now, fh, this.minute) > this.now)) delta = 7;
          if (delta < bestDelta) { bestDelta = delta; best = d; }
        }
        this.weekdayTarget = best;
        return;
      }
      if ((g = this.take(w('(?:(?:اخر|نهايه)\\s*(?:يوم\\s*)?(?:في|من)?\\s*كل\\s*(?:ال)?شهر|كل\\s*(?:اخر|نهايه)\\s*(?:يوم\\s*)?(?:في|من)?\\s*(?:ال)?شهر)')))) {
        this.recurrence = 'monthly'; this.recLast = true;
        const n = this.now; this.explicitDay = new Date(n.getFullYear(), n.getMonth(), D.daysInMonth(n.getFullYear(), n.getMonth()));
        return;
      }
      if ((g = this.take(w('كل\\s*(يومين|اسبوعين|شهرين)')))) {
        this.recurrence = { 'يومين': 'daily', 'اسبوعين': 'weekly', 'شهرين': 'monthly' }[g[1]]; this.recEvery = 2; return;
      }
      if ((g = this.take(w('كل\\s*' + NUM + '\\s*(يوم|ايام|اسبوع|اسابيع|شهر|شهور|اشهر)')))) {
        const k = number(g[1]), u = g[2];
        if (k && k >= 1 && k <= 99) {
          this.recurrence = u.startsWith('يوم') || u === 'ايام' ? 'daily' : u.includes('اسب') ? 'weekly' : 'monthly';
          this.recEvery = k; return;
        }
      }
      if ((g = this.take(w('كل\\s*(?:يوم\\s*)?(?:ال)?(' + WD + ')')))) { this.recurrence = 'weekly'; this.weekdayTarget = weekday(g[1]); }
      else if ((g = this.take(w('(?:يوم\\s*)?(\\d{1,2})\\s*من\\s*كل\\s*شهر')))) { this.recurrence = 'monthly'; this.monthlyDay = parseInt(g[1], 10); }
      else if ((g = this.take(w('كل\\s*شهر\\s*(?:يوم|في)\\s*(\\d{1,2})')))) { this.recurrence = 'monthly'; this.monthlyDay = parseInt(g[1], 10); }
      else if (this.take(w('كل\\s*يوم|يوميا|كل\\s*صباح|كل\\s*ليله'))) this.recurrence = 'daily';
      else if (this.take(w('كل\\s*اسبوع|اسبوعيا'))) this.recurrence = 'weekly';
      else if (this.take(w('كل\\s*شهر|شهريا'))) this.recurrence = 'monthly';
      if (this.monthlyDay != null && (this.monthlyDay < 1 || this.monthlyDay > 31)) {
        this.monthlyDay = null; this.issues.push('يوم الشهر غير صالح، حدّده يدوياً.');
      }
    }

    parseDates() {
      let g;
      if (this.take(w('بعد\\s*(?:بكره|بكرا|غد|الغد)'))) this.dayOffset = 2;
      else if (this.take(w('بكره|بكرا|غدا|الغد|غدوه'))) this.dayOffset = 1;
      else if (this.take(w('اليوم|النهارده|النهارد|انهارده|هاليوم'))) this.dayOffset = 0;

      if (this.dayOffset == null && (g = this.take(w('بعد\\s*(?:(يومين|اسبوعين|شهرين)|' + NUM + '\\s*(يوم|ايام|اسبوع|اسابيع|شهر|شهور|اشهر)|(يوم|اسبوع|شهر))')))) {
        if (g[1]) { if (g[1] === 'يومين') this.dayOffset = 2; else if (g[1] === 'اسبوعين') this.dayOffset = 14; else this.relativeMonths(2); }
        else if (g[3] && number(g[2]) != null) {
          const n = number(g[2]), u = g[3];
          if (u.startsWith('يوم') || u === 'ايام') this.dayOffset = n; else if (u.includes('اسب')) this.dayOffset = n * 7; else this.relativeMonths(n);
        } else if (g[4]) { if (g[4] === 'يوم') this.dayOffset = 1; else if (g[4] === 'اسبوع') this.dayOffset = 7; else this.relativeMonths(1); }
      }

      if (this.weekdayTarget == null && (g = this.take(w('(?:يوم\\s*(?:ال)?|ال)(' + WD + ')(\\s*(?:' + NEXT_WORDS + '))?')))) {
        this.weekdayTarget = weekday(g[1]);
        // «الخميس الجاي» said on a Thursday means next week's Thursday.
        if (g[2] && g[2].trim()) this.weekdayNext = true;
      }

      // ISO order first: 2026-12-27 / 2026/12/27.
      if (!this.explicitDay && (g = this.take('(?<![\\p{N}:.])(?:يوم\\s*|بتاريخ\\s*|تاريخ\\s*)?(\\d{4})\\s*[/\\-]\\s*(\\d{1,2})\\s*[/\\-]\\s*(\\d{1,2})(?![\\p{N}:])')))
        this.setExplicit(parseInt(g[3], 10), parseInt(g[2], 10), parseInt(g[1], 10));

      if (!this.explicitDay && (g = this.take('(?<![\\p{N}:.])(?:يوم\\s*|بتاريخ\\s*|تاريخ\\s*)?(\\d{1,2})\\s*[/\\-]\\s*(\\d{1,2})(?:\\s*[/\\-]\\s*(\\d{2,4}))?(?![\\p{N}:])')))
        this.setExplicit(parseInt(g[1], 10), parseInt(g[2], 10), g[3] ? parseInt(g[3], 10) : null);

      if (!this.explicitDay && (g = this.take(w('(?:يوم\\s*)?(\\d{1,2})\\s*(?:من\\s*)?(?:شهر\\s*)?(' + MONTH_P + ')(?:\\s*(\\d{4}))?')))) {
        const mo = (MONTHS.find(x => x[0] === g[2]) || [])[1];
        this.setExplicit(parseInt(g[1], 10), mo, g[3] ? parseInt(g[3], 10) : null);
      }

      if (!this.explicitDay && (g = this.take(w('(?:يوم\\s*)?(' + MONTH_P + ')\\s*(\\d{1,2})(?:\\s*(\\d{4}))?')))) {
        const mo = (MONTHS.find(x => x[0] === g[1]) || [])[1];
        this.setExplicit(parseInt(g[2], 10), mo, g[3] ? parseInt(g[3], 10) : null);
      }

      const monthMod = 'هذا\\s*الشهر|الشهر\\s*(?:' + NEXT_WORDS + ')|الشهر|شهر';
      if (!this.explicitDay) {
        g = this.take(w('يوم\\s*(\\d{1,2})(?:\\s*من\\s*(' + monthMod + '))?'));
        if (!g) g = this.take(w('(\\d{1,2})\\s*من\\s*(' + monthMod + ')'));
        if (g) {
          const mod = (g[2] || '').trim();
          const forceNext = mod.includes('الشهر') && mod !== 'الشهر' && !mod.includes('هذا');
          this.dayOfMonth(parseInt(g[1], 10), forceNext);
          if ((mod === 'الشهر' || mod === 'شهر') && this.recurrence === 'none')
            this.hints.push('إذا كانت المهمة تتكرر كل شهر، اختر «شهرياً» من التكرار.');
        }
      }

      if (this.take(w('(?:اخر|نهايه)\\s*(?:هذا\\s*)?الشهر'))) {
        const n = this.now; this.explicitDay = new Date(n.getFullYear(), n.getMonth(), D.daysInMonth(n.getFullYear(), n.getMonth()));
      }
      if (this.take(w('الاسبوع\\s*(?:' + NEXT_WORDS + ')'))) {
        if (this.weekdayTarget == null && this.dayOffset == null && !this.explicitDay) this.dayOffset = 7;
        else this.nextWeekRequested = true;
      }
      if (this.take(w('الشهر\\s*(?:' + NEXT_WORDS + ')')) && !this.explicitDay && this.dayOffset == null && this.weekdayTarget == null) {
        this.relativeMonths(1); this.issues.push('حدّد يوم المهمة في الشهر القادم.');
      }
    }

    relativeMonths(n) { const x = new Date(this.now); const day = x.getDate(); const t = new Date(x.getFullYear(), x.getMonth() + n, 1); this.explicitDay = new Date(t.getFullYear(), t.getMonth(), Math.min(day, D.daysInMonth(t.getFullYear(), t.getMonth()))); }

    setExplicit(day, month, year) {
      if (!day || !month || day < 1 || day > 31 || month < 1 || month > 12) { this.issues.push('لم أفهم التاريخ المكتوب، حدّده يدوياً.'); return; }
      let y;
      if (year != null) y = year < 100 ? 2000 + year : year;
      else { y = this.now.getFullYear(); if (new Date(y, month - 1, day) < D.startOfDay(this.now)) y += 1; }
      const date = new Date(y, month - 1, day);
      if (date.getDate() !== day) { this.issues.push('هذا التاريخ غير موجود في التقويم، حدّده يدوياً.'); return; }
      this.explicitDay = date;
    }

    dayOfMonth(day, forceNext) {
      if (!day || day < 1 || day > 31) { this.issues.push('يوم الشهر غير صالح، حدّده يدوياً.'); return; }
      if (this.recurrence === 'monthly' && this.monthlyDay == null) this.monthlyDay = day;
      let month = D.startOfMonth(this.now);
      if (forceNext) month = D.addMonths(month, 1);
      for (let i = 0; i < 13; i++) {
        if (day <= D.daysInMonth(month.getFullYear(), month.getMonth())) {
          const c = new Date(month.getFullYear(), month.getMonth(), day);
          if (c >= D.startOfDay(this.now)) { this.explicitDay = c; return; }
        }
        month = D.addMonths(month, 1);
      }
    }

    removeCommandWords() {
      const polite = '^\\s*(?:من\\s*فضلك|لو\\s*سمحت|ممكن|رجاء|رجاءا)\\s*';
      const remind = '^\\s*(?:ذكرني|ذكريني|ذكرنا|فكرني|فكريني|نبهني|نبهيني|ذكرنى)(?![\\p{L}])\\s*(?:ب(?=\\p{L})|ان\\s+|اني\\s+|انه\\s+|عشان\\s+|علشان\\s+|ب\\s+)?';
      const add = '^\\s*(?:اضف|اضيف|ضيف|ضيفي|سجل|سجلي|اكتب|انشئ|حط|ضع)(?![\\p{L}])\\s*(?:لي\\s*)?(?:مهمه\\s*(?:جديده)?)?\\s*:?\\s*';
      const task = '^\\s*(?:مهمه\\s*جديده|مهمه)(?![\\p{L}])\\s*:?\\s*';
      const want = '^\\s*(?:عندي|لدي|لازم|يجب|ابغى|ابغي|ابي|بدي|عايز|عاوز|محتاج|احتاج|اريد|اود)(?![\\p{L}])\\s*(?:ان\\s+|اني\\s+)?';
      for (let i = 0; i < 4; i++) {
        let changed = false;
        if (this.take(polite)) changed = true;
        if (this.take(remind)) { this.hasReminderVerb = true; changed = true; }
        if (this.take(add)) changed = true;
        if (this.take(task)) changed = true;
        if (this.take(want)) changed = true;
        if (!changed) break;
      }
      if (this.take(w('ذكرني|فكرني|نبهني') + '\\s*(?:ب(?=\\p{L}))?')) this.hasReminderVerb = true;
    }

    buildTitle() {
      const words = this.base.split(/\s+/).filter(Boolean);
      const edge = new Set(['في', 'يوم', 'على', 'علي', 'الساعه', 'الساعة', 'و', 'من', 'عند', 'بتاريخ', 'تاريخ', 'ب', 'الى', 'إلى', 'ل', 'مع', '،', ',', '-', ':']);
      const n = s => normalizeLetters(s).replace(/^[\p{P}]+|[\p{P}]+$/gu, '');
      while (words.length && (edge.has(n(words[0])) || !n(words[0]))) words.shift();
      while (words.length && (edge.has(n(words[words.length - 1])) || !n(words[words.length - 1]))) words.pop();
      return words.join(' ').replace(/^[\s\p{P}]+|[\s\p{P}]+$/gu, '');
    }

    finalHour() {
      const h = this.hour; if (h == null) return null;
      switch (this.period) {
        case 'morning': return h === 12 ? 0 : h;
        case 'noon': if (h === 12 || h === 11) return h; return h < 12 ? h + 12 : h;
        case 'afternoon': case 'evening': return h < 12 ? h + 12 : h;
        case 'night': if (h === 12) return 0; if (h <= 4) return h; return h < 12 ? h + 12 : h;
        default: if (h === 0 || h >= 12) return h; return h <= 6 ? h + 12 : h;
      }
    }

    resolveDate() {
      const now = this.now;
      if (this.relativeDate) return [this.relativeDate, true, true];
      let day = null;
      if (this.explicitDay) day = D.startOfDay(this.explicitDay);
      else if (this.weekdayTarget != null) {
        let delta = (this.weekdayTarget - now.getDay() + 7) % 7;
        if (delta === 0) {
          const fh = this.finalHour();
          delta = (!this.weekdayNext && fh != null && D.atTime(now, fh, this.minute) > now) ? 0 : 7;
        }
        if (this.nextWeekRequested && delta < 7) delta += 7;
        day = D.addDays(D.startOfDay(now), delta);
      } else if (this.dayOffset != null) day = D.addDays(D.startOfDay(now), this.dayOffset);
      else if (this.recurrence === 'monthly' && this.monthlyDay != null) {
        this.dayOfMonth(this.monthlyDay, false);
        if (this.explicitDay) day = D.startOfDay(this.explicitDay);
      }
      const h = this.finalHour();
      if (h != null) {
        if (this.hour >= 1 && this.hour <= 11 && !this.period) this.issues.push('حدّد إن كان الوقت صباحاً أم مساءً.');
        if (this.timeIsApproximate) this.issues.push('الوقت تقريبي، حدّده بدقة.');
        const baseDay = day || D.startOfDay(now);
        let date = D.atTime(baseDay, h, this.minute);
        if (!day && date <= now) date = D.addDays(date, 1);
        return [date, true, true];
      }
      if (day) {
        this.issues.push('لم تحدد وقتاً؛ اقترحت وقتاً افتراضياً، راجعه.');
        let date = D.atTime(day, 9, 0);
        if (date <= now) date = D.suggestedDue(now);
        return [date, true, false];
      }
      if (this.recurrence !== 'none') {
        this.issues.push('لم تحدد وقتاً؛ اقترحت وقتاً افتراضياً، راجعه.');
        return [D.suggestedDue(now), true, false];
      }
      this.issues.push('لم أفهم موعد المهمة؛ حدّد التاريخ والوقت.');
      return [D.suggestedDue(now), false, false];
    }
  }

  function parse(input, now = new Date(), defaultOffsets = [0]) {
    return new Engine(input, now).run(defaultOffsets);
  }

  function reminderLabel(o) {
    return { 0: 'في وقت المهمة', 15: 'قبلها بـ 15 دقيقة', 30: 'قبلها بـ 30 دقيقة', 60: 'قبلها بساعة', 1440: 'قبلها بيوم' }[o] || ('قبلها بـ ' + o + ' دقيقة');
  }

  // ---------- Focus sessions (pure logic; timestamps are the truth) ----------
  // Record shape matches the native app's backup format:
  // {id, taskID, title, plannedSeconds, startedAt, accumulatedSeconds,
  //  runningSince, endedAt, status, createdAt, updatedAt} — ISO date strings,
  //  status: running | paused | completed | cancelled.
  const Focus = {
    DURATIONS: [25, 50],
    clampMinutes(m) { m = Math.round((+m || 25) / 5) * 5; return Math.min(180, Math.max(5, m)); },
    create(id, taskID, title, minutes, now) {
      const ts = now.toISOString();
      return { id, taskID: taskID || null, title: (title || '').trim() || 'تركيز حر',
        plannedSeconds: Focus.clampMinutes(minutes) * 60, startedAt: ts,
        accumulatedSeconds: 0, runningSince: ts, endedAt: null, status: 'running',
        createdAt: ts, updatedAt: ts };
    },
    isActive(s) { return !!s && (s.status === 'running' || s.status === 'paused'); },
    active(list) { return (list || []).find(s => Focus.isActive(s)) || null; },
    elapsed(s, now) {
      let e = s.accumulatedSeconds || 0;
      if (s.status === 'running' && s.runningSince) e += Math.max(0, (now - new Date(s.runningSince)) / 1000);
      return Math.min(e, s.plannedSeconds);
    },
    remaining(s, now) { return Math.max(0, s.plannedSeconds - Focus.elapsed(s, now)); },
    progress(s, now) { return s.plannedSeconds ? Focus.elapsed(s, now) / s.plannedSeconds : 0; },
    // When a running session will finish (null when paused/finished).
    endsAt(s) {
      if (s.status !== 'running' || !s.runningSince) return null;
      return new Date(new Date(s.runningSince).getTime() + (s.plannedSeconds - (s.accumulatedSeconds || 0)) * 1000);
    },
    pause(s, now) {
      if (s.status !== 'running') return s;
      s.accumulatedSeconds = Focus.elapsed(s, now); s.runningSince = null;
      s.status = 'paused'; s.updatedAt = now.toISOString(); return s;
    },
    resume(s, now) {
      if (s.status !== 'paused') return s;
      s.runningSince = now.toISOString(); s.status = 'running'; s.updatedAt = s.runningSince; return s;
    },
    finish(s, now, completed) {
      if (!Focus.isActive(s)) return s;
      const end = Focus.endsAt(s);
      if (completed && end && end <= now) { // auto-complete keeps the real end time
        s.accumulatedSeconds = s.plannedSeconds; s.endedAt = end.toISOString();
      } else {
        s.accumulatedSeconds = Focus.elapsed(s, now); s.endedAt = now.toISOString();
      }
      s.runningSince = null; s.status = completed ? 'completed' : 'cancelled';
      s.updatedAt = now.toISOString(); return s;
    },
    // Auto-complete a running session whose time ran out (e.g. while closed).
    settle(s, now) {
      if (s && s.status === 'running' && Focus.remaining(s, now) <= 0) { Focus.finish(s, now, true); return true; }
      return false;
    },
    // Seconds actually focused, for reports (finished sessions only).
    focusedSeconds(s) { return Focus.isActive(s) ? 0 : Math.min(s.accumulatedSeconds || 0, s.plannedSeconds || 0); },
    report(list, now) {
      const done = (list || []).filter(s => !Focus.isActive(s));
      const today0 = D.startOfDay(now), week0 = D.addDays(today0, -6);
      const sum = pred => done.filter(pred).reduce((a, s) => a + Focus.focusedSeconds(s), 0);
      const byTask = {};
      for (const s of done) {
        const k = s.taskID || ('free:' + s.title);
        byTask[k] = byTask[k] || { title: s.title, seconds: 0, sessions: 0 };
        byTask[k].seconds += Focus.focusedSeconds(s); byTask[k].sessions++;
      }
      return {
        todaySeconds: sum(s => new Date(s.endedAt || s.startedAt) >= today0),
        weekSeconds: sum(s => new Date(s.endedAt || s.startedAt) >= week0),
        totalSeconds: sum(() => true),
        completedCount: done.filter(s => s.status === 'completed').length,
        byTask: Object.values(byTask).sort((a, b) => b.seconds - a.seconds)
      };
    },
    // Validate imported sessions: drop junk, dedupe ids, keep at most one active.
    sanitize(list) {
      if (!Array.isArray(list)) return [];
      const seen = new Set(), out = [];
      let activeKept = false;
      for (const raw of list) {
        if (!raw || typeof raw !== 'object') continue;
        const id = typeof raw.id === 'string' && raw.id ? raw.id : null;
        const planned = Math.round(+raw.plannedSeconds);
        const started = new Date(raw.startedAt);
        if (!id || seen.has(id) || !(planned >= 60 && planned <= 180 * 60) || isNaN(started)) continue;
        const status = ['running', 'paused', 'completed', 'cancelled'].includes(raw.status) ? raw.status : 'cancelled';
        const acc = Math.min(Math.max(0, +raw.accumulatedSeconds || 0), planned);
        const iso = v => { const d = new Date(v); return isNaN(d) ? null : d.toISOString(); };
        const s = { id, taskID: typeof raw.taskID === 'string' && raw.taskID ? raw.taskID : null,
          title: (typeof raw.title === 'string' && raw.title.trim()) ? raw.title.trim().slice(0, 200) : 'تركيز حر',
          plannedSeconds: planned, startedAt: started.toISOString(), accumulatedSeconds: acc,
          runningSince: status === 'running' ? (iso(raw.runningSince) || started.toISOString()) : null,
          endedAt: Focus.isActive({ status }) ? null : (iso(raw.endedAt) || started.toISOString()),
          status, createdAt: iso(raw.createdAt) || started.toISOString(),
          updatedAt: iso(raw.updatedAt) || started.toISOString() };
        if (Focus.isActive(s)) {
          if (activeKept) { s.status = 'cancelled'; s.runningSince = null; s.endedAt = s.updatedAt; }
          else activeKept = true;
        }
        seen.add(id); out.push(s);
      }
      return out.sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt)).slice(0, 1000);
    }
  };


  // ---------- Task grouping + dictation text insertion (pure) ----------
  const Tasks = {
    group(list, now) {
      const rank = { low: 0, normal: 1, high: 2, urgent: 3 };
      const open = (list || []).filter(t => t && !t.completed)
        .sort((a, b) => (new Date(a.due) - new Date(b.due)) || ((rank[b.priority] || 1) - (rank[a.priority] || 1)));
      const done = (list || []).filter(t => t && t.completed)
        .sort((a, b) => new Date(b.completedAt || b.updatedAt || 0) - new Date(a.completedAt || a.updatedAt || 0));
      const endToday = D.addDays(D.startOfDay(now), 1);
      return {
        overdue: open.filter(t => new Date(t.due) < now),
        today: open.filter(t => new Date(t.due) >= now && new Date(t.due) < endToday),
        upcoming: open.filter(t => new Date(t.due) >= endToday),
        completed: done
      };
    }
  };
  // ---------- Home page (pure): next task, week strip, overdue rescue ----------
  const Home = {
    // Most important next task: overdue first (earliest, then priority),
    // then today's by time/priority, then the nearest upcoming.
    nextTask(list, now) {
      const g = Tasks.group(list, now);
      return g.overdue[0] || g.today[0] || g.upcoming[0] || null;
    },
    // The 7 days of the current week (Sunday first), today flagged.
    weekStrip(now) {
      const start = D.startOfWeek(now);
      return Array.from({ length: 7 }, (_, i) => {
        const day = D.addDays(start, i);
        return { day, isToday: D.sameDay(day, now) };
      });
    },
    // Plan moving every overdue open task to today: keep its time of day
    // when still ahead, otherwise the next suggested hour. Pure: returns
    // [{id, from, to}] and never mutates the list (undo keeps `from`).
    rescheduleOverdue(list, now) {
      return Tasks.group(list, now).overdue.map(t => {
        const old = new Date(t.due);
        let to = D.atTime(now, old.getHours(), old.getMinutes());
        if (to <= now) to = D.suggestedDue(now);
        return { id: t.id, from: t.due, to: to.toISOString() };
      });
    },
    // Local calendar day key (yyyy-mm-dd) for per-day home state.
    dayKey(d) {
      const p = n => String(n).padStart(2, '0');
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    },
    // Today timeline from itemsOn-style entries {t, date, proj}: timed tasks
    // (anything not exactly midnight) ordered by time then priority, untimed
    // (midnight = no specific time) grouped after, and the index where the
    // «الآن» marker belongs inside the timed list.
    timeline(entries, now) {
      const rank = { low: 0, normal: 1, high: 2, urgent: 3 };
      const timed = [], untimed = [];
      for (const x of entries || []) {
        if (!x || !x.t || !(x.date instanceof Date) || isNaN(x.date)) continue;
        (x.date.getHours() === 0 && x.date.getMinutes() === 0 ? untimed : timed).push(x);
      }
      timed.sort((a, b) => (a.date - b.date) || ((rank[b.t.priority] || 1) - (rank[a.t.priority] || 1)));
      untimed.sort((a, b) => ((rank[b.t.priority] || 1) - (rank[a.t.priority] || 1)) || String(a.t.title).localeCompare(String(b.t.title)));
      let nowIndex = timed.findIndex(x => x.date > now);
      if (nowIndex < 0) nowIndex = timed.length;
      return { timed, untimed, nowIndex };
    },
    // Top-3 priorities for today: {date, ids} persisted in settings (so it
    // rides along in backups). A different day resets to empty.
    sanitizeTop3(raw, now) {
      const today = Home.dayKey(now);
      if (!raw || raw.date !== today || !Array.isArray(raw.ids)) return { date: today, ids: [] };
      return { date: today, ids: [...new Set(raw.ids.filter(id => typeof id === 'string' && id))].slice(0, 3) };
    },
    toggleTop3(raw, id, now) {
      const state = Home.sanitizeTop3(raw, now);
      if (state.ids.includes(id)) return { state: { date: state.date, ids: state.ids.filter(x => x !== id) }, ok: true, added: false };
      if (state.ids.length >= 3) return { state, ok: false, added: false };
      return { state: { date: state.date, ids: [...state.ids, id] }, ok: true, added: true };
    },
    // Morning/evening brief: morning before 17:00 (today's count + most
    // important), evening from 17:00 (done today + remaining incl. overdue).
    // `dismissed` is the stored dismissal key; show=false when it matches.
    brief(list, now, dismissed, events) {
      const mode = now.getHours() >= 17 ? 'evening' : 'morning';
      const endToday = D.addDays(D.startOfDay(now), 1);
      const open = (list || []).filter(t => t && !t.completed);
      const remaining = open.filter(t => new Date(t.due) < endToday);
      const todayOpen = open.filter(t => D.sameDay(new Date(t.due), now));
      const doneToday = Array.isArray(events)
        ? events.filter(e => e && e.completedAt && D.sameDay(new Date(e.completedAt), now)).length
        : (list || []).filter(t => t && t.completed && t.completedAt && D.sameDay(new Date(t.completedAt), now)).length;
      const key = Home.dayKey(now) + ':' + mode;
      return { mode, key, show: dismissed !== key, todayCount: todayOpen.length,
        overdue: open.filter(t => new Date(t.due) < now).length,
        remaining: remaining.length, doneToday, top: Home.nextTask(list, now) };
    },
    // Plan rolling every remaining (open, due before tomorrow) task to
    // tomorrow at the same time. Pure [{id, from, to}] for undo.
    rollRemaining(list, now) {
      const endToday = D.addDays(D.startOfDay(now), 1);
      return (list || []).filter(t => t && !t.completed && new Date(t.due) < endToday)
        .map(t => ({ id: t.id, from: t.due, to: D.addDays(new Date(t.due), 1).toISOString() }));
    },
    // Global search across tasks + notes. Arabic-insensitive (أ/إ/آ→ا, ة→ه,
    // ى→ي, diacritics/digits folded). Notes arrive pre-extracted as
    // {id, title, text, locked, updatedAt}; locked notes match by title only.
    search(tasks, notes, q) {
      const fold = s => normalizeLetters(clean(String(s ?? ''))).toLowerCase().replace(/\s+/g, ' ').trim();
      const needle = fold(q);
      if (!needle) return { tasks: [], notes: [] };
      const hit = (...fields) => fields.some(f => fold(f).includes(needle));
      const rank = { low: 0, normal: 1, high: 2, urgent: 3 };
      return {
        tasks: (tasks || []).filter(t => t && hit(t.title, t.details, t.notes))
          .sort((a, b) => (a.completed - b.completed) || (new Date(a.due) - new Date(b.due)) || ((rank[b.priority] || 1) - (rank[a.priority] || 1)))
          .slice(0, 8),
        notes: (notes || []).filter(n => n && (hit(n.title) || (!n.locked && hit(n.text))))
          .sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0))
          .slice(0, 8)
      };
    }
  };
  const Dictation = {
    // iOS/iPadOS detection, including iPadOS desktop-class Safari (Mac UA
    // with multi-touch). Direct Web Speech dictation on iOS is a one-shot:
    // it writes the first time and is dead after stop (verified on device
    // across four fixes), so iOS always routes to the keyboard microphone.
    isIOS(env) {
      const e = env || {}, ua = String(e.userAgent || ''), platform = String(e.platform || '');
      return /iPhone|iPad|iPod/i.test(ua) || /iPhone|iPad|iPod/i.test(platform) ||
        (/Macintosh|MacIntel/i.test(ua + ' ' + platform) && (e.maxTouchPoints || 0) > 1);
    },
    // Route a mic tap: 'keyboard' (focus field + keyboard-mic hint) or
    // 'direct' (SpeechRecognition). iOS always keyboard, even when
    // SpeechRecognition exists; non-iOS direct only when supported.
    route(env, speechSupported, targetId) {
      const ios = Dictation.isIOS(env);
      return { mode: ios || !speechSupported ? 'keyboard' : 'direct', ios, targetId: targetId || null };
    },
    // Insert a transcript at [start,end) without wiping existing text;
    // adds a separating space only where needed. Returns {text, cursor}.
    insert(existing, transcript, start, end) {
      const cur = String(existing ?? '');
      const said = String(transcript ?? '').replace(/\s+/g, ' ').trim();
      let a = start == null ? cur.length : Math.max(0, Math.min(start, cur.length));
      let b = end == null ? a : Math.max(a, Math.min(end, cur.length));
      if (!said) return { text: cur, cursor: a };
      const before = cur.slice(0, a), after = cur.slice(b);
      const lead = before && !/\s$/.test(before) && !/^[،.!؟؛:]/.test(said) ? ' ' : '';
      const tail = after && !/^\s/.test(after) && !/[،.!؟؛:]$/.test(said) ? ' ' : '';
      const text = before + lead + said + tail + after;
      return { text, cursor: (before + lead + said).length };
    },
    // Whole-session transcript from final + interim parts. iOS recognition
    // often sends interim only, so callers must render this, not final alone.
    sessionText(finalText, interim) {
      return [finalText, interim].map(s => String(s ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean).join(' ');
    },
    // Dictation manager: single source of truth for recognition sessions.
    // iOS WebKit realities this is built around:
    //  - continuous=true is unreliable; use short non-continuous segments and
    //    auto-restart with a FRESH instance while the user wants to listen.
    //  - stop() can take long to release the mic and onend may never fire;
    //    abort() + a hard settle timeout guarantees every state exits.
    //  - start() during teardown, or outside a user gesture after a long
    //    queue, can yield a dead session; queued starts therefore settle
    //    fast (<=1.2s) and every start is watchdogged for onstart/onresult.
    //  - Late events from a dead session must never touch the new one:
    //    every callback is checked against the live session id.
    // Pure/injected (recognition factory + timers) so it is unit-tested
    // with fakes simulating stop->immediate-start, errors and field switches.
    Manager: {
      create(opts) {
        const o = Object.assign({ lang: 'ar-EG', settleMs: 1200, startWatchdogMs: 5000,
          restartDelayMs: 350, maxSegments: 60,
          setTimeout: (f, ms) => setTimeout(f, ms), clearTimeout: id => clearTimeout(id), now: () => Date.now(),
          onText: () => {}, onState: () => {} }, opts || {});
        let phase = 'idle'; // idle | starting | listening | stopping
        let target = null, pending = null, want = false;
        let seq = 0, session = null, settleTimer = null, watchTimer = null, restartTimer = null;
        let phaseSince = o.now();
        const setPhase = next => { phase = next; phaseSince = o.now(); };
        let committed = '', segmentFinal = '', segments = 0, failures = 0;
        const emit = extra => o.onState(Object.assign({ phase, target, pending, phaseSince, at: o.now() }, extra || {}));
        const said = interim => Dictation.sessionText(committed, Dictation.sessionText(segmentFinal, interim || ''));
        function clearTimers() {
          [settleTimer, watchTimer, restartTimer].forEach(t => { if (t != null) o.clearTimeout(t); });
          settleTimer = watchTimer = restartTimer = null;
        }
        function toIdle(error) {
          clearTimers(); session = null; setPhase('idle'); target = null; pending = null; want = false;
          emit(error ? { event: 'idle', error } : { event: 'idle' });
        }
        function settle() { // previous recognition is finished (or timed out)
          if (phase !== 'stopping') return;
          clearTimers(); session = null;
          if (pending) { const next = pending; pending = null; begin(next); }
          else toIdle();
        }
        function begin(nextTarget) {
          target = nextTarget; want = true; committed = ''; segmentFinal = ''; segments = 0; failures = 0;
          startSegment();
        }
        function startSegment() {
          if (!want) return;
          setPhase('starting'); segmentFinal = '';
          const id = ++seq;
          let recog;
          try { recog = o.createRecognition(); } catch (e) { return startFailed(id, e); }
          session = { id, recog };
          recog.lang = o.lang; recog.interimResults = true; recog.continuous = false; recog.maxAlternatives = 1;
          const live = () => session && session.id === id;
          recog.onstart = () => { if (!live()) return; setPhase('listening'); failures = 0; emit({ event: 'start' }); };
          recog.onresult = e => {
            if (!live()) return;
            setPhase('listening'); failures = 0;
            let interim = '';
            for (let i = e.resultIndex || 0; i < e.results.length; i++) {
              const r = e.results[i], text = (r[0] && r[0].transcript || '').trim();
              if (!text) continue;
              if (r.isFinal) segmentFinal = Dictation.sessionText(segmentFinal, text);
              else interim = Dictation.sessionText(interim, text);
            }
            const full = said(interim);
            if (full) o.onText(target, full);
            emit({ event: 'result' });
          };
          recog.onerror = e => {
            if (!live()) return;
            const err = (e && e.error) || 'unknown';
            if (err === 'aborted') return; // our own abort; onend/settle follows
            if (err === 'not-allowed' || err === 'service-not-allowed') { want = false; pending = null; setPhase('stopping'); emit({ error: err }); armSettle(); return; }
            // no-speech / network / audio-capture: segment ends; onend decides.
            session.error = err; emit({ error: err, transient: true });
          };
          recog.onend = () => {
            if (!live()) return;
            if (segmentFinal) { committed = Dictation.sessionText(committed, segmentFinal); segmentFinal = ''; }
            session = null;
            if (phase === 'stopping' || !want) { settle(); return; }
            segments++;
            if (segments >= o.maxSegments) { want = false; setPhase('stopping'); armSettle(); emit({ event: 'max-segments' }); return; }
            // iOS ends segments on its own: restart fresh while user listens.
            setPhase('starting'); emit({ event: 'restart' });
            restartTimer = o.setTimeout(() => { restartTimer = null; if (want && phase === 'starting') startSegment(); }, o.restartDelayMs);
          };
          if (watchTimer != null) o.clearTimeout(watchTimer);
          watchTimer = o.setTimeout(() => { // start() accepted but nothing ever happened: dead session
            if (!live() || phase !== 'starting') return;
            try { recog.abort(); } catch (e) {}
            startFailed(id, new Error('start-timeout'));
          }, o.startWatchdogMs);
          try { recog.start(); } catch (e) { startFailed(id, e); return; }
          emit({ event: 'starting' });
        }
        function startFailed(id, err) {
          if (session && session.id !== id) return;
          session = null; failures++;
          if (want && failures <= 2) { // mic may not be released yet: bounded retries, never a loop
            setPhase('starting'); emit({ event: 'retry', error: String(err && err.message || err) });
            restartTimer = o.setTimeout(() => { restartTimer = null; if (want) startSegment(); }, 450 * failures);
            return;
          }
          const next = pending; pending = null;
          if (next && next !== target) { begin(next); return; }
          toIdle('start-failed');
        }
        function armSettle() {
          if (settleTimer != null) o.clearTimeout(settleTimer);
          settleTimer = o.setTimeout(() => { settleTimer = null; settle(); }, o.settleMs);
        }
        function requestStop(nextPending) {
          want = false; pending = nextPending || null;
          if (restartTimer != null) { o.clearTimeout(restartTimer); restartTimer = null; }
          if (!session) { setPhase('stopping'); settle(); return; }
          setPhase('stopping'); emit({ event: 'stopping' });
          const recog = session.recog;
          try { recog.abort(); } catch (e) { try { recog.stop(); } catch (e2) {} }
          armSettle(); // onend releases sooner; this guarantees exit
        }
        // A mic tap must NEVER be dead. If teardown is still pending, the
        // queued start would otherwise fire from a timer — outside the
        // user gesture, where iOS can hand back a dead session (the exact
        // stuck-`stopping` failure seen on device). Force-settle NOW,
        // inside the tap: invalidate the old session so its late
        // onend/onerror/result are ignored, then begin fresh.
        function forceRecover(nextTarget) {
          const old = session && session.recog;
          clearTimers(); session = null; seq++; pending = null; want = false;
          if (old) { try { old.abort(); } catch (e) {} }
          emit({ event: 'recovered' });
          begin(nextTarget);
        }
        return {
          tap(nextTarget) {
            if (phase === 'idle') { begin(nextTarget); return 'start'; }
            if (phase === 'stopping') { forceRecover(nextTarget); return 'start'; }
            if (target === nextTarget) { requestStop(null); return 'stop'; }
            forceRecover(nextTarget); return 'switch';
          },
          stopAll() {
            if (phase === 'idle') return;
            if (phase === 'stopping') { clearTimers(); session = null; seq++; toIdle(); return; }
            requestStop(null);
          },
          state() { return { phase, target, pending, want, segments, phaseSince, phaseAgeMs: o.now() - phaseSince }; }
        };
      }
    }
  };


  // ---------- Quick natural-language acceptance ----------
  // The full parser above already understands Arabic dates/times/recurrence.
  // Quick-add accepts a parse when something concrete was understood (a date,
  // a time, or a recurrence) and the title survives; the preview chip shows
  // exactly what will be added, so soft issues (no time given, approximate
  // period) are visible before saving. Hard problems (past/invalid) reject.
  const QuickNL = {
    accept(r) {
      if (!r || !r.title || !r.title.trim()) return null;
      if (!(r.dateDetected || r.timeDetected || r.recurrence !== 'none' || r.keywordDetected)) return null;
      const hard = (r.issues || []).some(x => x.includes('الماضي') || x.includes('غير صالح') || x.includes('غير موجود') || x.includes('لم أفهم التاريخ'));
      return hard ? null : r;
    }
  };

  // ---------- Swipe actions ----------
  // Three useful gestures, no duplicates (3.7): the circle completes/
  // reopens, swipe right (dx>0) deletes (with undo), swipe left (dx<0)
  // postpones an open task to tomorrow — a completed task swiped left
  // reopens instead (postponing a done task means nothing). Threshold px.
  const Swipe = {
    THRESHOLD: 90,
    action(dx, completed) {
      if (dx > Swipe.THRESHOLD) return 'delete';
      if (dx < -Swipe.THRESHOLD) return completed ? 'reopen' : 'postpone';
      return null;
    },
    // Tomorrow at the same clock time; an overdue task lands tomorrow, never
    // in the past.
    postponeDate(dueDate, now) {
      const t = D.addDays(D.startOfDay(now), 1);
      return D.atTime(t, dueDate.getHours(), dueDate.getMinutes());
    }
  };

  // ---------- Encrypted backup ----------
  // File format (JSON): {app:'EGO FOCUS', encrypted:true, version:1,
  // kdf:'PBKDF2-SHA256', iterations:150000, cipher:'AES-GCM',
  // salt:<b64 16B>, iv:<b64 12B>, data:<b64 ciphertext of the plain backup
  // JSON>}. The password is never stored anywhere.
  const Backup = {
    ITERATIONS: 150000,
    REMIND_DAYS: 14,
    isEncrypted(j) { return !!j && j.encrypted === true && typeof j.data === 'string' && typeof j.salt === 'string' && typeof j.iv === 'string'; },
    // Gentle reminder: only when there is data worth protecting, no export
    // in REMIND_DAYS, and not dismissed within the last REMIND_DAYS either.
    needsReminder(lastExportAt, dismissedAt, now, hasData) {
      if (!hasData) return false;
      const ms = Backup.REMIND_DAYS * 86400000;
      const last = lastExportAt ? new Date(lastExportAt).getTime() : 0;
      const dis = dismissedAt ? new Date(dismissedAt).getTime() : 0;
      return now.getTime() - last > ms && now.getTime() - dis > ms;
    },
    _b64(bytes) { let s = ''; bytes.forEach(b => { s += String.fromCharCode(b); }); return btoa(s); },
    _unb64(s) { const bin = atob(s), out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; },
    async _key(password, salt, iterations, subtle) {
      const base = await subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
      return subtle.deriveKey({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, base,
        { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    },
    async encrypt(plainText, password, subtle) {
      subtle = subtle || (root.crypto && root.crypto.subtle);
      if (!subtle) throw new Error('crypto unavailable');
      const rand = n => { const a = new Uint8Array(n); (root.crypto || globalThis.crypto).getRandomValues(a); return a; };
      const salt = rand(16), iv = rand(12);
      const key = await Backup._key(password, salt, Backup.ITERATIONS, subtle);
      const ct = await subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(plainText));
      return { app: 'EGO FOCUS', encrypted: true, version: 1, kdf: 'PBKDF2-SHA256',
        iterations: Backup.ITERATIONS, cipher: 'AES-GCM', exportedAt: new Date().toISOString(),
        salt: Backup._b64(salt), iv: Backup._b64(iv), data: Backup._b64(new Uint8Array(ct)) };
    },
    async decrypt(obj, password, subtle) {
      subtle = subtle || (root.crypto && root.crypto.subtle);
      if (!subtle || !Backup.isEncrypted(obj)) throw new Error('not encrypted backup');
      const key = await Backup._key(password, Backup._unb64(obj.salt), obj.iterations || Backup.ITERATIONS, subtle);
      const pt = await subtle.decrypt({ name: 'AES-GCM', iv: Backup._unb64(obj.iv) }, key, Backup._unb64(obj.data));
      return new TextDecoder().decode(pt);
    }
  };

  // ---------- Deep links (Siri / iOS Shortcuts) ----------
  // A PWA cannot register native Siri intents; an iOS Shortcut that opens
  // one of these URLs is the supported path. ?action=add-task opens the
  // quick sheet focused, add-note opens a fresh note, today opens Home.
  const DeepLink = {
    ACTIONS: ['add-task', 'voice-task', 'add-note', 'today', 'projects', 'search'],
    parse(search) {
      try {
        const q = new URLSearchParams(search || '');
        const a = q.get('action');
        return DeepLink.ACTIONS.includes(a) ? a : null;
      } catch (e) { return null; }
    }
  };

  // Arabic due-date label for pickers: «الاثنين 21 ديسمبر · 9:00 م».
  // Built from parts so RTL order is correct and no English month leaks in
  // (the native datetime-local rendering showed «Dec 2026 at 21:00 21»).
  const Format = {
    arabicDateTime(d) {
      const date = new Intl.DateTimeFormat('ar-u-nu-latn-ca-gregory',
        { weekday: 'long', day: 'numeric', month: 'long' }).format(d);
      const time = new Intl.DateTimeFormat('ar-u-nu-latn-ca-gregory',
        { hour: 'numeric', minute: '2-digit' }).format(d);
      return date + ' · ' + time;
    }
  };


  // ---------- Auto-add after dictation (3.6) ----------
  // Muhammad: dictate the whole task with keywords and it is created
  // «من دون ما اضغط اي حاجة». Eligible only in add mode, with the setting
  // on, a surviving title, and something concrete understood (date/time
  // or a keyword). The UI counts down 3s with a cancel chip; any further
  // typing/dictation resets the timer, cancel stops it for that entry,
  // and the manual Add button always works instantly. Edit mode never
  // auto-saves — keywords there only fill the fields.
  const AutoAdd = {
    DELAY_MS: 8000, // default wait after the last dictated word (was 3 s: too short to think)
    CHOICES: [5, 8, 12],
    // 0 = auto-add off. Old installs without a chosen delay get the default.
    delayMs(settings) {
      if (!settings || settings.autoAddAfterDictation === false) return 0;
      const s = +settings.autoAddDelay;
      return AutoAdd.CHOICES.includes(s) ? s * 1000 : AutoAdd.DELAY_MS;
    },
    eligible(state) {
      return !!(state && state.enabled && !state.editing && !state.cancelled && !state.composing &&
        state.title && state.title.trim() && state.parsed && state.parsed.title && state.parsed.title.trim());
    }
  };

  // ---------- Overdue re-reminders (3.5) ----------
  // Muhammad's rule: a task due 9:00 that is not done reminds again after
  // 1 hour (10:00); still not done, it reminds next day at the original
  // time (9:00), then every day at that time until completed. The chain is
  // computed from the due date alone, so scheduling is idempotent: every
  // sync replaces the server's whole list, and completing / deleting /
  // postponing / turning the reminder off drops the chain on next sync.
  // Daily steps use local calendar days (setDate), so the wall-clock time
  // stays the same across DST changes; Asia/Riyadh has no DST.
  const Overdue = {
    HORIZON_DAYS: 30,
    // All chain fires in (from, until]; stopAt (exclusive) caps the chain,
    // e.g. at a recurring task's next occurrence, whose own reminders then
    // take over — completing it resets the chain for the new occurrence.
    chain(due, from, until, stopAt) {
      const out = [];
      const plus1h = D.addMinutes(due, 60);
      if (plus1h > from && plus1h <= until && (!stopAt || plus1h < stopAt))
        out.push({ kind: 'plus1h', fire: plus1h });
      for (let k = 1; k <= Overdue.HORIZON_DAYS + 1; k++) {
        const fire = D.addDays(due, k);
        if (fire > until) break;
        if (stopAt && fire >= stopAt) break;
        if (fire > from) out.push({ kind: 'daily', fire });
      }
      return out;
    },
    text(kind, title) {
      if (kind === 'plus1h') return 'لسه ما اتعملتش: ' + title;
      if (kind === 'daily') return 'لم يتم إنجاز هذه المهمة: ' + title;
      return 'حان وقت: ' + title;
    }
  };


  // ---------- Ideas pack (3.8): multi-task dictation, voice subtasks,
  // conflict + duplicate warnings, templates, daily summaries ----------
  // All pure logic. The UI stays one calm task page: preview chips show
  // exactly what was understood, warnings never block saving.
  const Ideas = {
    // «جرد المصنع: أولاً عد البلك، ثانياً مراجعة الفواتير، ثالثاً التقرير»
    // -> {head:'جرد المصنع', subtasks:[...]} or null. Ordinal markers are
    // required (>=2) so an ordinary colon in a title is never split.
    parseSubtasks(text) {
      const raw = clean(String(text ?? ''));
      const colon = raw.search(/[:：]/);
      if (colon < 1) return null;
      const head = raw.slice(0, colon).trim();
      const restRaw = raw.slice(colon + 1);
      const rest = normalizeLetters(restRaw); // 1:1 length, indices map to restRaw
      const marker = /(?<![\p{L}])(?:اولا|أولا|ثانيا|ثانياً|ثالثا|ثالثاً|رابعا|رابعاً|خامسا|خامساً|سادسا|سادساً|اخيرا|أخيراً|\d{1,2}\s*[-.)])\s*/gu;
      const hits = [...rest.matchAll(marker)];
      if (hits.length < 2) return null;
      const subtasks = hits.map((h, i) => {
        const from = h.index + h[0].length;
        const to = i + 1 < hits.length ? hits[i + 1].index : rest.length;
        return restRaw.slice(from, to).replace(/^[\s،,؛;]+|[\s،,؛;.]+$/g, '').trim();
      }).filter(Boolean).slice(0, 20);
      return subtasks.length >= 2 ? { head, subtasks } : null;
    },
    sanitizeSubtasks(list) {
      if (!Array.isArray(list)) return [];
      return list.filter(s => s && typeof s.title === 'string' && s.title.trim())
        .slice(0, 50).map(s => ({ id: typeof s.id === 'string' && s.id ? s.id : 'sub-' + Math.random().toString(36).slice(2, 9),
          title: s.title.trim().slice(0, 200), done: !!s.done }));
    },
    subtaskProgress(list) {
      const subs = Ideas.sanitizeSubtasks(list);
      return subs.length ? { done: subs.filter(s => s.done).length, total: subs.length } : null;
    },
    // Several tasks in one dictation: split on «، و» / «وبعدين» / «؛» only
    // when EVERY part parses on its own (own date/time/keyword) — otherwise
    // it is one ordinary task and null is returned.
    splitTasks(text, now, defaultOffsets) {
      const raw = clean(String(text ?? ''));
      if (Ideas.parseSubtasks(raw)) return null;
      const parts = raw.split(/\s*(?:؛|;|\n)\s*|\s+وبعدين\s+|\s+وبعدها\s+|\s*[،,]\s*و(?=\p{L})/u)
        .map(s => s.trim()).filter(Boolean);
      if (parts.length < 2 || parts.length > 6) return null;
      const parsed = parts.map(p => QuickNL.accept(parse(p, now, defaultOffsets)));
      return parsed.every(Boolean) ? parsed : null;
    },
    // Title folding for duplicate detection: letters/digits folded,
    // punctuation and extra spaces dropped.
    foldTitle(s) {
      return normalizeLetters(clean(String(s ?? ''))).toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
    },
    // Similar open task already exists? Exact folded match, containment,
    // or >=80% shared words. Completed tasks and the edited task itself
    // never count. Returns the task or null.
    findDuplicate(tasks, title, excludeId) {
      const needle = Ideas.foldTitle(title);
      if (!needle) return null;
      const words = new Set(needle.split(' '));
      for (const t of tasks || []) {
        if (!t || t.completed || t.id === excludeId) continue;
        const other = Ideas.foldTitle(t.title);
        if (!other) continue;
        if (other === needle || other.includes(needle) || needle.includes(other)) return t;
        const ow = new Set(other.split(' '));
        const shared = [...words].filter(wd => ow.has(wd)).length;
        if (shared && shared / Math.max(words.size, ow.size) >= 0.8) return t;
      }
      return null;
    },
    // Another open task at the exact same minute (recurring occurrences
    // that day included). Returns the task or null.
    findConflict(tasks, date, excludeId) {
      if (!(date instanceof Date) || isNaN(date)) return null;
      const at = cleanMinuteMs(date);
      for (const t of tasks || []) {
        if (!t || t.completed || t.id === excludeId) continue;
        const dueDate = new Date(t.due);
        if (isNaN(dueDate)) continue;
        if (cleanMinuteMs(dueDate) === at) return t;
        if (t.recurrence && t.recurrence !== 'none' &&
            Recurrence.occursOn(date, dueDate, t.recurrence, t.anchorDay, Recurrence.of(t)) &&
            dueDate.getHours() === date.getHours() && dueDate.getMinutes() === date.getMinutes() &&
            !D.sameDay(dueDate, date)) return t;
      }
      return null;
    },
    // Template = a task blueprint without a fixed date: title, details,
    // priority, category, recurrence, reminder offsets, subtasks (reset),
    // and the time of day it usually happens.
    templateFromTask(t, id) {
      if (!t || !String(t.title || '').trim()) return null;
      const dueDate = new Date(t.due);
      return { id: id || ('tpl-' + Math.random().toString(36).slice(2, 9)),
        name: String(t.title).trim().slice(0, 80), title: String(t.title).trim(),
        details: t.details || '', notes: t.notes || '',
        priority: t.priority || 'normal', category: t.category || 'work',
        recurrence: t.recurrence || 'none', offsets: [...(t.offsets || [])],
        ...Recurrence.clean(t.recurrence || 'none', Recurrence.of(t)),
        hour: isNaN(dueDate) ? 9 : dueDate.getHours(), minute: isNaN(dueDate) ? 0 : dueDate.getMinutes(),
        subtasks: Ideas.sanitizeSubtasks(t.subtasks).map(s => ({ ...s, done: false })) };
    },
    sanitizeTemplates(list) {
      if (!Array.isArray(list)) return [];
      return list.map(x => x && Ideas.templateFromTask({ ...x, due: D.atTime(new Date(), +x.hour || 9, +x.minute || 0) }, x.id))
        .filter(Boolean).slice(0, 30);
    },
    // One-tap add from a template: chosen day (today/tomorrow) at the
    // template's usual time; if that time already passed today, +1 hour.
    instantiateTemplate(tpl, day, now) {
      if (!tpl) return null;
      let dueDate = D.atTime(day, tpl.hour ?? 9, tpl.minute ?? 0);
      if (dueDate <= now && D.sameDay(day, now)) dueDate = D.suggestedDue(now);
      return { title: tpl.title, details: tpl.details || '', notes: tpl.notes || '', due: dueDate,
        priority: tpl.priority || 'normal', category: tpl.category || 'work',
        recurrence: tpl.recurrence || 'none', offsets: [...(tpl.offsets || [])],
        ...Recurrence.clean(tpl.recurrence || 'none', Recurrence.of(tpl)),
        subtasks: Ideas.sanitizeSubtasks(tpl.subtasks).map(s => ({ ...s, done: false })) };
    },
    // Morning/evening summary text. Morning: count + top-3 titles.
    // Evening: done today + remaining. Pure; caller formats the day.
    summaryText(kind, tasks, events, day, top3Ids) {
      const end = D.addDays(D.startOfDay(day), 1);
      const open = (tasks || []).filter(t => t && !t.completed && new Date(t.due) < end);
      if (kind === 'evening') {
        const done = (events || []).filter(e => e && e.completedAt && D.sameDay(new Date(e.completedAt), day)).length;
        return open.length
          ? `أنجزت ${done} اليوم، ولسه ${open.length} ${open.length === 1 ? 'مهمة' : 'مهام'} ما اتعملتش. افتح التطبيق ورحّل الباقي لبكرة بضغطة.`
          : `أنجزت ${done} اليوم وخلصت كل حاجة. أحسنت!`;
      }
      const top = (top3Ids || []).map(id => (tasks || []).find(t => t.id === id && !t.completed)).filter(Boolean);
      const names = top.length ? top.map(t => t.title) : open.slice(0, 3).map(t => t.title);
      if (!open.length) return 'لا مهام تنتظرك اليوم. يومك خفيف — ركّز على ما يهمك.';
      return `عندك ${open.length} ${open.length === 1 ? 'مهمة' : 'مهام'} اليوم${names.length ? '، أهمها: ' + names.join('، ') : ''}.`;
    }
  };
  function cleanMinuteMs(d) { const x = new Date(d); x.setSeconds(0, 0); return x.getTime(); }


  // ---------- Colour themes (3.9): five palettes, light + dark ----------
  // CSS variables live in styles.css under [data-palette]; this is the
  // catalogue for the Settings picker, meta theme-color and sanitising.
  const Themes = {
    list: [
      { id: 'pure',   name: 'أبيض نقي',     bg: '#FFFFFF', card: '#F4F4F4', primary: '#111111', alert: '#D1343A', metaLight: '#FFFFFF', metaDark: '#0A0A0A' },
      { id: 'calm',   name: 'هادئ احترافي', bg: '#F7F8F7', card: '#FFFFFF', primary: '#0B6B57', alert: '#C23B22', metaLight: '#F7F8F7', metaDark: '#141716' },
      { id: 'blue',   name: 'أزرق ليلي',    bg: '#EEF2F8', card: '#FFFFFF', primary: '#1D4E89', alert: '#C23B22', metaLight: '#EEF2F8', metaDark: '#0D1522' },
      { id: 'sand',   name: 'دافئ رملي',    bg: '#F6F0E6', card: '#FFFCF5', primary: '#8A5A2B', alert: '#C75146', metaLight: '#F6F0E6', metaDark: '#171310' },
      { id: 'violet', name: 'بنفسجي هادئ',  bg: '#F3F0FA', card: '#FFFFFF', primary: '#5B4B9E', alert: '#C23B22', metaLight: '#F3F0FA', metaDark: '#14101F' },
      { id: 'black',  name: 'أسود فاخر',    bg: '#101010', card: '#1C1C1C', primary: '#C9A227', alert: '#E4572E', metaLight: '#F7F2E7', metaDark: '#101010' }
    ],
    sanitize(id) { return Themes.list.some(t => t.id === id) ? id : 'pure'; },
    get(id) { return Themes.list.find(t => t.id === Themes.sanitize(id)); },
    meta(id, dark) { const t = Themes.get(id); return dark ? t.metaDark : t.metaLight; }
  };

  // ---------- Multi-device sync (4.0): pure record helpers ----------
  // The app keeps one JSON object; sync works on records inside it, keyed
  // "kind:id" (settings per key as "s:<name>"). Device-local state (fired
  // reminders, push subscription, backup dates) never syncs.
  const Sync = {
    KINDS: [['t', 'tasks'], ['e', 'events'], ['n', 'notes'], ['nt', 'noteTrash'], ['f', 'noteFolders'], ['tp', 'templates'], ['tt', 'taskTrash'], ['pj', 'projects'], ['fs', 'focusSessions']],
    SETTINGS: ['appearance', 'userName', 'ghUser', 'morningPlan', 'lastPlan', 'colorTheme', 'remindersEnabled', 'overdueReminders', 'autoAddAfterDictation', 'defaultReminder',
      'summaryEnabled', 'morningTime', 'eveningTime', 'pushShowTitles', 'top3', 'notesPin', 'onboarded', 'autoAddDelay', 'weeklyReview', 'reviewDay', 'reviewTime', 'lastReview', 'icsToken', 'icsEnabled'],
    ID: /^[A-Za-z0-9_.-]{1,80}$/,
    records(db) {
      const out = new Map();
      for (const [k, name] of Sync.KINDS)
        for (const r of (db && db[name]) || []) if (r && typeof r.id === 'string' && Sync.ID.test(r.id)) out.set(k + ':' + r.id, r);
      const st = (db && db.settings) || {};
      for (const key of Sync.SETTINGS) if (st[key] !== undefined && st[key] !== null) out.set('s:' + key, st[key]);
      return out;
    },
    // Apply one remote record (value null = deleted). Returns true if db changed.
    apply(db, key, value) {
      const i = key.indexOf(':'), kind = key.slice(0, i), id = key.slice(i + 1);
      if (kind === 's') {
        if (!Sync.SETTINGS.includes(id)) return false;
        db.settings = db.settings || {};
        if (value === null) { if (!(id in db.settings)) return false; delete db.settings[id]; return true; }
        db.settings[id] = value; return true;
      }
      const name = (Sync.KINDS.find(x => x[0] === kind) || [])[1];
      if (!name || !Sync.ID.test(id)) return false;
      const arr = db[name] = Array.isArray(db[name]) ? db[name] : [];
      const idx = arr.findIndex(r => r && r.id === id);
      if (value === null) { if (idx < 0) return false; arr.splice(idx, 1); return true; }
      if (!value || typeof value !== 'object' || value.id !== id) return false;
      if (idx >= 0) arr[idx] = value; else arr.push(value);
      return true;
    },
    // FNV-1a 32-bit: cheap change detection without storing copies.
    hash(str) {
      let h = 0x811c9dc5;
      for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
      return (h >>> 0).toString(36) + '.' + str.length.toString(36);
    },
    // Local change times for a join: a record keeps its own updatedAt so
    // the existing synced data (usually newer) wins on the same id.
    localTime(key, r) {
      if (key.startsWith('s:')) return 0;
      const t = r && (r.updatedAt || r.deletedAt || r.completedAt || r.createdAt);
      const ms = t ? new Date(t).getTime() : 0;
      return isNaN(ms) ? 0 : ms;
    },
    // Last write wins; a tie keeps the local version.
    remoteWins(localDirtyTs, remoteTs) { return localDirtyTs == null || remoteTs > localDirtyTs; },
    // Pairing code: 20 random bytes, Crockford base32 (no I/L/O/U), shown as
    // EGO-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX.
    ALPHA: '0123456789ABCDEFGHJKMNPQRSTVWXYZ',
    makeCode(bytes) {
      let bits = 0, val = 0, out = '';
      for (const b of bytes) { val = (val << 8) | b; bits += 8; while (bits >= 5) { out += Sync.ALPHA[(val >>> (bits - 5)) & 31]; bits -= 5; } }
      if (bits > 0) out += Sync.ALPHA[(val << (5 - bits)) & 31];
      return 'EGO-' + out.match(/.{1,4}/g).join('-');
    },
    normCode(input) {
      let s = String(input || '').toUpperCase().trim();
      const hash = s.match(/#SYNC=([A-Z0-9-]+)/); if (hash) s = hash[1];
      s = s.replace(/^EGO-?/, '').replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
      return s.length === 32 && [...s].every(c => Sync.ALPHA.includes(c)) ? s : null;
    }
  };

  // ---------- Weekly review (5.0) ----------
  // Week = Sunday..Saturday (D.startOfWeek). Picks open tasks that need a
  // decision: postponed 2+ times, or overdue.
  const Review = {
    weekKey(now) { return Home.dayKey(D.startOfWeek(now)); },
    pick(tasks, events, now) {
      const s = D.startOfWeek(now), e = D.addDays(s, 7);
      const open = (tasks || []).filter(t => t && !t.completed);
      const postponed = open.filter(t => (t.postponeCount || 0) >= 2).sort((a, b) => (b.postponeCount || 0) - (a.postponeCount || 0));
      const ids = new Set(postponed.map(t => t.id));
      const overdue = open.filter(t => !ids.has(t.id) && new Date(t.due) < now).sort((a, b) => new Date(a.due) - new Date(b.due));
      const done = (events || []).filter(x => x && x.completedAt && new Date(x.completedAt) >= s && new Date(x.completedAt) < e).length;
      return { postponed, overdue, done, start: s, end: D.addDays(e, -1) };
    },
    // Should the home screen offer the review? On the review day or later in
    // the same week, until it is done (or dismissed) for this week.
    due(now, settings) {
      if (!settings || settings.weeklyReview === false) return false;
      const day = settings.reviewDay == null ? 5 : +settings.reviewDay;
      return now.getDay() >= day && settings.lastReview !== Review.weekKey(now);
    },
    // Split one task into steps: first at its (future) time, then one per day.
    splitDates(base, count, now) {
      let first = new Date(base); if (first <= now) first = D.suggestedDue(now);
      return Array.from({ length: count }, (_, i) => D.addDays(first, i));
    }
  };

  // ---------- Calendar feed (ICS, RFC 5545) ----------
  // Open tasks (and ones done in the last 14 days, marked ✓) as events in
  // the device's time zone; repeating tasks become RRULEs. Lines are CRLF
  // and folded at 75 bytes.
  const Calendar = {
    pad: n => String(n).padStart(2, '0'),
    local(d) { const p = Calendar.pad; return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + 'T' + p(d.getHours()) + p(d.getMinutes()) + '00'; },
    utc(d) { const p = Calendar.pad; return d.getUTCFullYear() + p(d.getUTCMonth() + 1) + p(d.getUTCDate()) + 'T' + p(d.getUTCHours()) + p(d.getUTCMinutes()) + p(d.getUTCSeconds()) + 'Z'; },
    day(d) { const p = Calendar.pad; return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()); },
    text: s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'),
    fold(line) {
      const out = []; let cur = '', bytes = 0;
      for (const ch of line) {
        const b = new TextEncoder().encode(ch).length;
        if (bytes + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; bytes = 0; }
        cur += ch; bytes += b;
      }
      out.push(cur); return out.join('\r\n ');
    },
    rrule(t) {
      const x = Recurrence.of(t), n = Recurrence.every(x), iv = n > 1 ? ';INTERVAL=' + n : '';
      if (t.recurrence === 'daily') return 'FREQ=DAILY' + iv;
      if (t.recurrence === 'weekly') { const days = Recurrence.days(x); const BY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']; return 'FREQ=WEEKLY' + iv + (days ? ';BYDAY=' + days.map(d => BY[d]).join(',') : ''); }
      if (t.recurrence === 'monthly') return 'FREQ=MONTHLY' + iv + ';BYMONTHDAY=' + (x.last ? -1 : (t.anchorDay > 0 ? t.anchorDay : new Date(t.due).getDate()));
      return null;
    },
    build(tasks, now, opts) {
      const o = Object.assign({ tz: 'Asia/Riyadh', offsetMin: 180, name: 'EGO FOCUS', labels: {} }, opts || {});
      const off = o.offsetMin, sign = off >= 0 ? '+' : '-', oh = Calendar.pad(Math.floor(Math.abs(off) / 60)), om = Calendar.pad(Math.abs(off) % 60);
      const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//EGO FOCUS//Tasks//AR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
        'X-WR-CALNAME:' + Calendar.text(o.name), 'X-WR-TIMEZONE:' + o.tz, 'REFRESH-INTERVAL;VALUE=DURATION:PT15M', 'X-PUBLISHED-TTL:PT15M',
        'BEGIN:VTIMEZONE', 'TZID:' + o.tz, 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:' + sign + oh + om, 'TZOFFSETTO:' + sign + oh + om, 'END:STANDARD', 'END:VTIMEZONE'];
      const stamp = Calendar.utc(now), since = D.addDays(now, -14);
      for (const t of tasks || []) {
        if (!t || !t.title || !t.due) continue;
        if (t.completed && !(t.completedAt && new Date(t.completedAt) >= since)) continue;
        const d = new Date(t.due); if (isNaN(d)) continue;
        const allDay = d.getHours() === 0 && d.getMinutes() === 0;
        L.push('BEGIN:VEVENT', 'UID:' + t.id + '@ego-focus', 'DTSTAMP:' + stamp, 'LAST-MODIFIED:' + Calendar.utc(new Date(t.updatedAt || now)),
          'SUMMARY:' + Calendar.text((t.completed ? '✓ ' : '') + t.title));
        if (allDay) L.push('DTSTART;VALUE=DATE:' + Calendar.day(d), 'DTEND;VALUE=DATE:' + Calendar.day(D.addDays(d, 1)));
        else L.push('DTSTART;TZID=' + o.tz + ':' + Calendar.local(d), 'DTEND;TZID=' + o.tz + ':' + Calendar.local(D.addMinutes(d, 30)));
        const rr = !t.completed && Calendar.rrule(t); if (rr) L.push('RRULE:' + rr);
        const desc = [t.details, t.notes, (o.labels.priority || {})[t.priority], (o.labels.category || {})[t.category], 'من EGO FOCUS'].filter(Boolean).join('\n');
        L.push('DESCRIPTION:' + Calendar.text(desc));
        if ((o.labels.category || {})[t.category]) L.push('CATEGORIES:' + Calendar.text(o.labels.category[t.category]));
        L.push('STATUS:' + (t.completed ? 'CONFIRMED' : 'CONFIRMED'), 'TRANSP:TRANSPARENT', 'END:VEVENT');
      }
      L.push('END:VCALENDAR');
      return L.map(Calendar.fold).join('\r\n') + '\r\n';
    }
  };

  // ---------- Postpone choices (5.5) ----------
  // One list for swipe-left, long-press and right-click. Times keep the
  // task's clock time except «بعد ساعة» and «الليلة».
  const Postpone = {
    options(dueDate, now) {
      const out = [];
      const base = new Date(Math.max(dueDate.getTime(), now.getTime()) + 3600000);
      base.setSeconds(0, 0); base.setMinutes(Math.ceil(base.getMinutes() / 5) * 5);
      out.push({ id: 'hour', label: 'بعد ساعة', date: base });
      const tonight = D.atTime(now, 20, 0);
      if (now < D.addMinutes(tonight, -30) && dueDate < tonight) out.push({ id: 'tonight', label: 'الليلة', date: tonight });
      out.push({ id: 'tomorrow', label: 'بكرة', date: Swipe.postponeDate(dueDate, now) });
      out.push({ id: 'nextweek', label: 'الأسبوع الجاي', date: D.atTime(D.addDays(D.startOfWeek(now), 7), dueDate.getHours(), dueDate.getMinutes()) });
      return out;
    },
    // A picked calendar day keeps the task's time.
    onDay(dueDate, day) { return D.atTime(day, dueDate.getHours(), dueDate.getMinutes()); }
  };

  // ---------- Voice commands on existing tasks (5.5) ----------
  // «أجّل اجتماع العملاء لبكرة», «خلصت جرد المخزن», «امسح مهمة الكهرباء».
  // Returns null when the text is not a command (then it is a new task).
  const STOP = new Set(['مهمه', 'المهمه', 'في', 'من', 'على', 'علي', 'عن', 'و', 'ل', 'لل', 'بتاع', 'بتاعه', 'خلاص', 'يا', 'الحمد', 'لله']);
  const Commands = {
    VERBS: [
      ['done', '(?:خلصت|خلّصت|انهيت|انتهيت\\s*من|انجزت|علم\\s*علي|علّم\\s*علي|تم\\s*تنفيذ|نفذت|عملت)'],
      ['delete', '(?:امسح|احذف)'],
      ['move', '(?:اجل|اجّل|انقل|غير\\s*(?:معاد|موعد|ميعاد))']
    ],
    tokens(text) {
      return normalizeLetters(String(text || '')).replace(/[\u064B-\u0652]/g, '').split(/[^\p{L}\p{N}]+/u)
        .map(w => w.length > 4 && w.startsWith('ال') ? w.slice(2) : w).filter(w => w.length >= 2 && !STOP.has(w));
    },
    match(query, tasks, kind) {
      const q = Commands.tokens(query); if (!q.length) return [];
      const nq = normalizeLetters(query).trim();
      const scored = [];
      for (const t of tasks || []) {
        if (!t || !t.title || (kind !== 'delete' && t.completed && kind !== 'done')) continue;
        if (kind === 'done' && t.completed) continue;
        const tt = Commands.tokens(t.title);
        let hit = 0;
        for (const w of q) if (tt.some(x => x === w || (w.length >= 3 && x.length >= 3 && (x.startsWith(w) || w.startsWith(x))))) hit++;
        let score = hit / q.length;
        if (normalizeLetters(t.title).includes(nq)) score = Math.max(score, 1);
        if (score >= 0.6) scored.push({ t, score });
      }
      return scored.sort((a, b) => (b.score - a.score) || ((a.t.completed ? 1 : 0) - (b.t.completed ? 1 : 0)) || (new Date(a.t.due) - new Date(b.t.due)))
        .slice(0, 3).map(x => x.t);
    },
    parse(text, tasks, now) {
      const n = normalizeLetters(String(text || '')).replace(/[\u064B-\u0652]/g, '').trim();
      for (const [kind, verb] of Commands.VERBS) {
        const m = new RegExp('^' + verb + '\\s+(?:مهمه\\s+|المهمه\\s+)?(.+)$', 'u').exec(n);
        if (!m) continue;
        let rest = m[1].replace(/(^|\s)لل(?=(?:سبت|احد|اثنين|ثلاثاء|اربعاء|خميس|جمعه|اسبوع|شهر|ساعه|صبح|ضهر|ظهر|عصر|مغرب|ليل))/g, '$1ال')
          .replace(/(^|\s)ل(?=(?:بكر|بعد\s*بكر|غد|يوم|الاسبوع|الشهر|الساعه|اخر|اول|ال(?:سبت|احد|اثنين|ثلاثاء|اربعاء|خميس|جمعه)))/g, '$1');
        let query = rest, when = null;
        if (kind === 'move') {
          const r = parse(rest, now);
          query = r.title || rest;
          if (r.dateDetected || r.timeDetected) when = { date: r.date, dateDetected: r.dateDetected, timeDetected: r.timeDetected };
        }
        query = query.replace(/\s*(خلاص|الحمد\s*لله)\s*$/u, '').trim();
        if (!query) return null;
        return { kind, query, when, candidates: Commands.match(query, tasks, kind) };
      }
      return null;
    },
    // New due date for a «move» command on task t.
    moveDate(t, when, now) {
      const d = new Date(t.due);
      if (!when) return Swipe.postponeDate(d, now);
      if (when.dateDetected && when.timeDetected) return when.date;
      return D.atTime(when.date, d.getHours(), d.getMinutes()); // day only: keep the task's time
    }
  };

  // ---------- Natural-language search (5.6) ----------
  // «مهام بلجرشي الأسبوع ده», «المتأخر في العمل», «اللي خلصته امبارح».
  // Pulls out status / period / category words; the rest is text to match.
  const CAT_WORDS = [['work', 'العمل|عمل|الشغل|شغل'], ['finance', 'الماليه|ماليه|فلوس'], ['personal', 'شخصي|الشخصي|شخصيه'],
    ['learning', 'التعلم|تعلم|المذاكره|مذاكره'], ['health', 'الصحه|صحه'], ['other', 'اخري|الاخري']];
  const QSearch = {
    parse(q, now) {
      let t = ' ' + normalizeLetters(String(q || '')).replace(/[\u064B-\u0652]/g, '').toLowerCase().replace(/\s+/g, ' ').trim() + ' ';
      const f = { status: null, from: null, to: null, category: null, labels: [] };
      const take = (re, fn) => { const m = re.exec(t); if (m) { fn(m); t = t.replace(re, ' '); return true; } return false; };
      const sod = D.startOfDay(now), sow = D.startOfWeek(now);
      take(/ (?:المهام |مهام )?(?:المتاخره?|متاخره?|المتأخره?|الفايته?|اللي فاتت) /, () => { f.status = 'overdue'; f.labels.push('متأخرة'); });
      take(/ (?:اللي |الي )?(?:خلصته|خلصتها|خلصتهم|خلصت|انجزته|انجزتها|المنجزه?|المخلصه|المكتمله|منجزه) /, () => { f.status = 'done'; f.labels.push('منجزة'); });
      take(/ (?:المفتوحه|اللي لسه|اللي باقيه|الباقيه|الباقي) /, () => { f.status = 'open'; f.labels.push('مفتوحة'); });
      const P = [
        [/ (?:الاسبوع ده|الاسبوع دا|هذا الاسبوع|الاسبوع الحالي) /, () => [sow, D.addDays(sow, 7), 'الأسبوع ده']],
        [/ (?:الاسبوع الجاي|الاسبوع القادم|الاسبوع اللي جاي) /, () => [D.addDays(sow, 7), D.addDays(sow, 14), 'الأسبوع الجاي']],
        [/ (?:الاسبوع اللي فات|الاسبوع الماضي) /, () => [D.addDays(sow, -7), sow, 'الأسبوع اللي فات']],
        [/ (?:الشهر ده|الشهر دا|هذا الشهر) /, () => { const a = new Date(now.getFullYear(), now.getMonth(), 1); return [a, new Date(now.getFullYear(), now.getMonth() + 1, 1), 'الشهر ده']; }],
        [/ (?:امبارح|امس|البارحه) /, () => [D.addDays(sod, -1), sod, 'امبارح']],
        [/ (?:النهارده|اليوم|النهاردة) /, () => [sod, D.addDays(sod, 1), 'النهارده']],
        [/ (?:بكره|بكرا|غدا|بكرة) /, () => [D.addDays(sod, 1), D.addDays(sod, 2), 'بكرة']]];
      for (const [re, fn] of P) if (take(re, () => { const [a, b, l] = fn(); f.from = a; f.to = b; f.labels.push(l); })) break;
      for (const [id, words] of CAT_WORDS)
        if (take(new RegExp(' (?:في |فى |ف |بتاعه? |تبع )?(?:' + words + ') '), () => { f.category = id; f.labels.push(id); })) break;
      f.text = t.split(' ').filter(w => w && !/^(?:مهام|المهام|مهمه|المهمه|كل|اللي|الي|في|فى|عن|بتاع|بتاعه|ايه|وريني|هات|ابحث|دور)$/.test(w)).join(' ');
      f.active = !!(f.status || f.from || f.category);
      return f;
    },
    // Tasks matching the understood filters (text matched loosely by words).
    filter(tasks, f, now) {
      const words = Commands.tokens(f.text);
      return (tasks || []).filter(t => {
        if (!t) return false;
        const d = new Date(f.status === 'done' && t.completedAt ? t.completedAt : t.due);
        if (f.status === 'done' && !t.completed) return false;
        if (f.status === 'open' && t.completed) return false;
        if (f.status === 'overdue' && (t.completed || new Date(t.due) >= now)) return false;
        if (f.from && (d < f.from || d >= f.to)) return false;
        if (f.category && (t.category || 'work') !== f.category) return false;
        if (words.length) {
          const tt = Commands.tokens([t.title, t.details, t.notes].join(' '));
          if (!words.every(w => tt.some(x => x === w || (w.length >= 3 && (x.startsWith(w) || w.startsWith(x) && x.length >= 3))))) return false;
        }
        return true;
      }).sort((a, b) => (a.completed - b.completed) || (new Date(a.due) - new Date(b.due))).slice(0, 40);
    }
  };

  // ---------- Templates by voice (5.6) ----------
  // «جرد بلجرشي من القالب» → template «جرد شهري», title «جرد بلجرشي».
  const TemplateVoice = {
    PHRASE: /(?:^|\s)(?:من|ب|بال|عل[ىي])?\s*(?:ال)?قالب(?:\s+(?:بتاع|بتاع[ةه]))?(?=\s|$)/u,
    match(text, templates) {
      const n = String(text || '').replace(/[\u064B-\u0652]/g, '');
      const m = TemplateVoice.PHRASE.exec(n); if (!m || !(templates || []).length) return null;
      const before = n.slice(0, m.index).trim(), after = n.slice(m.index + m[0].length).trim();
      const words = Commands.tokens(before + ' ' + after);
      let best = null, bestScore = 0;
      for (const tp of templates) {
        const tw = Commands.tokens(tp.name || tp.title); if (!tw.length) continue;
        let hit = 0; for (const w of tw) if (words.some(x => x === w || (w.length >= 3 && x.length >= 3 && (x.startsWith(w) || w.startsWith(x))))) hit++;
        const sc = hit / tw.length; if (hit && sc > bestScore) { best = tp; bestScore = sc; }
      }
      if (!best && templates.length === 1) best = templates[0];
      if (!best) return null;
      // Rest = the spoken words around the phrase, minus a trailing «قالب X» name.
      let rest = before;
      if (after) rest = (rest + ' ' + after).trim();
      return { tpl: best, rest };
    }
  };

  // ---------- Notification buttons (5.6) ----------
  const NotifyActions = {
    // Reminder tags look like «<taskId>|<offset>|<ts>», «<taskId>|overdue|…»
    // or «<taskId>|snooze|…»; summaries/reviews have no task.
    taskId(tag) {
      const s = String(tag || ''), id = s.split('|')[0];
      if (!s.includes('|') || /^(summary|review|focus|brief|selftest)$/.test(id) || !/^[A-Za-z0-9_-]{4,64}$/.test(id)) return null;
      return id;
    },
    // New due date for «hour» / «tomorrow» pressed at time `at`.
    dateFor(action, dueDate, at) {
      if (action === 'hour') { const d = new Date(at.getTime() + 3600000); d.setSeconds(0, 0); d.setMinutes(Math.ceil(d.getMinutes() / 5) * 5); return d; }
      if (action === 'tomorrow') return Swipe.postponeDate(dueDate, at);
      return null;
    }
  };

  // ---------- Plan your day (5.6) ----------
  // Open tasks from before today, shown once each morning to decide.
  const DayPlan = {
    leftovers(tasks, now) {
      const sod = D.startOfDay(now);
      return (tasks || []).filter(t => t && !t.completed && new Date(t.due) < sod)
        .sort((a, b) => new Date(a.due) - new Date(b.due));
    },
    due(settings, tasks, now) {
      if (!settings || settings.morningPlan === false) return false;
      if (now.getHours() < 4) return false;
      if (settings.lastPlan === Home.dayKey(now)) return false;
      return DayPlan.leftovers(tasks, now).length > 0;
    },
    // «النهارده»: same clock time today if still ahead, else the next hour.
    today(dueDate, now) {
      const d = D.atTime(now, dueDate.getHours(), dueDate.getMinutes());
      return d > now ? d : NotifyActions.dateFor('hour', null, now);
    }
  };

  // ---------- Personal greeting (5.7) ----------
  const Greeting = {
    title(now, name) {
      const h = now.getHours(), dow = now.getDay();
      let g = h >= 4 && h < 12 ? 'صباح الخير' : h >= 12 && h < 17 ? 'نهارك سعيد' : h >= 17 && h < 23 ? 'مساء الخير' : 'لسه صاحي';
      if (dow === 5 && h >= 4 && h < 17) g = 'جمعة مباركة';
      const n = String(name || '').trim().split(/\s+/)[0];
      return n ? (g === 'لسه صاحي' ? g + ' يا ' + n + '؟' : g + ' يا ' + n) : (g === 'لسه صاحي' ? g + '؟' : g);
    },
    // One personal sentence: the most useful thing to say right now.
    line({ now, name, next, overdue, total, remaining, streak }) {
      const h = now.getHours(), n = String(name || '').trim().split(/\s+/)[0];
      const you = n ? ' يا ' + n : '';
      if (h >= 23 || h < 4) return remaining ? 'الوقت اتأخر — اللي فاضل يستنى لبكرة، نام كويس.' : 'يومك خلص — تصبح على خير' + you + '.';
      if (total && !remaining && !overdue) return 'خلّصت كل مهام النهارده — برافو' + you + '.';
      if (next && h < 12) return { k: 'next', pre: 'أول حاجة النهارده: ', title: next.title, at: next.at };
      if (overdue === 1) return 'فيه مهمة متأخرة مستنياك — نخلّصها الأول؟';
      if (overdue > 1) return 'فيه ' + overdue + ' متأخرة — رتّبها وانت مرتاح.';
      if (streak >= 3) return 'إنجاز ' + streak + ' أيام ورا بعض — كمّل' + you + '.';
      if (next) return { k: 'next', pre: 'الجاي: ', title: next.title, at: next.at };
      if (h >= 17) return 'يومك هادي — وقت حلو تخطط لبكرة.';
      return 'يومك فاضي — ضيف أهم حاجة عايز تخلّصها.';
    }
  };

  const api = { Greeting, QSearch, TemplateVoice, NotifyActions, DayPlan, Postpone, Commands, Calendar, Review, Sync, Themes, D, Recurrence, parse, reminderLabel, normalizeLetters, ALLOWED_OFFSETS, Focus, Tasks, Home, Dictation, Format, QuickNL, Swipe, Backup, DeepLink, Overdue, AutoAdd, Ideas };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.EGOCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
