// Run: node --test en/town-hall/tests/logic.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const H = require('../logic.js');

const NOW = Date.parse('2026-12-15T12:00:00Z');
const HOUR = 3600e3, DAY = 24 * HOUR;
const person = n => ({ name: 'Person ' + n, email: `p${n}@example.com` });
let key = 0;

// A small hall with one event, so every number is easy to follow.
function hall(over = {}) {
  const db = { ...H.seed(NOW), events: [], bookings: [], waiting: [], ledger: [] };
  const r = H.saveEvent(db, {
    title: 'Test night', strap: 'A test', about: 'Something to read.', kind: 'music', date: '2026-12-19', start: '19:00', end: '21:00',
    room: 'assembly', capacity: 4, max: 4, free: false, full: 1000, conc: 800, under16: 500, companion: true,
    access: [], vat: 'standard', code: '4100', art: 'bells', inks: 'gold', status: 'published', ...over,
  }, NOW);
  assert.deepEqual(r.errors, {});
  return { db, ev: r.event };
}
const book = (db, ev, qty, n = 1, extra = {}, now = NOW) =>
  H.book(db, { eventId: ev.id, qty, ...person(n), key: 'k' + key++, ...extra }, now);
const code = (fn, c) => assert.throws(fn, e => e instanceof H.RuleError && e.code === c, `expected ${c}`);
const cash = db => db.ledger.reduce((a, l) => a + l.pence, 0);

test('B1 adds up full, concession and under-16 prices', () => {
  const { db, ev } = hall();
  const b = book(db, ev, { full: 1, conc: 1, under16: 1 });
  assert.equal(b.total, 2300);
  assert.equal(H.left(db, ev), 1);
  assert.equal(cash(db), 2300);
});

test('B1 free events take no money and leave no accounts line', () => {
  const { db, ev } = hall({ free: true });
  const b = book(db, ev, { free: 2 });
  assert.equal(b.total, 0);
  assert.equal(db.ledger.length, 0);
});

test('B2 a companion ticket needs another ticket with it', () => {
  const { db, ev } = hall();
  code(() => book(db, ev, { companion: 1 }), 'companion');
  code(() => book(db, ev, { full: 1, companion: 2 }), 'companion');
  assert.equal(book(db, ev, { full: 1, companion: 1 }).total, 1000);
  assert.equal(H.left(db, ev), 2, 'a companion takes a place');
});

test('B3 refuses odd numbers and parties over the limit', () => {
  const { db, ev } = hall({ capacity: 50 });
  for (const q of [{}, { full: 0 }, { full: -1 }, { full: 1.5 }, { full: 'x' }, { full: NaN }, { nonsense: 1 }])
    code(() => book(db, ev, q), 'qty');
  code(() => book(db, ev, { full: 5 }), 'max');
});

test('B3 name and email are required, and a bad price is refused', () => {
  const { db, ev } = hall();
  code(() => book(db, ev, { full: 1 }, 1, { name: '  ' }), 'name');
  for (const email of ['', 'nope', 'a@b', 'a b@example.com', 'a@@example.com'])
    code(() => book(db, ev, { full: 1 }, 1, { email }), 'email');
  code(() => book(db, ev, { full: 1 }, 1, { expected: 900 }), 'price');
});

test('B4 the last place goes once', () => {
  const { db, ev } = hall();
  book(db, ev, { full: 3 });
  book(db, ev, { full: 1 }, 2);
  code(() => book(db, ev, { full: 1 }, 3), 'full');
  assert.equal(H.sold(db, ev), 4);
});

test('B11 the same press twice makes one booking', () => {
  const { db, ev } = hall();
  const a = book(db, ev, { full: 1 }, 1, { key: 'same' });
  const b = book(db, ev, { full: 1 }, 1, { key: 'same' });
  assert.equal(a.ref, b.ref);
  assert.equal(db.bookings.length, 1);
  assert.equal(cash(db), 1000);
});

test('A7 drafts, cancelled and started events cannot be booked', () => {
  let { db, ev } = hall({ status: 'draft' });
  code(() => book(db, ev, { full: 1 }), 'missing');
  ({ db, ev } = hall());
  code(() => book(db, ev, { full: 1 }, 1, {}, Date.parse('2026-12-19T19:00:00Z')), 'started');
  H.cancelEvent(db, ev.id, NOW);
  code(() => book(db, ev, { full: 1 }), 'cancelled');
});

test('B8 changing a booking pays or refunds the difference', () => {
  const { db, ev } = hall();
  const b = book(db, ev, { full: 2 });
  assert.equal(H.changeCost(db, b.ref, { full: 1, conc: 1 }), -200);
  H.change(db, { ref: b.ref, qty: { full: 1, conc: 1 } }, NOW);
  assert.equal(H.findBooking(db, b.ref).total, 1800);
  H.change(db, { ref: b.ref, qty: { full: 4 } }, NOW);
  assert.equal(cash(db), 4000);
  assert.equal(H.left(db, ev), 0);
  code(() => H.change(db, { ref: b.ref, qty: { full: 5 } }, NOW), 'max');
});

test('B8 a change cannot take more places than there are', () => {
  const { db, ev } = hall();
  const b = book(db, ev, { full: 1 });
  book(db, ev, { full: 2 }, 2);
  code(() => H.change(db, { ref: b.ref, qty: { full: 3 } }, NOW), 'full');
  assert.equal(H.findBooking(db, b.ref).total, 1000, 'nothing changed');
});

test('B8 cancelling refunds everything, once', () => {
  const { db, ev } = hall();
  const b = book(db, ev, { full: 2 });
  H.cancelBooking(db, b.ref, NOW);
  assert.equal(cash(db), 0);
  assert.equal(H.left(db, ev), 4);
  code(() => H.cancelBooking(db, b.ref, NOW), 'cancelled');
  code(() => H.change(db, { ref: b.ref, qty: { full: 1 } }, NOW), 'cancelled');
});

test('B8 a booking is found only with the matching email', () => {
  const { db, ev } = hall();
  const b = book(db, ev, { full: 1 });
  assert.equal(H.lookup(db, ` ${b.ref.toLowerCase()} `, 'P1@Example.com').ref, b.ref);
  assert.equal(H.lookup(db, b.ref, 'other@example.com'), null);
});

test('B9 the waiting list is only for parties that do not fit', () => {
  const { db, ev } = hall();
  book(db, ev, { full: 3 });
  code(() => H.join(db, { eventId: ev.id, qty: 1, ...person(2) }, NOW), 'space');
  const w = H.join(db, { eventId: ev.id, qty: 2, ...person(2) }, NOW);
  assert.equal(w.status, 'waiting');
  code(() => H.join(db, { eventId: ev.id, qty: 2, ...person(2) }, NOW), 'already');
});

test('B10 freed places go to the first party that fits, and are kept for them', () => {
  const { db, ev } = hall();
  const b1 = book(db, ev, { full: 1 }, 1), b2 = book(db, ev, { full: 3 }, 2);
  const big = H.join(db, { eventId: ev.id, qty: 3, ...person(3) }, NOW);
  const small = H.join(db, { eventId: ev.id, qty: 1, ...person(4) }, NOW + 1);
  H.cancelBooking(db, b1.ref, NOW);
  assert.equal(small.status, 'offered');
  assert.equal(big.status, 'waiting');
  assert.equal(H.left(db, ev), 0, 'the kept place is not on sale');
  code(() => book(db, ev, { full: 1 }, 5), 'full');
  const took = book(db, ev, { full: 1 }, 4, { offer: small.ref });
  assert.equal(small.status, 'booked');
  assert.equal(took.total, 1000);
  H.cancelBooking(db, b2.ref, NOW);
  assert.equal(big.status, 'offered');
  code(() => book(db, ev, { full: 4 }, 3, { offer: big.ref }), 'full');
});

test('B10 an offer runs out after 24 hours and passes on', () => {
  const { db, ev } = hall({ capacity: 1 });
  const b = book(db, ev, { full: 1 });
  const a = H.join(db, { eventId: ev.id, qty: 1, ...person(2) }, NOW);
  const c = H.join(db, { eventId: ev.id, qty: 1, ...person(3) }, NOW + 1);
  H.cancelBooking(db, b.ref, NOW);
  assert.equal(H.sweep(db, NOW + 23 * HOUR), false);
  assert.equal(H.sweep(db, NOW + 25 * HOUR), true);
  assert.equal(a.status, 'expired');
  assert.equal(c.status, 'offered');
  code(() => book(db, ev, { full: 1 }, 2, { offer: a.ref }, NOW + 25 * HOUR), 'offer');
  H.leave(db, c.ref, NOW + 26 * HOUR);
  assert.equal(H.left(db, ev), 1);
});

test('C2 the form says what is missing or wrong', () => {
  const { db, ev } = hall();
  const bad = H.saveEvent(db, { ...H.blank(), title: '', status: 'published' }, NOW);
  assert.ok(bad.errors.title && bad.errors.date && bad.errors.about && bad.errors.capacity);
  const e = o => Object.keys(H.saveEvent(db, { ...H.toForm(ev), ...o }, NOW).errors);
  assert.deepEqual(e({ end: '18:00' }), ['end']);
  assert.deepEqual(e({ date: '2026-02-31' }), ['date']);
  assert.deepEqual(e({ date: '2026-12-01' }), ['date']);
  assert.deepEqual(e({ capacity: 5000 }), ['capacity']);
  assert.deepEqual(e({ conc: 2000 }), ['conc']);
  assert.deepEqual(e({ full: null }), ['full']);
  assert.equal(H.findEvent(db, ev.id).end, '21:00', 'a refused save changes nothing');
});

test('C2 two events cannot use one room at the same time', () => {
  const { db, ev } = hall();
  const other = { ...H.toForm(ev), id: '', title: 'Second' };
  assert.deepEqual(Object.keys(H.saveEvent(db, { ...other, start: '20:30', end: '22:00' }, NOW).errors), ['start']);
  assert.deepEqual(H.saveEvent(db, { ...other, start: '21:00', end: '22:00' }, NOW).errors, {});
});

test('C2 a draft can be saved half finished', () => {
  const { db } = hall();
  const r = H.saveEvent(db, { ...H.blank(), title: 'Idea', status: 'draft' }, NOW);
  assert.deepEqual(r.errors, {});
});

test('C5 places cannot drop below tickets sold; more go to the list first', () => {
  const { db, ev } = hall();
  book(db, ev, { full: 4 });
  const w = H.join(db, { eventId: ev.id, qty: 2, ...person(2) }, NOW);
  assert.match(H.saveEvent(db, { ...H.toForm(ev), capacity: 3 }, NOW).errors.capacity, /4/);
  H.saveEvent(db, { ...H.toForm(ev), capacity: 7 }, NOW);
  assert.equal(w.status, 'offered');
  assert.equal(H.left(db, H.findEvent(db, ev.id)), 1);
});

test('C6 a new price leaves old bookings alone', () => {
  const { db, ev } = hall();
  const b = book(db, ev, { full: 1 });
  H.saveEvent(db, { ...H.toForm(ev), full: 1500 }, NOW);
  assert.equal(H.changeCost(db, b.ref, { full: 2 }), 1000);
  assert.equal(book(db, H.findEvent(db, ev.id), { full: 1 }, 2).total, 1500);
});

test('C7 cancelling an event refunds everyone and closes the list', () => {
  const { db, ev } = hall();
  book(db, ev, { full: 2 }); book(db, ev, { conc: 2 }, 2);
  const w = H.join(db, { eventId: ev.id, qty: 1, ...person(3) }, NOW);
  H.cancelEvent(db, ev.id, NOW);
  assert.equal(cash(db), 0);
  assert.equal(w.status, 'closed');
  assert.ok(db.bookings.every(b => b.status === 'cancelled'));
});

test('C8 and C10 the accounts file agrees with the screen to the penny', () => {
  for (const vat of ['standard', 'exempt']) {
    const { db, ev } = hall({ vat, full: 1099, conc: 333 });
    const b = book(db, ev, { full: 1, conc: 2 });
    book(db, ev, { full: 1 }, 2);
    H.change(db, { ref: b.ref, qty: { conc: 1 } }, NOW);
    const rows = H.accountsCsv(db).trim().split('\r\n').map(r => r.split(','));
    assert.equal(rows.length, 4);
    assert.deepEqual(rows[0], ['Type', 'Account Reference', 'Nominal A/C Ref', 'Department Code', 'Date', 'Reference', 'Details', 'Net Amount', 'Tax Code', 'Tax Amount']);
    let total = 0;
    for (const r of rows.slice(1)) {
      const p = Math.round(r[7] * 100) + Math.round(r[9] * 100);
      total += r[0] === 'BR' ? p : -p;
      assert.match(r[4], /^15\/12\/2026$/);
    }
    const s = H.sales(db, ev);
    assert.equal(total, s.taken - s.refunded);
    assert.equal(total, cash(db));
    if (vat === 'exempt') assert.ok(rows.slice(1).every(r => r[9] === '0.00' && r[8] === 'T2'));
  }
});

test('C10 the accounts file holds no names or email addresses', () => {
  const { db, ev } = hall();
  book(db, ev, { full: 1 });
  assert.doesNotMatch(H.accountsCsv(db), /Person|example\.com/);
});

test('C11 formulas, quotes and line breaks are made safe', () => {
  assert.equal(H.csvCell('=1+1'), "'=1+1");
  for (const c of ['+', '-', '@', '\t']) assert.equal(H.csvCell(c + 'x')[0] === "'" || H.csvCell(c + 'x')[1] === "'", true);
  assert.equal(H.csvCell('a "b", c\nd'), '"a ""b"", c d"');
  const { db, ev } = hall({ title: '=HYPERLINK("x")' });
  book(db, ev, { full: 1 });
  assert.doesNotMatch(H.accountsCsv(db), /,"?=/);
});

test('D4 the UK clock, summer and winter', () => {
  assert.equal(H.uk(Date.parse('2027-06-30T23:30:00Z')).date, '2027-07-01');
  assert.equal(H.uk(Date.parse('2026-12-15T23:30:00Z')).stamp, '2026-12-15T23:30');
  assert.equal(H.openState(Date.parse('2026-12-15T12:00:00Z')).open, true);
  assert.equal(H.openState(Date.parse('2026-12-15T22:00:00Z')).open, false);
  assert.equal(H.openState(Date.parse('2026-12-14T12:00:00Z')).open, false, 'closed on Mondays');
  assert.match(H.openState(Date.parse('2026-12-23T22:00:00Z')).text, /Tuesday 29 December/);
});

test('D4 seeded data is sound on any day of the year', () => {
  for (let d = 0; d < 400; d += 3) {
    const now = NOW + d * DAY, db = H.seed(now), today = H.uk(now).date;
    const coming = db.events.filter(e => e.status === 'published' && e.date > today);
    assert.ok(coming.length >= 12, `day ${d}: ${coming.length}`);
    for (const e of db.events) {
      assert.ok(!H.isShut(e.date), `${e.title} on ${e.date}`);
      assert.ok(H.sold(db, e) <= e.capacity);
      const saved = H.saveEvent(structuredClone(db), H.toForm(e), now).errors;
      if (e.date > today && e.status !== 'cancelled') assert.deepEqual(saved, {}, `${e.title} on ${e.date}`);
      if (/Carols/.test(e.title)) assert.match(e.date, /-12-(0\d|1\d|2[0-3])$/);
    }
    assert.equal(new Set(db.bookings.map(b => b.ref)).size, db.bookings.length);
    assert.ok(db.ledger.every(l => l.at <= now));
    for (const b of db.bookings) assert.ok(b.lines.some(l => ['full', 'conc', 'free'].includes(l.id)), `${b.ref} has an adult`);
    assert.ok(coming.some(e => H.left(db, e) === 0) && db.waiting.length >= 2);
    assert.equal(H.sweep(structuredClone(db), now), false, 'nothing is waiting to happen');
  }
});

test('words: dates, times and money read the British way', () => {
  assert.equal(H.day('2026-12-19'), 'Saturday 19 December');
  assert.equal(H.time('19:30'), '7.30pm');
  assert.equal(H.time('10:00'), '10am');
  assert.equal(H.time('12:00'), 'midday');
  assert.equal(H.money(650), '£6.50');
  assert.equal(H.money(1200), '£12');
  assert.equal(H.money(120000, true), '£1,200.00');
  assert.equal(H.pence('£12.50'), 1250);
  assert.equal(H.pence('12.5'), 1250);
  for (const x of ['', '1.234', '-1', 'abc', '1e3']) assert.equal(H.pence(x), null);
});

test('A1 the opening line follows UK time, the opening days and the clock change', () => {
  for (const [at, text, when] of [
    ['2026-12-15T09:59:00Z', 'Opens today at 10am', 'Tuesday, a minute before opening'],
    ['2026-12-15T10:00:00Z', 'Open now until 5pm', 'Tuesday, on opening'],
    ['2026-12-15T16:59:00Z', 'Open now until 5pm', 'Tuesday, a minute before closing'],
    ['2026-12-15T17:00:00Z', 'Closed now. Open tomorrow from 10am', 'Tuesday, on closing'],
    ['2026-12-15T22:44:00Z', 'Closed now. Open tomorrow from 10am', 'Tuesday night'],
    ['2026-12-14T12:00:00Z', 'Closed today. Open tomorrow from 10am', 'Monday'],
    ['2026-12-20T10:30:00Z', 'Opens today at 11am', 'Sunday opens later'],
    ['2026-12-20T15:30:00Z', 'Open now until 4pm', 'Sunday closes earlier'],
    ['2026-12-20T16:30:00Z', 'Closed now. Open again on Tuesday 22 December from 10am', 'Sunday evening skips Monday'],
    ['2026-12-25T12:00:00Z', 'Closed today. Open again on Tuesday 29 December from 10am', 'Christmas Day'],
    ['2027-03-27T09:30:00Z', 'Opens today at 10am', 'the day before the clocks go forward'],
    ['2027-03-28T09:30:00Z', 'Opens today at 11am', 'the clocks go forward: 10.30am'],
    ['2027-03-28T10:30:00Z', 'Open now until 4pm', 'the clocks go forward: 11.30am'],
    ['2027-03-30T09:30:00Z', 'Open now until 5pm', 'summer time: 10.30am'],
    ['2027-03-30T16:30:00Z', 'Closed now. Open tomorrow from 10am', 'summer time: 5.30pm'],
    ['2027-10-30T09:30:00Z', 'Open now until 5pm', 'the day before the clocks go back'],
    ['2027-10-31T10:30:00Z', 'Opens today at 11am', 'the clocks go back: 10.30am'],
    ['2027-11-02T16:30:00Z', 'Open now until 5pm', 'winter time: 4.30pm'],
  ]) assert.equal(H.openState(Date.parse(at)).text, text, when);
});
