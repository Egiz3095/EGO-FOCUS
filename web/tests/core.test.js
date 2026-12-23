// Run: node web/tests/core.test.js  — same cases as the iOS ParserTests/RecurrenceTests.
const assert = require('assert');
const { parse, Recurrence, Focus, Tasks, Home, Dictation, Format, QuickNL, Swipe, Backup, DeepLink, Overdue, AutoAdd, Ideas, Themes, Sync } = require('../core.js');
const NOW = new Date(2026, 10, 21, 8, 0); // Sat 21 Nov 2026 08:00
const P = s => parse(s, NOW, [15]);
const ymdhm = d => [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()];
const ymd = d => ymdhm(d).slice(0, 3);
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', name, '-', e.message); } }

t('bills', () => { const r = P('ذكرني بمراجعة الفواتير بكرة الساعة 10 صباحاً'); assert.equal(r.title, 'مراجعة الفواتير'); assert.deepEqual(ymdhm(r.date), [2026,11,22,10,0]); assert.deepEqual(r.reminderOffsets, [0]); assert.ok(!r.needsClarification, r.issues.join()); });
t('sunday', () => { const r = P('أضف مهمة شراء مستلزمات المكتب يوم الأحد'); assert.equal(r.title, 'شراء مستلزمات المكتب'); assert.deepEqual(ymd(r.date), [2026,11,22]); assert.ok(!r.timeDetected); assert.ok(r.needsClarification); assert.deepEqual(r.reminderOffsets, [15]); });
t('meeting', () => { const r = P('عندي اجتماع غداً الساعة 3 عصراً'); assert.equal(r.title, 'اجتماع'); assert.deepEqual(ymdhm(r.date), [2026,11,22,15,0]); assert.ok(!r.needsClarification, r.issues.join()); });
t('rent', () => { const r = P('ذكرني بدفع الإيجار يوم 1 من الشهر'); assert.equal(r.title, 'دفع الإيجار'); assert.deepEqual(ymd(r.date), [2026,12,1]); assert.ok(r.needsClarification); assert.ok(r.hints.length); });
t('indic', () => { const r = P('اجتماع العملاء بكرة الساعة ١٠:٣٠ صباحا'); assert.equal(r.title, 'اجتماع العملاء'); assert.deepEqual(ymdhm(r.date), [2026,11,22,10,30]); });
t('half', () => { const r = P('مكالمة المورد بكرة الساعة 3 ونص العصر'); assert.deepEqual(ymdhm(r.date), [2026,11,22,15,30]); assert.equal(r.title, 'مكالمة المورد'); });
t('quarterTo', () => { const r = P('العشاء بكرة الساعة 9 الا ربع مساء'); assert.deepEqual(ymdhm(r.date), [2026,11,22,20,45]); });
t('lunch', () => { const r = P('موعد الغداء الساعة 1 الظهر'); assert.equal(r.title, 'موعد الغداء'); assert.deepEqual(ymdhm(r.date), [2026,11,21,13,0]); });
t('relHour', () => { const r = P('اتصل بالعميل بعد ساعة'); assert.equal(r.title, 'اتصل بالعميل'); assert.equal(r.date.getTime(), NOW.getTime() + 3600000); assert.ok(!r.needsClarification); });
t('daily', () => { const r = P('تمرين كل يوم الساعة 6 صباحا'); assert.equal(r.recurrence, 'daily'); assert.equal(r.title, 'تمرين'); assert.deepEqual(ymdhm(r.date), [2026,11,22,6,0]); });
t('weekly', () => { const r = P('اجتماع الفريق كل اثنين الساعة 9 صباحا'); assert.equal(r.recurrence, 'weekly'); assert.deepEqual(ymdhm(r.date), [2026,11,23,9,0]); });
t('ambiguous', () => { const r = P('اجتماع الساعة 4'); assert.deepEqual(ymdhm(r.date), [2026,11,21,16,0]); assert.ok(r.needsClarification); });
t('noDate', () => { const r = P('شراء هدية'); assert.equal(r.title, 'شراء هدية'); assert.ok(!r.dateDetected); assert.ok(r.needsClarification); });
t('offsetPhrase', () => { const r = P('ذكرني قبلها بساعة باجتماع المجلس يوم الخميس الساعة 11 صباحا'); assert.equal(r.title, 'اجتماع المجلس'); assert.deepEqual(r.reminderOffsets, [60]); assert.deepEqual(ymdhm(r.date), [2026,11,26,11,0]); });
t('numericDate', () => { const r = P('ادفع فاتورة الكهرباء 15/12'); assert.equal(r.title, 'ادفع فاتورة الكهرباء'); assert.deepEqual(ymd(r.date), [2026,12,15]); assert.ok(r.needsClarification); });
t('monthly31', () => { const r = P('دفع القسط يوم 31 من كل شهر الساعة 9 صباحا'); assert.equal(r.recurrence, 'monthly'); assert.equal(r.title, 'دفع القسط'); assert.deepEqual(ymdhm(r.date), [2026,12,31,9,0]); assert.ok(r.hints.length); });
t('egyptToday', () => { const r = P('مراجعة التقرير النهارده الساعة 5 مساء'); assert.equal(r.title, 'مراجعة التقرير'); assert.deepEqual(ymdhm(r.date), [2026,11,21,17,0]); });
t('afterTomorrow', () => { const r = P('زيارة الوالدة بعد بكرة الساعة 7 مساء'); assert.equal(r.title, 'زيارة الوالدة'); assert.deepEqual(ymdhm(r.date), [2026,11,23,19,0]); });
t('pastToday', () => { const r = P('اجتماع اليوم الساعة 7 صباحا'); assert.ok(r.needsClarification); });

t('rec daily/weekly', () => { const s = new Date(2026,10,21,9,30); assert.deepEqual(ymdhm(Recurrence.next(s,'daily',0)), [2026,11,22,9,30]); assert.deepEqual(ymdhm(Recurrence.next(s,'weekly',0)), [2026,11,28,9,30]); });
t('rec 31', () => { const f = Recurrence.next(new Date(2027,0,31,10,0),'monthly',31); assert.deepEqual(ymdhm(f),[2027,2,28,10,0]); const m = Recurrence.next(f,'monthly',31); assert.deepEqual(ymdhm(m),[2027,3,31,10,0]); assert.deepEqual(ymdhm(Recurrence.next(m,'monthly',31)),[2027,4,30,10,0]); });
t('rec leap', () => assert.deepEqual(ymdhm(Recurrence.next(new Date(2028,0,31,8,0),'monthly',31)),[2028,2,29,8,0]));
t('rec dec', () => assert.deepEqual(ymdhm(Recurrence.next(new Date(2026,11,15,8,0),'monthly',15)),[2027,1,15,8,0]));
t('rec skip', () => assert.deepEqual(ymdhm(Recurrence.nextOccurrence(new Date(2026,10,18,7,0), NOW,'daily',0)),[2026,11,22,7,0]));
t('rec occurs', () => { const s = new Date(2027,0,31,9,0); assert.ok(Recurrence.occursOn(new Date(2027,1,28),s,'monthly',31)); assert.ok(!Recurrence.occursOn(new Date(2027,1,27),s,'monthly',31)); assert.ok(!Recurrence.occursOn(new Date(2027,0,30),s,'daily',0)); assert.ok(Recurrence.occursOn(new Date(2027,1,7),s,'weekly',0)); });

// ---------- Overdue re-reminders (3.5) ----------
// Rule: due 9:00 not done -> 10:00 same day, then daily 9:00 until done.
t('overdue chain', () => {
  const due = new Date(2026, 11, 21, 9, 0), from = new Date(2026, 11, 21, 8, 0), until = new Date(2026, 11, 25, 23, 59);
  const c = Overdue.chain(due, from, until);
  assert.deepEqual(c.map(x => x.kind), ['plus1h', 'daily', 'daily', 'daily', 'daily']);
  assert.deepEqual(c.map(x => ymdhm(x.fire)), [[2026,12,21,10,0],[2026,12,22,9,0],[2026,12,23,9,0],[2026,12,24,9,0],[2026,12,25,9,0]]);
});
t('overdue chain future only + horizon', () => {
  const due = new Date(2026, 11, 21, 9, 0);
  // Already past +1h and two dailies: only future fires are scheduled.
  const c = Overdue.chain(due, new Date(2026, 11, 23, 12, 0), new Date(2027, 0, 20, 9, 0));
  assert.deepEqual(ymdhm(c[0].fire), [2026,12,24,9,0]);
  assert.ok(c.every(x => x.kind === 'daily' && x.fire.getHours() === 9 && x.fire.getMinutes() === 0));
  assert.deepEqual(ymdhm(c.at(-1).fire), [2027,1,20,9,0]); // 30 days after due
});
t('overdue late-night due', () => {
  const due = new Date(2026, 11, 21, 23, 30);
  const c = Overdue.chain(due, new Date(2026, 11, 21, 22, 0), new Date(2026, 11, 24, 0, 0));
  assert.deepEqual(c.map(x => ymdhm(x.fire)), [[2026,12,22,0,30],[2026,12,22,23,30],[2026,12,23,23,30]]);
});
t('overdue recurring stops at next occurrence', () => {
  const due = new Date(2026, 11, 21, 9, 0), next = Recurrence.next(due, 'daily', 0);
  const c = Overdue.chain(due, new Date(2026, 11, 21, 8, 0), new Date(2026, 11, 28, 9, 0), next);
  assert.deepEqual(c.map(x => x.kind), ['plus1h']); // next occurrence's own reminder is the daily one
  const weekly = Overdue.chain(due, new Date(2026, 11, 21, 8, 0), new Date(2026, 11, 28, 9, 0), Recurrence.next(due, 'weekly', 0));
  assert.equal(weekly.length, 7); // +1h and 6 dailies before next week
});
t('overdue texts + idempotent ids', () => {
  assert.equal(Overdue.text('due', 'جرد'), 'حان وقت: جرد');
  assert.equal(Overdue.text('plus1h', 'جرد'), 'لسه ما اتعملتش: جرد');
  assert.equal(Overdue.text('daily', 'جرد'), 'لم يتم إنجاز هذه المهمة: جرد');
  const due = new Date(2026, 11, 21, 9, 0), from = new Date(2026, 11, 21, 8, 0), until = new Date(2026, 11, 28, 9, 0);
  const ids = () => Overdue.chain(due, from, until).map(c => `t1|overdue|${c.kind}|${c.fire.getTime()}`);
  assert.deepEqual(ids(), ids()); // same chain every sync: no duplicates
  assert.equal(new Set(ids()).size, ids().length);
});


// ---------- Voice keywords + auto-add (3.6) ----------
// Dictate the complete task: date, time, recurrence, difficulty/priority,
// reminder, category, top-3 — keywords stripped, preview shows all.
t('voice kw: his full example in one sentence', () => {
  const now = new Date(2026, 11, 21, 22, 12);
  const r = QuickNL.accept(parse('جرد مصنع بلجرشي 27/12 الساعة 10 الصبح مهمة صعبة تتكرر كل شهر ذكرني قبلها بيوم', now, [0]));
  assert.ok(r); assert.equal(r.title, 'جرد مصنع بلجرشي');
  assert.deepEqual(ymdhm(r.date), [2026,12,27,10,0]);
  assert.equal(r.priority, 'high'); assert.equal(r.recurrence, 'monthly');
  assert.deepEqual(r.reminderOffsets, [1440]); assert.ok(r.keywordDetected);
});
t('voice kw: priority and difficulty words', () => {
  const now = new Date(2026, 11, 21, 22, 12);
  const q = x => QuickNL.accept(parse(x, now, [0]));
  assert.equal(q('اتصال بأحمد بكرة 9 الصبح عاجلة').priority, 'urgent');
  assert.equal(q('اتصال بكرة ضروري جداً').priority, 'urgent');
  assert.equal(q('اجتماع بكرة 10 مهم').priority, 'high');
  assert.equal(q('مراجعة أولوية عالية بكرة').priority, 'high');
  assert.equal(q('مذاكرة عادية بعد بكرة').priority, 'normal');
  const low = q('شراء هدية بسيطة مش مستعجلة بدون تذكير');
  assert.equal(low.title, 'شراء هدية'); assert.equal(low.priority, 'low');
  assert.equal(low.reminderOff, true); assert.deepEqual(low.reminderOffsets, []);
  assert.equal(q('مشوار سهل بكرة').priority, 'low');
  // «مهمة» as a title noun is not eaten.
  const noun = q('مهمة الجرد بكرة');
  assert.equal(noun.title, 'الجرد'); assert.equal(noun.priority, null);
});
t('voice kw: recurrence, no-recurrence, reminder, category, top3', () => {
  const now = new Date(2026, 11, 21, 22, 12);
  const q = x => QuickNL.accept(parse(x, now, [0]));
  assert.equal(q('تمرين كل يوم 7 الصبح').recurrence, 'daily');
  assert.equal(q('مراجعة الحسابات كل خميس تصنيف شغل').category, 'work');
  assert.equal(q('مراجعة الحسابات كل خميس تصنيف شغل').recurrence, 'weekly');
  const once = q('دفع الفاتورة مرة واحدة ما تتكررش');
  assert.equal(once.title, 'دفع الفاتورة'); assert.equal(once.recurrence, 'none');
  assert.ok(once.recurrenceExplicit);
  assert.deepEqual(q('اجتماع بكرة ذكرني قبلها بساعة').reminderOffsets, [60]);
  assert.deepEqual(q('اجتماع بكرة ذكرني قبلها بنص ساعة').reminderOffsets, [30]);
  assert.deepEqual(q('اجتماع بكرة ذكرني قبلها بربع ساعة').reminderOffsets, [15]);
  assert.equal(q('زيارة الطبيب تصنيف صحة يوم الأحد 11 الصبح').category, 'health');
  assert.equal(q('دفع الإيجار تصنيف مالية يوم 1').category, 'finance');
  const top = q('تمرين كل يوم 7 الصبح أهم مهمة');
  assert.equal(top.top3, true); assert.equal(top.title, 'تمرين');
  assert.equal(q('مراجعة من أهم 3 بكرة').top3, true);
  // Bare category words stay in the title (only «تصنيف …» counts).
  assert.equal(q('اجتماع شغل بكرة').category, null);
});
t('voice kw: keyword-only task accepted, plain title still not', () => {
  const now = new Date(2026, 11, 21, 22, 12);
  const q = x => QuickNL.accept(parse(x, now, [0]));
  assert.ok(q('شراء هدية بسيطة'));
  assert.equal(q('شراء هدية'), null);
  assert.equal(q('جرد 31/2 مهمة صعبة'), null); // impossible date still rejected
});
t('auto-add eligibility: add mode only, cancel/compose/setting stop it', () => {
  const base = { enabled: true, editing: false, cancelled: false, composing: false,
    title: 'جرد بكرة', parsed: { title: 'جرد' } };
  assert.equal(AutoAdd.DELAY_MS, 8000);
  assert.equal(AutoAdd.delayMs({ autoAddAfterDictation: true }), 8000);          // old installs get the new default
  assert.equal(AutoAdd.delayMs({ autoAddAfterDictation: true, autoAddDelay: 12 }), 12000);
  assert.equal(AutoAdd.delayMs({ autoAddAfterDictation: true, autoAddDelay: 3 }), 8000);  // not a choice any more
  assert.equal(AutoAdd.delayMs({ autoAddAfterDictation: false, autoAddDelay: 5 }), 0);
  assert.ok(AutoAdd.eligible(base));
  assert.ok(!AutoAdd.eligible({ ...base, editing: true }));   // edit never auto-saves
  assert.ok(!AutoAdd.eligible({ ...base, enabled: false }));
  assert.ok(!AutoAdd.eligible({ ...base, cancelled: true }));
  assert.ok(!AutoAdd.eligible({ ...base, composing: true })); // still dictating
  assert.ok(!AutoAdd.eligible({ ...base, parsed: null }));    // nothing understood
  assert.ok(!AutoAdd.eligible({ ...base, title: '  ' }));
});


// ---------- Focus sessions ----------
const T0 = new Date(2026, 10, 21, 9, 0, 0);
const plus = (d, sec) => new Date(d.getTime() + sec * 1000);

t('focus create/clamp', () => {
  const s = Focus.create('a', 'task1', 'مراجعة', 25, T0);
  assert.equal(s.plannedSeconds, 1500); assert.equal(s.status, 'running'); assert.equal(s.taskID, 'task1');
  assert.equal(Focus.clampMinutes(3), 5); assert.equal(Focus.clampMinutes(999), 180); assert.equal(Focus.clampMinutes(27), 25);
  assert.equal(Focus.create('b', null, '', 50, T0).title, 'تركيز حر');
});
t('focus elapsed/remaining from timestamps', () => {
  const s = Focus.create('a', null, 'x', 25, T0);
  assert.equal(Focus.elapsed(s, plus(T0, 600)), 600);
  assert.equal(Focus.remaining(s, plus(T0, 600)), 900);
  assert.equal(Focus.remaining(s, plus(T0, 99999)), 0);
  assert.equal(Focus.endsAt(s).getTime(), plus(T0, 1500).getTime());
});
t('focus pause/resume accumulates honestly', () => {
  const s = Focus.create('a', null, 'x', 25, T0);
  Focus.pause(s, plus(T0, 300));
  assert.equal(s.status, 'paused'); assert.equal(Focus.elapsed(s, plus(T0, 3600)), 300);
  Focus.resume(s, plus(T0, 3600));
  assert.equal(Focus.elapsed(s, plus(T0, 3900)), 600);
  assert.equal(Focus.endsAt(s).getTime(), plus(T0, 3600 + 1200).getTime());
});
t('focus settle auto-completes at real end time', () => {
  const s = Focus.create('a', null, 'x', 25, T0);
  assert.ok(!Focus.settle(s, plus(T0, 60)));
  assert.ok(Focus.settle(s, plus(T0, 7200))); // reopened 2h later
  assert.equal(s.status, 'completed');
  assert.equal(s.endedAt, plus(T0, 1500).toISOString());
  assert.equal(Focus.focusedSeconds(s), 1500);
});
t('focus cancel counts elapsed only', () => {
  const s = Focus.create('a', null, 'x', 50, T0);
  Focus.finish(s, plus(T0, 420), false);
  assert.equal(s.status, 'cancelled'); assert.equal(Focus.focusedSeconds(s), 420);
});
t('focus report today/week/total/byTask', () => {
  const mk = (id, taskID, title, ended, sec, status) => ({ id, taskID, title, plannedSeconds: sec,
    startedAt: plus(ended, -sec).toISOString(), accumulatedSeconds: sec, runningSince: null,
    endedAt: ended.toISOString(), status: status || 'completed', createdAt: ended.toISOString(), updatedAt: ended.toISOString() });
  const list = [mk('1', 't1', 'أ', T0, 1500), mk('2', 't1', 'أ', plus(T0, -86400), 600),
    mk('3', null, 'تركيز حر', plus(T0, -10 * 86400), 3000),
    Focus.create('4', 't2', 'جارية', 25, T0)];
  const r = Focus.report(list, plus(T0, 3600));
  assert.equal(r.todaySeconds, 1500); assert.equal(r.weekSeconds, 2100);
  assert.equal(r.totalSeconds, 5100); assert.equal(r.completedCount, 3);
  assert.equal(r.byTask[0].seconds, 3000); assert.equal(r.byTask[1].sessions, 2);
});
t('focus sanitize drops junk, dedupes, one active', () => {
  const good = Focus.create('a', null, 'x', 25, T0);
  const second = Focus.create('b', null, 'y', 25, T0);
  const out = Focus.sanitize([good, second, good, null, { id: 'c' },
    { id: 'd', plannedSeconds: 999999, startedAt: T0.toISOString(), status: 'completed' },
    { id: 'e', plannedSeconds: 1500, startedAt: 'not-a-date', status: 'completed' }]);
  assert.equal(out.length, 2);
  assert.equal(out.filter(s => Focus.isActive(s)).length, 1);
  assert.deepEqual(Focus.sanitize(undefined), []);
  assert.deepEqual(Focus.sanitize('junk'), []);
});

// ---------- Tasks tab grouping + dictation insertion ----------
t('tasks group overdue/today/upcoming/completed', () => {
  const mk = (id, due, extra) => Object.assign({ id, title: id, due: due.toISOString(), priority: 'normal', completed: false }, extra);
  const g = Tasks.group([
    mk('late', new Date(2026, 10, 21, 7, 0)),
    mk('today', new Date(2026, 10, 21, 18, 0)),
    mk('tomorrow', new Date(2026, 10, 22, 9, 0)),
    mk('done', new Date(2026, 10, 20, 9, 0), { completed: true, completedAt: new Date(2026, 10, 21, 7, 30).toISOString() }),
    mk('urgent-today', new Date(2026, 10, 21, 18, 0), { priority: 'urgent' })
  ], NOW);
  assert.deepEqual(g.overdue.map(x => x.id), ['late']);
  assert.deepEqual(g.today.map(x => x.id), ['urgent-today', 'today']); // same time: priority first
  assert.deepEqual(g.upcoming.map(x => x.id), ['tomorrow']);
  assert.deepEqual(g.completed.map(x => x.id), ['done']);
  assert.deepEqual(Tasks.group(null, NOW), { overdue: [], today: [], upcoming: [], completed: [] });
});
t('home next task: overdue, then today, then upcoming', () => {
  const mk = (id, due, extra) => Object.assign({ id, title: id, due: due.toISOString(), priority: 'normal', completed: false }, extra);
  const list = [mk('tomorrow', new Date(2026, 10, 22, 9, 0)), mk('today-late', new Date(2026, 10, 21, 18, 0)),
    mk('today-early', new Date(2026, 10, 21, 10, 0)), mk('late', new Date(2026, 10, 21, 7, 0)),
    mk('done-late', new Date(2026, 10, 20, 9, 0), { completed: true })];
  assert.equal(Home.nextTask(list, NOW).id, 'late');
  assert.equal(Home.nextTask(list.filter(x => x.id !== 'late'), NOW).id, 'today-early');
  assert.equal(Home.nextTask([mk('tomorrow', new Date(2026, 10, 22, 9, 0))], NOW).id, 'tomorrow');
  assert.equal(Home.nextTask([], NOW), null);
});
t('home week strip: Sunday first, today flagged', () => {
  const w = Home.weekStrip(NOW); // Sat 21 Nov 2026
  assert.equal(w.length, 7);
  assert.deepEqual(ymd(w[0].day), [2026, 11, 15]); // Sunday
  assert.deepEqual(ymd(w[6].day), [2026, 11, 21]); // Saturday = today
  assert.deepEqual(w.map(x => x.isToday), [false, false, false, false, false, false, true]);
});
t('home reschedule overdue to today, pure with undo data', () => {
  const mk = (id, due, extra) => Object.assign({ id, title: id, due: due.toISOString(), priority: 'normal', completed: false }, extra);
  const list = [mk('late-am', new Date(2026, 10, 20, 7, 30)), mk('late-pm', new Date(2026, 10, 20, 18, 0)),
    mk('today', new Date(2026, 10, 21, 18, 0)), mk('done', new Date(2026, 10, 19, 9, 0), { completed: true })];
  const plan = Home.rescheduleOverdue(list, NOW); // NOW = 08:00
  assert.deepEqual(plan.map(x => x.id), ['late-am', 'late-pm']);
  assert.deepEqual(ymdhm(new Date(plan[0].to)), [2026, 11, 21, 9, 0]);  // past time -> next hour
  assert.deepEqual(ymdhm(new Date(plan[1].to)), [2026, 11, 21, 18, 0]); // keeps its time
  assert.equal(plan[0].from, list[0].due);
  assert.equal(list[0].due, new Date(2026, 10, 20, 7, 30).toISOString()); // not mutated
  assert.deepEqual(Home.rescheduleOverdue([], NOW), []);
});
t('home timeline: timed order, untimed group, now marker', () => {
  const mk = (id, h, m, extra) => ({ t: Object.assign({ id, title: id, priority: 'normal' }, extra), date: new Date(2026, 10, 21, h, m), proj: false });
  const tl = Home.timeline([mk('evening', 18, 0), mk('morning', 7, 0), mk('anytime-low', 0, 0),
    mk('anytime-urgent', 0, 0, { priority: 'urgent' }), mk('noon', 12, 30), null, { t: null, date: new Date() }], NOW); // NOW 08:00
  assert.deepEqual(tl.timed.map(x => x.t.id), ['morning', 'noon', 'evening']);
  assert.deepEqual(tl.untimed.map(x => x.t.id), ['anytime-urgent', 'anytime-low']);
  assert.equal(tl.nowIndex, 1); // marker between morning and noon
  assert.equal(Home.timeline([mk('early', 6, 0)], NOW).nowIndex, 1); // all past: marker at end
  assert.equal(Home.timeline([mk('late', 23, 0)], NOW).nowIndex, 0);
  assert.deepEqual(Home.timeline([], NOW), { timed: [], untimed: [], nowIndex: 0 });
});
t('home top3: limit 3, toggle, day reset, sanitize', () => {
  let r = Home.toggleTop3(null, 'a', NOW); assert.ok(r.ok && r.added);
  r = Home.toggleTop3(r.state, 'b', NOW); r = Home.toggleTop3(r.state, 'c', NOW);
  assert.deepEqual(r.state.ids, ['a', 'b', 'c']);
  const full = Home.toggleTop3(r.state, 'd', NOW);
  assert.ok(!full.ok); assert.deepEqual(full.state.ids, ['a', 'b', 'c']);
  const off = Home.toggleTop3(r.state, 'b', NOW);
  assert.ok(off.ok && !off.added); assert.deepEqual(off.state.ids, ['a', 'c']);
  const tomorrow = new Date(2026, 10, 22, 8, 0);
  assert.deepEqual(Home.sanitizeTop3(r.state, tomorrow), { date: '2026-11-22', ids: [] }); // resets next day
  assert.deepEqual(Home.sanitizeTop3({ date: '2026-11-21', ids: ['a', 'a', 5, '', 'b', 'c', 'd'] }, NOW).ids, ['a', 'b', 'c']);
  assert.deepEqual(Home.sanitizeTop3('junk', NOW).ids, []);
});
t('home brief: morning/evening switch, counts, dismiss, roll plan', () => {
  const mk = (id, due, extra) => Object.assign({ id, title: id, due: due.toISOString(), priority: 'normal', completed: false }, extra);
  const list = [mk('late', new Date(2026, 10, 20, 9, 0)), mk('today', new Date(2026, 10, 21, 18, 0)),
    mk('tomorrow', new Date(2026, 10, 22, 9, 0)),
    mk('done', new Date(2026, 10, 21, 7, 0), { completed: true, completedAt: new Date(2026, 10, 21, 7, 30).toISOString() })];
  const am = Home.brief(list, NOW, '');
  assert.equal(am.mode, 'morning'); assert.equal(am.todayCount, 1); assert.equal(am.overdue, 1);
  assert.equal(am.top.id, 'late'); assert.ok(am.show);
  assert.ok(!Home.brief(list, NOW, am.key).show); // dismissed for this morning
  const pm = Home.brief(list, new Date(2026, 10, 21, 19, 0), am.key);
  assert.equal(pm.mode, 'evening'); assert.ok(pm.show); // morning dismissal does not hide evening
  assert.equal(pm.doneToday, 1); assert.equal(pm.remaining, 2); // late + today, not tomorrow
  const withEvents = Home.brief(list, new Date(2026, 10, 21, 19, 0), '',
    [{ completedAt: new Date(2026, 10, 21, 10, 0).toISOString() }, { completedAt: new Date(2026, 10, 20, 10, 0).toISOString() }]);
  assert.equal(withEvents.doneToday, 1);
  const plan = Home.rollRemaining(list, new Date(2026, 10, 21, 19, 0));
  assert.deepEqual(plan.map(x => x.id), ['late', 'today']);
  assert.deepEqual(ymdhm(new Date(plan[1].to)), [2026, 11, 22, 18, 0]);
  assert.equal(plan[0].from, list[0].due); // undo data, list untouched
  assert.equal(list[1].due, new Date(2026, 10, 21, 18, 0).toISOString());
});
t('home search: tasks + notes, Arabic-insensitive, locked title-only', () => {
  const tasks = [{ id: 't1', title: 'مراجعة الفواتير', details: '', notes: '', due: new Date(2026, 10, 22, 9, 0).toISOString(), priority: 'normal', completed: false },
    { id: 't2', title: 'اجتماع', details: 'عن فاتورة الكهرباء', notes: '', due: new Date(2026, 10, 21, 9, 0).toISOString(), priority: 'normal', completed: false },
    { id: 't3', title: 'شراء خبز', details: '', notes: '', due: new Date(2026, 10, 21, 9, 0).toISOString(), priority: 'normal', completed: false }];
  const notes = [{ id: 'n1', title: 'أفكار المشروع', text: 'خطة الإطلاق', locked: false, updatedAt: new Date(2026, 10, 20).toISOString() },
    { id: 'n2', title: 'سرية', text: 'فواتير مخفية', locked: true, updatedAt: new Date(2026, 10, 21).toISOString() }];
  const r = Home.search(tasks, notes, 'فواتير');
  assert.deepEqual(r.tasks.map(x => x.id), ['t1']); // t2 has فاتورة (singular), not فواتير
  assert.deepEqual(r.notes.map(x => x.id), []);     // locked note body never searched
  assert.deepEqual(Home.search(tasks, notes, 'افكار').notes.map(x => x.id), ['n1']); // أ folded
  assert.deepEqual(Home.search(tasks, notes, 'سريه').notes.map(x => x.id), ['n2']);  // ة folded, title ok
  assert.deepEqual(Home.search(tasks, notes, '  '), { tasks: [], notes: [] });
  assert.deepEqual(Home.search(null, null, 'x'), { tasks: [], notes: [] });
});
t('dictation appends without wiping, with spacing', () => {
  assert.equal(Dictation.insert('', 'اجتماع بكرة').text, 'اجتماع بكرة');
  assert.equal(Dictation.insert('اجتماع', 'بكرة الساعة 10').text, 'اجتماع بكرة الساعة 10');
  assert.equal(Dictation.insert('اجتماع ', 'بكرة').text, 'اجتماع بكرة');
  assert.equal(Dictation.insert('ملاحظة مهمة', '  ').text, 'ملاحظة مهمة');
});
t('dictation inserts at cursor and replaces selection', () => {
  const mid = Dictation.insert('اشتري خبز ولبن', 'جبنة', 5, 5);
  assert.equal(mid.text, 'اشتري جبنة خبز ولبن'); assert.equal(mid.cursor, 10);
  assert.equal(Dictation.insert('اشتري خبز', 'لبن', 6, 9).text, 'اشتري لبن');
  assert.equal(Dictation.insert('تمام', '، شكراً').text, 'تمام، شكراً');
});
t('dictation routing: iOS always keyboard mic, non-iOS direct when supported', () => {
  const iphone = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15', platform: 'iPhone', maxTouchPoints: 5 };
  const ipadDesktop = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', platform: 'MacIntel', maxTouchPoints: 5 };
  const mac = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', platform: 'MacIntel', maxTouchPoints: 0 };
  const android = { userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/130', platform: 'Linux armv8l', maxTouchPoints: 5 };
  assert.equal(Dictation.isIOS(iphone), true);
  assert.equal(Dictation.isIOS(ipadDesktop), true);   // iPadOS desktop UA + touch
  assert.equal(Dictation.isIOS(mac), false);          // real Mac: no touch points
  assert.equal(Dictation.isIOS(android), false);
  assert.deepEqual(Dictation.route(iphone, true, 'noteBody'), { mode: 'keyboard', ios: true, targetId: 'noteBody' });
  assert.equal(Dictation.route(ipadDesktop, true, 'noteTitle').mode, 'keyboard');
  assert.equal(Dictation.route(android, true, 'quickInput').mode, 'direct');
  assert.equal(Dictation.route(mac, true, 'qaTitle').mode, 'direct');
  assert.equal(Dictation.route(android, false, 'quickInput').mode, 'keyboard');
  assert.equal(Dictation.route({}, false, null).targetId, null);
});
t('dictation session text keeps interim-only results (iOS note body)', () => {
  assert.equal(Dictation.sessionText('', 'اكتب الملاحظة'), 'اكتب الملاحظة');
  assert.equal(Dictation.sessionText('الجزء الأول', 'والثاني'), 'الجزء الأول والثاني');
  assert.equal(Dictation.sessionText('  ', ''), '');
  assert.equal(Dictation.sessionText('  ', ''), '');
});



// ---------- Ideas pack (3.8) ----------
t('ideas: several tasks in one dictation split with own dates', () => {
  const now = new Date(2026, 11, 21, 8, 0); // Mon 21 Dec 2026
  const multi = Ideas.splitTasks('اتصال بأحمد بكرة 9 الصبح، ودفع الفاتورة الخميس 10 الصبح، وتمرين كل يوم 7 الصبح', now, [0]);
  assert.ok(multi); assert.equal(multi.length, 3);
  assert.deepEqual(multi.map(r => r.title), ['اتصال بأحمد', 'دفع الفاتورة', 'تمرين']);
  assert.deepEqual(ymdhm(multi[0].date), [2026,12,22,9,0]);
  assert.deepEqual(ymdhm(multi[1].date), [2026,12,24,10,0]);
  assert.equal(multi[2].recurrence, 'daily');
  const semi = Ideas.splitTasks('اجتماع بكرة 9 الصبح؛ مراجعة التقرير الخميس 10 الصبح', now, [0]);
  assert.equal(semi.length, 2);
  const then = Ideas.splitTasks('اتصال بأحمد بكرة 9 الصبح وبعدين دفع الفاتورة الخميس 10 الصبح', now, [0]);
  assert.equal(then.length, 2);
  // A part with no date/keyword of its own: one ordinary task, no split.
  assert.equal(Ideas.splitTasks('شراء لبن، وخبز بكرة 9 الصبح', now, [0]), null);
  assert.equal(Ideas.splitTasks('اجتماع بكرة 9 الصبح', now, [0]), null);
});
t('ideas: voice subtasks with ordinal markers', () => {
  const r = Ideas.parseSubtasks('جرد المصنع: أولاً عد البلك، ثانياً مراجعة الفواتير، ثالثاً التقرير');
  assert.equal(r.head, 'جرد المصنع');
  assert.deepEqual(r.subtasks, ['عد البلك', 'مراجعة الفواتير', 'التقرير']);
  assert.equal(Ideas.parseSubtasks('اجتماع: مع أحمد'), null); // ordinary colon
  assert.deepEqual(Ideas.subtaskProgress([{ title: 'أ', done: true }, { title: 'ب', done: false }, { title: 'ج', done: false }]), { done: 1, total: 3 });
  assert.equal(Ideas.subtaskProgress([]), null);
  assert.equal(Ideas.sanitizeSubtasks([{ title: ' أ ' }, { title: '' }, null, { title: 'ب', done: 1 }]).length, 2);
});
t('ideas: duplicate detection folds Arabic and ignores done/self', () => {
  const tasks = [
    { id: '1', title: 'جرد مصنع بلجرشي', completed: false, due: '2026-12-27T10:00:00' },
    { id: '2', title: 'دفع الفاتورة', completed: true, due: '2026-12-24T10:00:00' }
  ];
  assert.equal(Ideas.findDuplicate(tasks, 'جرد مصنع بلجرشي').id, '1');
  assert.equal(Ideas.findDuplicate(tasks, 'جرد مصنع بلجرشى').id, '1');
  assert.equal(Ideas.findDuplicate(tasks, 'دفع الفاتورة'), null); // completed
  assert.equal(Ideas.findDuplicate(tasks, 'جرد مصنع بلجرشي', '1'), null); // self
  assert.equal(Ideas.findDuplicate(tasks, 'تمرين الصباح'), null);
});
t('ideas: conflict at the same minute, recurring included', () => {
  const tasks = [
    { id: '1', title: 'اجتماع', completed: false, due: new Date(2026, 11, 22, 9, 0).toISOString(), recurrence: 'none' },
    { id: '2', title: 'تمرين', completed: false, due: new Date(2026, 11, 21, 7, 0).toISOString(), recurrence: 'daily', anchorDay: 0 }
  ];
  assert.equal(Ideas.findConflict(tasks, new Date(2026, 11, 22, 9, 0)).id, '1');
  assert.equal(Ideas.findConflict(tasks, new Date(2026, 11, 25, 7, 0)).id, '2'); // daily occurrence
  assert.equal(Ideas.findConflict(tasks, new Date(2026, 11, 22, 10, 0)), null);
  assert.equal(Ideas.findConflict(tasks, new Date(2026, 11, 22, 9, 0), '1'), null);
});
t('ideas: template save + one-tap instantiate resets subtasks', () => {
  const now = new Date(2026, 11, 21, 8, 0);
  const tpl = Ideas.templateFromTask({ title: 'جرد شهري', due: new Date(2026, 11, 27, 10, 0).toISOString(),
    priority: 'high', category: 'work', recurrence: 'monthly', offsets: [1440],
    subtasks: [{ id: 'a', title: 'عد البلك', done: true }] }, 'tpl1');
  assert.equal(tpl.hour, 10); assert.equal(tpl.subtasks[0].done, false);
  const draft = Ideas.instantiateTemplate(tpl, new Date(2026, 11, 22), now);
  assert.deepEqual(ymdhm(draft.due), [2026,12,22,10,0]);
  assert.equal(draft.title, 'جرد شهري'); assert.equal(draft.subtasks.length, 1);
  assert.equal(Ideas.sanitizeTemplates([tpl, null, { title: '' }]).length, 1);
});
t('ideas: morning/evening summary text', () => {
  const day = new Date(2026, 11, 21, 8, 0);
  const tasks = [
    { id: '1', title: 'جرد المصنع', completed: false, due: new Date(2026, 11, 21, 10, 0).toISOString() },
    { id: '2', title: 'اتصال بأحمد', completed: false, due: new Date(2026, 11, 21, 12, 0).toISOString() },
    { id: '3', title: 'بكرة', completed: false, due: new Date(2026, 11, 22, 9, 0).toISOString() }
  ];
  const morning = Ideas.summaryText('morning', tasks, [], day, ['1']);
  assert.ok(morning.includes('2') && morning.includes('جرد المصنع'));
  const evening = Ideas.summaryText('evening', tasks, [{ completedAt: new Date(2026, 11, 21, 9, 0).toISOString() }], day, []);
  assert.ok(evening.includes('أنجزت 1') && evening.includes('2'));
  assert.ok(Ideas.summaryText('morning', [], [], day, []).includes('لا مهام'));
});

// ---------- v2.5: natural-language quick add ----------
t('quick NL: tomorrow 9 morning (the example)', () => {
  const r = QuickNL.accept(P('اتصال بأحمد بكرة 9 الصبح'));
  assert.ok(r); assert.equal(r.title, 'اتصال بأحمد'); assert.deepEqual(ymdhm(r.date), [2026,11,22,9,0]);
});
t('quick NL: date only and time only are accepted with preview', () => {
  const d = QuickNL.accept(P('شراء مستلزمات بكرة'));
  assert.ok(d); assert.equal(d.title, 'شراء مستلزمات'); assert.deepEqual(ymd(d.date), [2026,11,22]);
  const tm = QuickNL.accept(P('مكالمة الساعة 9 مساء'));
  assert.ok(tm); assert.deepEqual(ymdhm(tm.date), [2026,11,21,21,0]);
  const wk = QuickNL.accept(P('اجتماع يوم الأحد 21:00'));
  assert.ok(wk); assert.deepEqual(ymdhm(wk.date), [2026,11,22,21,0]);
  const nw = QuickNL.accept(P('مراجعة الأسبوع القادم'));
  assert.ok(nw); assert.deepEqual(ymd(nw.date), [2026,11,28]);
});
t('quick NL: no date/time or past stays plain title', () => {
  assert.equal(QuickNL.accept(P('شراء هدية')), null);
  assert.equal(QuickNL.accept(P('اجتماع اليوم الساعة 7 صباحا')), null); // past
});

// ---------- v3.4: smart date/time in the title ----------
t('smart dt: his real example, numeric date + clock stripped from title', () => {
  const now = new Date(2026, 11, 21, 21, 59); // Mon 21 Dec 2026 21:59
  const q = x => QuickNL.accept(parse(x, now, [0]));
  const r = q('جرد مصنع بلجرشي 27/12 الساعة 10 الصبح');
  assert.ok(r); assert.equal(r.title, 'جرد مصنع بلجرشي');
  assert.deepEqual(ymdhm(r.date), [2026,12,27,10,0]);
});
t('smart dt: date forms', () => {
  const now = new Date(2026, 11, 21, 21, 59);
  const q = x => QuickNL.accept(parse(x, now, [0]));
  assert.deepEqual(ymd(q('جرد 27-12').date), [2026,12,27]);
  assert.deepEqual(ymd(q('جرد 27/12/2026').date), [2026,12,27]);
  assert.deepEqual(ymd(q('جرد 2026-12-27').date), [2026,12,27]);
  assert.deepEqual(ymd(q('جرد يوم 27').date), [2026,12,27]);
  assert.deepEqual(ymd(q('جرد 27 ديسمبر').date), [2026,12,27]);
  assert.deepEqual(ymd(q('جرد ديسمبر 27').date), [2026,12,27]);
  assert.deepEqual(ymdhm(q('جرد ٢٧/١٢ الساعة ١٠ الصبح').date), [2026,12,27,10,0]);
  assert.deepEqual(ymd(q('مراجعة النهاردة').date), [2026,12,21]);
  assert.deepEqual(ymd(q('مراجعة غداً').date), [2026,12,22]);
  assert.deepEqual(ymd(q('مراجعة بعد بكرة').date), [2026,12,23]);
  assert.deepEqual(ymd(q('اجتماع الخميس الجاي').date), [2026,12,24]);
  assert.deepEqual(ymd(q('مراجعة الأسبوع الجاي').date), [2026,12,28]);
  assert.deepEqual(ymd(q('مراجعة بعد أسبوع').date), [2026,12,28]);
  // Past numeric/month dates roll to next year.
  assert.deepEqual(ymd(q('جرد 5/12').date), [2027,12,5]);
  assert.deepEqual(ymd(q('جرد 1 يناير').date), [2027,1,1]);
});
t('smart dt: time forms', () => {
  const now = new Date(2026, 11, 21, 21, 59);
  const q = x => QuickNL.accept(parse(x, now, [0]));
  assert.deepEqual(ymdhm(q('اتصال الساعة 10 الصبح').date), [2026,12,22,10,0]); // past today -> tomorrow
  assert.deepEqual(ymdhm(q('اتصال 10 مساءً').date), [2026,12,21,22,0]);
  assert.deepEqual(ymdhm(q('اتصال 10:00 ص').date), [2026,12,22,10,0]);
  assert.deepEqual(ymdhm(q('اتصال 10:00 م').date), [2026,12,21,22,0]);
  assert.deepEqual(ymdhm(q('اتصال 22:00').date), [2026,12,21,22,0]);
  assert.deepEqual(ymdhm(q('اجتماع بكرة 9 ونص').date), [2026,12,22,9,30]);
  assert.deepEqual(ymdhm(q('اتصال 10 وربع').date), [2026,12,22,10,15]);
  assert.deepEqual(ymdhm(q('اتصال 10 إلا ربع').date), [2026,12,22,9,45]);
  assert.deepEqual(ymdhm(q('اجتماع بكرة 9').date), [2026,12,22,9,0]);
  assert.deepEqual(ymdhm(q('جرد 27/12 10').date), [2026,12,27,10,0]);
  assert.deepEqual(ymdhm(q('مراجعة الظهر').date), [2026,12,22,12,0]);
  assert.deepEqual(ymdhm(q('مراجعة العصر').date), [2026,12,22,15,30]);
  assert.deepEqual(ymdhm(q('مراجعة المغرب').date), [2026,12,22,18,0]);
  assert.equal(q('اتصال بعد ساعة').date.getTime(), now.getTime() + 3600000);
  assert.equal(q('اتصال بعد ساعتين').date.getTime(), now.getTime() + 7200000);
});
t('smart dt: weekday next occurrence and «الجاي» on the same weekday', () => {
  const thu = new Date(2026, 11, 24, 10, 0); // Thu 24 Dec 2026
  const q = x => QuickNL.accept(parse(x, thu, [0]));
  assert.deepEqual(ymdhm(q('اجتماع الخميس 11 الصبح').date), [2026,12,24,11,0]); // later today
  assert.deepEqual(ymdhm(q('اجتماع الخميس الجاي 10 الصبح').date), [2026,12,31,10,0]); // next week
});
t('smart dt: plain numbers in a title are not times', () => {
  const now = new Date(2026, 11, 21, 21, 59);
  const q = x => QuickNL.accept(parse(x, now, [0]));
  assert.equal(q('شراء 3 كيلو أرز'), null);
  const r = q('شراء 3 كتب بكرة');
  assert.equal(r.title, 'شراء 3 كتب'); assert.deepEqual(ymd(r.date), [2026,12,22]);
  const pay = q('دفع 500 ريال بكرة');
  assert.equal(pay.title, 'دفع 500 ريال');
  assert.equal(q('جرد 31/2'), null); // impossible date rejected, chip stays hidden
});

// ---------- v2.5: swipe ----------
t('swipe actions + postpone date', () => {
  assert.equal(Swipe.action(120, false), 'delete');
  assert.equal(Swipe.action(120, true), 'delete');
  assert.equal(Swipe.action(-120, false), 'postpone');
  assert.equal(Swipe.action(-120, true), 'reopen');
  assert.equal(Swipe.action(40, false), null);
  assert.deepEqual(ymdhm(Swipe.postponeDate(new Date(2026,10,20,9,30), NOW)), [2026,11,22,9,30]); // overdue -> tomorrow same time
});

// ---------- v2.5: deep links + backup reminder + recurrence next ----------
t('deep link parsing', () => {
  assert.equal(DeepLink.parse('?action=add-task'), 'add-task');
  assert.equal(DeepLink.parse('?action=add-note'), 'add-note');
  assert.equal(DeepLink.parse('?action=today'), 'today');
  assert.equal(DeepLink.parse('?action=nope'), null);
  assert.equal(DeepLink.parse(''), null);
});
t('backup reminder logic', () => {
  const day = 86400000;
  assert.equal(Backup.needsReminder('', '', NOW, true), true);
  assert.equal(Backup.needsReminder(new Date(NOW - day).toISOString(), '', NOW, true), false);
  assert.equal(Backup.needsReminder('', new Date(NOW - day).toISOString(), NOW, true), false);
  assert.equal(Backup.needsReminder('', '', NOW, false), false);
  assert.equal(Backup.isEncrypted({ encrypted: true, data: 'x', salt: 'y', iv: 'z' }), true);
  assert.equal(Backup.isEncrypted({ data: {} }), false);
});
t('recurrence: completing advances to next occurrence', () => {
  assert.deepEqual(ymdhm(Recurrence.nextOccurrence(new Date(2026,10,21,9,0), NOW, 'daily', 0)), [2026,11,22,9,0]);
  assert.deepEqual(ymdhm(Recurrence.nextOccurrence(new Date(2026,10,21,9,0), NOW, 'weekly', 0)), [2026,11,28,9,0]);
  assert.deepEqual(ymdhm(Recurrence.nextOccurrence(new Date(2026,10,21,9,0), NOW, 'monthly', 21)), [2026,12,21,9,0]);
});

// Dictation manager lifecycle with fake recognition + fake timers: the exact
// phone scenario (dictate, stop, start again) plus errors and field switch.
function fakeClock() {
  let now = 0, seq = 0; const timers = new Map();
  return {
    setTimeout(f, ms) { const id = ++seq; timers.set(id, { f, at: now + ms }); return id; },
    clearTimeout(id) { timers.delete(id); },
    tick(ms) { const until = now + ms;
      for (;;) { let next = null;
        for (const [id, t] of timers) if (t.at <= until && (!next || t.at < next.t.at)) next = { id, t };
        if (!next) break; timers.delete(next.id); now = next.t.at; next.t.f(); }
      now = until; }
  };
}
function fakeRecogFactory(instances, opts = {}) {
  return () => {
    const r = { started: false, aborted: false,
      start() { if (opts.throwStart) throw new Error('InvalidStateError'); this.started = true; if (!opts.silent) queueMicrotask(() => this.onstart && this.onstart()); },
      stop() { queueMicrotask(() => this.onend && this.onend()); },
      abort() { this.aborted = true; if (!opts.noEnd) queueMicrotask(() => this.onend && this.onend()); },
      result(text, isFinal) { this.onresult({ resultIndex: 0, results: [{ isFinal: !!isFinal, 0: { transcript: text } }] }); },
      error(e) { this.onerror({ error: e }); },
      end() { this.onend && this.onend(); } };
    instances.push(r); return r;
  };
}
const flush = () => new Promise(r => setImmediate(r));
t('dictation manager: stop then immediate start writes again', async () => {});
t('arabic due label: RTL order, Arabic month, no English', () => {
  const label = Format.arabicDateTime(new Date(2026, 11, 21, 21, 0)); // Mon 21 Dec 2026 21:00
  assert.ok(label.includes('الاثنين'), label);
  assert.ok(label.includes('21'), label);
  assert.ok(label.includes('ديسمبر'), label);
  assert.ok(label.includes('9:00'), label);
  assert.ok(!/[A-Za-z]/.test(label), label);
  assert.ok(label.indexOf('الاثنين') < label.indexOf('ديسمبر'), label);
  assert.ok(label.indexOf('ديسمبر') < label.indexOf('9:00'), label);
});

(async () => {
  // Encrypted backup round-trip with Node WebCrypto; wrong password fails.
  try {
    const subtle = require('crypto').webcrypto.subtle;
    const plain = JSON.stringify({ app: 'EGO FOCUS', data: { tasks: [{ title: 'مهمة سرية' }] } });
    const enc = await Backup.encrypt(plain, 'correct horse', subtle);
    assert.equal(Backup.isEncrypted(enc), true);
    assert.ok(!JSON.stringify(enc).includes('مهمة سرية'));
    assert.equal(await Backup.decrypt(enc, 'correct horse', subtle), plain);
    let threw = false;
    try { await Backup.decrypt(enc, 'wrong password', subtle); } catch (e) { threw = true; }
    assert.ok(threw);
    pass++;
  } catch (e) { fail++; console.log('FAIL backup crypto round-trip -', e.message); }
  const clock = fakeClock(), instances = [], texts = [];
  const m = Dictation.Manager.create({ createRecognition: fakeRecogFactory(instances),
    setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout,
    onText: (target, said) => texts.push([target, said]) });
  assert.equal(m.tap('noteTitle'), 'start'); await flush();
  instances[0].result('العنوان الأول', false);
  assert.deepEqual(texts.at(-1), ['noteTitle', 'العنوان الأول']);
  assert.equal(m.tap('noteTitle'), 'stop');           // user stops
  assert.equal(m.tap('noteTitle'), 'start');          // immediate restart: force-recover inside the tap
  await flush(); clock.tick(2000); await flush();
  assert.equal(m.state().phase, 'listening');
  instances.at(-1).result('تكملة العنوان', false);    // second session writes
  assert.deepEqual(texts.at(-1), ['noteTitle', 'تكملة العنوان']);
  // Segment auto-restart (iOS ends segments): committed text accumulates.
  instances.at(-1).result('جملة كاملة', true); instances.at(-1).end();
  clock.tick(1000); await flush();
  instances.at(-1).result('وجملة ثانية', false);
  assert.deepEqual(texts.at(-1), ['noteTitle', 'جملة كاملة وجملة ثانية']);
  // Field switch mid-session.
  assert.equal(m.tap('noteBody'), 'switch'); await flush(); clock.tick(2000); await flush();
  assert.equal(m.state().target, 'noteBody');
  instances.at(-1).result('نص الجسم', false);
  assert.deepEqual(texts.at(-1), ['noteBody', 'نص الجسم']);
  m.stopAll(); await flush(); clock.tick(2000);
  assert.equal(m.state().phase, 'idle');
  // Works again after full stop (third session).
  assert.equal(m.tap('noteBody'), 'start'); await flush();
  instances.at(-1).result('مرة ثالثة', false);
  assert.deepEqual(texts.at(-1), ['noteBody', 'مرة ثالثة']);
  m.stopAll(); await flush(); clock.tick(2000);

  // onend never fires after abort: settle timeout still exits, restart works.
  const clock2 = fakeClock(), inst2 = [], texts2 = [];
  const m2 = Dictation.Manager.create({ createRecognition: fakeRecogFactory(inst2, { noEnd: true }),
    setTimeout: clock2.setTimeout, clearTimeout: clock2.clearTimeout,
    onText: (t, s) => texts2.push([t, s]) });
  m2.tap('noteTitle'); await flush(); inst2[0].result('أول مرة', false);
  m2.tap('noteTitle'); assert.equal(m2.state().phase, 'stopping');
  assert.equal(m2.tap('noteTitle'), 'start');         // tap during stuck stopping recovers at once
  await flush(); clock2.tick(5000); await flush();
  assert.equal(m2.state().phase, 'listening');
  inst2.at(-1).result('ثاني مرة', false);
  assert.deepEqual(texts2.at(-1), ['noteTitle', 'ثاني مرة']);
  m2.stopAll(); clock2.tick(5000); assert.equal(m2.state().phase, 'idle');

  // Permission error resets cleanly; next tap starts fresh.
  const clock3 = fakeClock(), inst3 = [], states3 = [];
  const m3 = Dictation.Manager.create({ createRecognition: fakeRecogFactory(inst3),
    setTimeout: clock3.setTimeout, clearTimeout: clock3.clearTimeout,
    onState: s => states3.push(s) });
  m3.tap('quickInput'); await flush(); inst3[0].error('not-allowed'); await flush(); clock3.tick(5000);
  assert.equal(m3.state().phase, 'idle');
  assert.ok(states3.some(s => s.error === 'not-allowed'));
  assert.equal(m3.tap('quickInput'), 'start'); await flush();
  assert.equal(m3.state().phase, 'listening');
  m3.stopAll(); await flush(); clock3.tick(5000);

  // start() throwing forever: bounded retries, then idle with error (no loop).
  const clock4 = fakeClock(), inst4 = [], states4 = [];
  const m4 = Dictation.Manager.create({ createRecognition: fakeRecogFactory(inst4, { throwStart: true }),
    setTimeout: clock4.setTimeout, clearTimeout: clock4.clearTimeout,
    onState: s => states4.push(s) });
  m4.tap('noteBody'); clock4.tick(60000);
  assert.equal(m4.state().phase, 'idle');
  assert.ok(inst4.length <= 4, 'bounded retries, got ' + inst4.length);
  assert.ok(states4.some(s => s.error === 'start-failed'));


  // Exact device evidence (1.6): stuck in `stopping`, onend never fires,
  // user navigates away (stopAll) then taps again — must write.
  const clock5 = fakeClock(), inst5 = [], texts5 = [], states5 = [];
  const m5 = Dictation.Manager.create({ createRecognition: fakeRecogFactory(inst5, { noEnd: true }),
    setTimeout: clock5.setTimeout, clearTimeout: clock5.clearTimeout, now: () => 0,
    onText: (t, s) => texts5.push([t, s]), onState: s => states5.push(s) });
  m5.tap('noteTitle'); await flush(); inst5[0].result('العنوان', false);
  m5.tap('noteTitle'); assert.equal(m5.state().phase, 'stopping');
  m5.stopAll(); assert.equal(m5.state().phase, 'idle');       // navigation reset, no waiting
  assert.ok(states5.some(s => s.event === 'idle'));           // diagnostic records idle
  inst5[0].end(); inst5[0].error('aborted');                  // late events from dead session
  assert.equal(m5.tap('noteTitle'), 'start'); await flush();
  inst5.at(-1).result('تكملة', false);
  assert.deepEqual(texts5.at(-1), ['noteTitle', 'تكملة']);
  // Stop with no restart tap: settle timeout exits stopping within 1.2s.
  m5.tap('noteTitle'); assert.equal(m5.state().phase, 'stopping');
  clock5.tick(1199); assert.equal(m5.state().phase, 'stopping');
  clock5.tick(1); assert.equal(m5.state().phase, 'idle');
  // Late onend after timeout must not kill the next session.
  assert.equal(m5.tap('noteBody'), 'start'); await flush();
  inst5.at(-2).end();
  inst5.at(-1).result('جسم الملاحظة', false);
  assert.deepEqual(texts5.at(-1), ['noteBody', 'جسم الملاحظة']);
  m5.stopAll(); clock5.tick(5000); assert.equal(m5.state().phase, 'idle');

  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL dictation manager lifecycle -', e.message); process.exit(1); });

t('themesList', () => { assert.equal(Themes.list.length, 6);
  assert.deepEqual(Themes.list.map(x => x.id), ['pure', 'calm', 'blue', 'sand', 'violet', 'black']);
  assert.equal(Themes.list[0].primary, '#111111'); assert.equal(Themes.list[1].primary, '#0B6B57'); assert.equal(Themes.list[5].primary, '#C9A227'); });
t('themesSanitize', () => { assert.equal(Themes.sanitize('blue'), 'blue');
  assert.equal(Themes.sanitize('nope'), 'pure'); assert.equal(Themes.sanitize(undefined), 'pure');
  assert.equal(Themes.sanitize(null), 'pure'); assert.equal(Themes.sanitize('calm'), 'calm'); });
t('themesMeta', () => { assert.equal(Themes.meta('blue', false), '#EEF2F8');
  assert.equal(Themes.meta('blue', true), '#0D1522');
  assert.equal(Themes.meta('black', true), '#101010');
  assert.equal(Themes.meta('junk', false), '#FFFFFF'); });

// ---------- Sync (4.0) ----------
t('syncRecords', () => {
  const db = { tasks: [{ id: 'a1', title: 'x' }, { id: 'bad id!', title: 'y' }], notes: [{ id: 'n1' }], noteFolders: [{ id: 'work' }],
    events: [], settings: { appearance: 'dark', deviceId: 'dev', pushEnabled: true, lastBackupAt: 'x', top3: { date: 'd', ids: [] } } };
  const r = Sync.records(db);
  assert.deepEqual([...r.keys()].sort(), ['f:work', 'n:n1', 's:appearance', 's:top3', 't:a1']);
});
t('syncApply', () => {
  const db = { tasks: [{ id: 'a', v: 1 }], settings: { appearance: 'light' } };
  assert.equal(Sync.apply(db, 't:a', { id: 'a', v: 2 }), true); assert.equal(db.tasks[0].v, 2);
  assert.equal(Sync.apply(db, 't:b', { id: 'b', v: 1 }), true); assert.equal(db.tasks.length, 2);
  assert.equal(Sync.apply(db, 't:a', null), true); assert.deepEqual(db.tasks.map(x => x.id), ['b']);
  assert.equal(Sync.apply(db, 't:zzz', null), false);
  assert.equal(Sync.apply(db, 'n:n1', { id: 'n1' }), true); assert.equal(db.notes.length, 1);
  assert.equal(Sync.apply(db, 's:appearance', 'dark'), true); assert.equal(db.settings.appearance, 'dark');
  assert.equal(Sync.apply(db, 's:deviceId', 'evil'), false); assert.equal(db.settings.deviceId, undefined);
  assert.equal(Sync.apply(db, 't:c', { id: 'other' }), false);
  assert.equal(Sync.apply(db, 'x:1', { id: '1' }), false);
});
t('syncHashAndWins', () => {
  assert.equal(Sync.hash('abc'), Sync.hash('abc')); assert.notEqual(Sync.hash('abc'), Sync.hash('abd'));
  assert.equal(Sync.remoteWins(null, 5), true); assert.equal(Sync.remoteWins(10, 5), false);
  assert.equal(Sync.remoteWins(5, 5), false); assert.equal(Sync.remoteWins(5, 6), true);
  assert.equal(Sync.localTime('s:appearance', 'x'), 0);
  assert.equal(Sync.localTime('t:a', { updatedAt: '2026-12-01T00:00:00Z' }), Date.parse('2026-12-01T00:00:00Z'));
  assert.equal(Sync.localTime('e:a', {}), 0);
});
t('syncCode', () => {
  const code = Sync.makeCode(new Uint8Array(20).map((_, i) => i * 13));
  assert.match(code, /^EGO-([0-9A-Z]{4}-){7}[0-9A-Z]{4}$/);
  const n = Sync.normCode(code); assert.equal(n.length, 32);
  assert.equal(Sync.normCode(code.toLowerCase().replace(/-/g, ' ')), n);
  assert.equal(Sync.normCode('https://x/web/#sync=' + code), n);
  assert.equal(Sync.normCode('EGO-1234'), null); assert.equal(Sync.normCode(''), null);
  assert.notEqual(Sync.makeCode(new Uint8Array(20).fill(1)), code);
});

// ---------- Flexible recurrence (5.0) ----------
{
  const { Recurrence: R } = require('../core.js');
  const at = (y, m, d, h = 9, mi = 0) => new Date(y, m - 1, d, h, mi);
  const ymd = x => [x.getFullYear(), x.getMonth() + 1, x.getDate(), x.getHours()];
  t('flexEveryN', () => {
    assert.deepEqual(ymd(R.next(at(2026, 12, 22), 'daily', 0, { every: 3 })), [2026, 12, 25, 9]);
    assert.deepEqual(ymd(R.next(at(2026, 12, 22), 'weekly', 0, { every: 2 })), [2027, 1, 5, 9]);
    assert.deepEqual(ymd(R.next(at(2026, 12, 31), 'monthly', 31, { every: 2 })), [2027, 2, 28, 9]);
    assert.equal(R.occursOn(at(2026, 12, 28), at(2026, 12, 22), 'daily', 0, { every: 3 }), true);
    assert.equal(R.occursOn(at(2026, 12, 27), at(2026, 12, 22), 'daily', 0, { every: 3 }), false);
    assert.equal(R.occursOn(at(2027, 1, 5), at(2026, 12, 22), 'weekly', 0, { every: 2 }), true);
    assert.equal(R.occursOn(at(2026, 12, 29), at(2026, 12, 22), 'weekly', 0, { every: 2 }), false);
  });
  t('flexWeekdays', () => { // Tue 22 Dec 2026; Sunday + Wednesday
    const x = { days: [3, 0] };
    assert.deepEqual(ymd(R.next(at(2026, 12, 23), 'weekly', 0, x)), [2026, 12, 27, 9]); // Wed -> Sun
    assert.deepEqual(ymd(R.next(at(2026, 12, 27), 'weekly', 0, x)), [2026, 12, 30, 9]); // Sun -> Wed
    assert.equal(R.occursOn(at(2026, 12, 30), at(2026, 12, 23), 'weekly', 0, x), true);
    assert.equal(R.occursOn(at(2026, 12, 29), at(2026, 12, 23), 'weekly', 0, x), false);
    // every 2 weeks on Sun + Wed: Wed 23 -> Sun 3 Jan (skips a week)
    assert.deepEqual(ymd(R.next(at(2026, 12, 23), 'weekly', 0, { days: [0, 3], every: 2 })), [2027, 1, 3, 9]);
    assert.deepEqual(ymd(R.align(at(2026, 12, 22), 'weekly', x)), [2026, 12, 23, 9]);
  });
  t('flexLastDay', () => {
    const x = { last: true };
    assert.deepEqual(ymd(R.next(at(2026, 12, 31), 'monthly', 31, x)), [2027, 1, 31, 9]);
    assert.deepEqual(ymd(R.next(at(2027, 1, 31), 'monthly', 31, x)), [2027, 2, 28, 9]);
    assert.deepEqual(ymd(R.next(at(2027, 2, 28), 'monthly', 28, x)), [2027, 3, 31, 9]);
    assert.equal(R.occursOn(at(2027, 4, 30), at(2026, 12, 31), 'monthly', 31, x), true);
    assert.equal(R.occursOn(at(2027, 4, 29), at(2026, 12, 31), 'monthly', 31, x), false);
    assert.deepEqual(ymd(R.align(at(2027, 2, 10), 'monthly', x)), [2027, 2, 28, 9]);
  });
  t('flexLabels', () => {
    assert.equal(R.label('daily', {}), 'يومياً'); assert.equal(R.label('daily', { every: 2 }), 'كل يومين');
    assert.equal(R.label('daily', { every: 3 }), 'كل 3 أيام');
    assert.equal(R.label('weekly', { days: [0, 3] }), 'كل أحد وأربعاء');
    assert.equal(R.label('weekly', { every: 2 }), 'كل أسبوعين');
    assert.equal(R.label('weekly', { every: 2, days: [0, 3] }), 'كل أسبوعين: أحد وأربعاء');
    assert.equal(R.label('monthly', { last: true }), 'آخر يوم في كل شهر');
    assert.equal(R.label('monthly', { every: 3 }), 'كل 3 شهور');
    assert.equal(R.label('none', {}), 'بدون تكرار');
  });
  t('flexParser', () => {
    const now = at(2026, 12, 22, 8); // Tuesday 8:00
    let r = parse('اجتماع المتابعة كل أحد وأربعاء الساعة 10 الصبح', now);
    assert.equal(r.title, 'اجتماع المتابعة'); assert.equal(r.recurrence, 'weekly'); assert.deepEqual(r.recDays, [0, 3]);
    assert.deepEqual(ymd(r.date), [2026, 12, 23, 10]); // next Wednesday
    r = parse('تقرير المبيعات كل أسبوعين يوم الخميس 9 الصبح', now);
    assert.equal(r.title, 'تقرير المبيعات'); assert.equal(r.recurrence, 'weekly'); assert.equal(r.recEvery, 2); assert.equal(r.date.getDay(), 4);
    r = parse('سقي الزرع كل 3 أيام 7 الصبح', now);
    assert.equal(r.title, 'سقي الزرع'); assert.equal(r.recurrence, 'daily'); assert.equal(r.recEvery, 3);
    r = parse('صرف الرواتب آخر يوم في كل شهر 10 الصبح', now);
    assert.equal(r.title, 'صرف الرواتب'); assert.equal(r.recurrence, 'monthly'); assert.equal(r.recLast, true); assert.deepEqual(ymd(r.date), [2026, 12, 31, 10]);
    r = parse('جرد المخزن كل شهرين', now);
    assert.equal(r.title, 'جرد المخزن'); assert.equal(r.recurrence, 'monthly'); assert.equal(r.recEvery, 2);
    r = parse('اجتماع كل يوم 9 الصبح', now); assert.equal(r.recurrence, 'daily'); assert.equal(r.recEvery, 1);
    r = parse('رياضة كل خميس 6 مساء', now); assert.equal(r.recurrence, 'weekly'); assert.equal(r.recDays, null);
  });
}

// ---------- Weekly review + calendar feed (5.0) ----------
{
  const { Review, Calendar } = require('../core.js');
  const at = (y, m, d, h = 9) => new Date(y, m - 1, d, h, 0);
  t('reviewPick', () => {
    const now = at(2026, 12, 25, 17); // Friday
    const tasks = [{ id: 'a', due: at(2026, 12, 28).toISOString(), postponeCount: 3 }, { id: 'b', due: at(2026, 12, 20).toISOString() },
      { id: 'c', due: at(2026, 12, 30).toISOString() }, { id: 'd', due: at(2026, 12, 19).toISOString(), postponeCount: 2, completed: true }];
    const r = Review.pick(tasks, [{ completedAt: at(2026, 12, 22).toISOString() }, { completedAt: at(2026, 12, 10).toISOString() }], now);
    assert.deepEqual(r.postponed.map(t => t.id), ['a']); assert.deepEqual(r.overdue.map(t => t.id), ['b']); assert.equal(r.done, 1);
    assert.equal(Review.due(now, { reviewDay: 5, lastReview: '' }), true);
    assert.equal(Review.due(now, { reviewDay: 5, lastReview: Review.weekKey(now) }), false);
    assert.equal(Review.due(at(2026, 12, 24), { reviewDay: 5 }), false);
    assert.equal(Review.due(now, { weeklyReview: false }), false);
    const ds = Review.splitDates(at(2026, 12, 20), 3, now);
    assert.equal(ds.length, 3); assert.ok(ds[0] > now); assert.equal(ds[1] - ds[0], 86400000);
  });
  t('calendarFeed', () => {
    const ics = Calendar.build([{ id: 'x1', title: 'اجتماع، مهم; جداً', due: at(2026, 12, 23, 10).toISOString(), recurrence: 'weekly', recDays: [0, 3] },
      { id: 'x2', title: 'رواتب', due: at(2026, 12, 31, 10).toISOString(), recurrence: 'monthly', recLast: true },
      { id: 'x3', title: 'منتهية زمان', due: at(2026, 11, 1).toISOString(), completed: true, completedAt: at(2026, 11, 1).toISOString() }], at(2026, 12, 22));
    assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.endsWith('END:VCALENDAR\r\n'));
    assert.ok(ics.includes('RRULE:FREQ=WEEKLY;BYDAY=SU,WE')); assert.ok(ics.includes('RRULE:FREQ=MONTHLY;BYMONTHDAY=-1'));
    assert.ok(ics.includes('DTSTART;TZID=Asia/Riyadh:20261223T100000')); assert.ok(!ics.includes('منتهية'));
    assert.ok(ics.split('\r\n').every(l => new TextEncoder().encode(l).length <= 75));
  });
}

// ---------- Postpone choices + voice commands (5.5) ----------
{
  const { Postpone, Commands } = require('../core.js');
  const at = (y, m, d, h = 9, mi = 0) => new Date(y, m - 1, d, h, mi);
  t('postponeOptions', () => {
    const o = Postpone.options(at(2026, 12, 23, 10), at(2026, 12, 23, 9, 7));
    assert.deepEqual(o.map(x => x.id), ['hour', 'tonight', 'tomorrow', 'nextweek']);
    assert.equal(o[0].date.getTime(), at(2026, 12, 23, 11).getTime()); // an hour after the later of due/now, rounded to 5 min
    assert.equal(o[1].date.getTime(), at(2026, 12, 23, 20).getTime());
    assert.equal(o[2].date.getTime(), at(2026, 12, 24, 10).getTime());
    assert.equal(o[3].date.getTime(), at(2026, 12, 27, 10).getTime()); // next Sunday, same time
    const late = Postpone.options(at(2026, 12, 20, 9), at(2026, 12, 23, 21));
    assert.ok(!late.some(x => x.id === 'tonight')); // past 7:30 pm: no «tonight»
    assert.ok(late.find(x => x.id === 'tomorrow').date > at(2026, 12, 23, 21)); // overdue lands tomorrow
    assert.equal(Postpone.onDay(at(2026, 12, 23, 16, 30), at(2026, 12, 29, 0)).getTime(), at(2026, 12, 29, 16, 30).getTime());
  });
  t('voiceCommands', () => {
    const now = at(2026, 12, 23, 9);
    const tasks = [{ id: 'a', title: 'اجتماع العملاء', due: at(2026, 12, 23, 10).toISOString(), recurrence: 'none' },
      { id: 'b', title: 'جرد المخزن', due: at(2026, 12, 23, 14).toISOString(), recurrence: 'none' },
      { id: 'c', title: 'دفع فاتورة الكهرباء', due: at(2026, 12, 24, 9).toISOString(), recurrence: 'none' },
      { id: 'd', title: 'اجتماع الإدارة', due: at(2026, 12, 25, 9).toISOString(), recurrence: 'none' },
      { id: 'e', title: 'تقرير قديم', due: at(2026, 12, 20, 9).toISOString(), completed: true, recurrence: 'none' }];
    const C = s => Commands.parse(s, tasks, now);
    let r = C('أجّل اجتماع العملاء لبكرة');
    assert.equal(r.kind, 'move'); assert.deepEqual(r.candidates.map(x => x.id), ['a']);
    assert.equal(Commands.moveDate(tasks[0], r.when, now).getTime(), at(2026, 12, 24, 10).getTime()); // keeps 10:00
    r = C('أجل اجتماع العملاء الساعة 4 العصر');
    assert.equal(Commands.moveDate(tasks[0], r.when, now).getTime(), at(2026, 12, 23, 16).getTime());
    r = C('أجل جرد المخزن'); assert.equal(r.when, null);
    assert.equal(Commands.moveDate(tasks[1], r.when, now).getTime(), at(2026, 12, 24, 14).getTime()); // no date → tomorrow
    r = C('انقل الجرد لبكرة الساعة 5'); assert.equal(r.candidates[0].id, 'b');
    assert.equal(Commands.moveDate(tasks[1], r.when, now).getTime(), at(2026, 12, 24, 17).getTime());
    r = C('خلّصت الجرد'); assert.equal(r.kind, 'done'); assert.equal(r.candidates[0].id, 'b');
    r = C('امسح مهمة الكهرباء'); assert.equal(r.kind, 'delete'); assert.equal(r.candidates[0].id, 'c');
    r = C('أجل الاجتماع لبكرة'); assert.deepEqual(r.candidates.map(x => x.id), ['a', 'd']); // ambiguous → choices
    assert.equal(C('خلصت التقرير القديم').candidates.length, 0); // already done
    assert.equal(C('اجتماع العملاء بكرة 10'), null); // not a command → new task
    assert.equal(C('آخر موعد تسليم التقرير'), null);
    assert.equal(C('أجل'), null);
  });
}

// ---------- 5.6: search words, templates by voice, notification buttons, plan your day ----------
{
  const { QSearch, TemplateVoice, NotifyActions, DayPlan } = require('../core.js');
  const at = (m, d, h = 9) => new Date(2026, m - 1, d, h);
  const now = at(12, 23, 12);
  const tasks = [{ id: 'a', title: 'جرد مصنع بلجرشي', due: at(12, 24, 10).toISOString(), category: 'work' },
    { id: 'b', title: 'دفع الإيجار', due: at(12, 20).toISOString(), category: 'finance' },
    { id: 'c', title: 'تقرير', due: at(12, 22).toISOString(), completed: true, completedAt: at(12, 22, 15).toISOString(), category: 'work' },
    { id: 'd', title: 'زيارة بلجرشي', due: at(12, 30).toISOString(), category: 'work' },
    { id: 'e', title: 'متابعة العميل', due: at(12, 21).toISOString(), category: 'work' }];
  const q = s => QSearch.filter(tasks, QSearch.parse(s, now), now).map(t => t.id).join();
  t('naturalSearch', () => {
    assert.equal(q('مهام بلجرشي الأسبوع ده'), 'a');
    assert.equal(q('المتأخر في العمل'), 'e');
    assert.equal(q('اللي خلصته امبارح'), 'c');
    assert.equal(q('المتأخر'), 'b,e');
    assert.equal(QSearch.parse('بلجرشي', now).active, false); // plain words: old search
  });
  t('templateVoice', () => {
    const tpls = [{ id: '1', name: 'جرد شهري', title: 'جرد شهري' }, { id: '2', name: 'زيارة عميل', title: 'زيارة عميل' }];
    assert.deepEqual(((r) => [r.tpl.id, r.rest])(TemplateVoice.match('جرد بلجرشي من القالب', tpls)), ['1', 'جرد بلجرشي']);
    assert.equal(TemplateVoice.match('من قالب زيارة عميل بكرة 10', tpls).tpl.id, '2');
    assert.equal(TemplateVoice.match('جرد بلجرشي', tpls), null);
    assert.equal(TemplateVoice.match('عملت قالب كيكة', tpls), null);
  });
  t('notifyButtons', () => {
    assert.equal(NotifyActions.taskId('ab12-cd|30|123'), 'ab12-cd');
    assert.equal(NotifyActions.taskId('summary|morning|1'), null);
    assert.equal(NotifyActions.taskId('review|1'), null);
    assert.equal(NotifyActions.dateFor('hour', null, at(12, 23, 12)).getTime(), at(12, 23, 13).getTime());
    assert.equal(NotifyActions.dateFor('tomorrow', at(12, 23, 10), at(12, 23, 12)).getTime(), at(12, 24, 10).getTime());
  });
  t('dayPlan', () => {
    assert.deepEqual(DayPlan.leftovers(tasks, now).map(t => t.id), ['b', 'e']);
    assert.equal(DayPlan.due({ lastPlan: '' }, tasks, now), true);
    assert.equal(DayPlan.due({ morningPlan: false }, tasks, now), false);
    assert.equal(DayPlan.due({ lastPlan: '2026-12-23' }, tasks, now), false);
    assert.equal(DayPlan.due({}, tasks, at(12, 23, 2)), false); // not before 4 am
    assert.equal(DayPlan.today(at(12, 20, 16), now).getTime(), at(12, 23, 16).getTime());
    assert.equal(DayPlan.today(at(12, 20, 9), now).getTime(), at(12, 23, 13).getTime()); // time passed → next hour
  });
}
