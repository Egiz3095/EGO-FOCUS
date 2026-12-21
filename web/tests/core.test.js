// Run: node web/tests/core.test.js  — same cases as the iOS ParserTests/RecurrenceTests.
const assert = require('assert');
const { parse, Recurrence, Focus, Tasks, Dictation } = require('../core.js');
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
t('dictation session text keeps interim-only results (iOS note body)', () => {
  assert.equal(Dictation.sessionText('', 'اكتب الملاحظة'), 'اكتب الملاحظة');
  assert.equal(Dictation.sessionText('الجزء الأول', 'والثاني'), 'الجزء الأول والثاني');
  assert.equal(Dictation.sessionText('  ', ''), '');
  // Restart gate: stop -> start must queue until the old session ends,
  // otherwise iOS gives a dead second session.
  const g = Dictation.Gate.create();
  assert.equal(Dictation.Gate.tap(g, 'noteTitle'), 'start');
  assert.equal(Dictation.Gate.tap(g, 'noteTitle'), 'stop'); // user stops
  assert.equal(Dictation.Gate.tap(g, 'noteTitle'), 'queued'); // restart tap while ending
  assert.equal(Dictation.Gate.ended(g), 'noteTitle'); // released only after onend
  assert.equal(g.phase, 'listening');
  assert.equal(Dictation.Gate.tap(g, 'noteBody'), 'stop'); // switch field
  assert.equal(Dictation.Gate.ended(g), 'noteBody');
  assert.equal(Dictation.Gate.halt(g), 'stop');
  assert.equal(Dictation.Gate.ended(g), null);
  assert.equal(g.phase, 'idle');
  assert.equal(Dictation.Gate.tap(g, 'quickInput'), 'start'); // works again after error/halt
});


console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
