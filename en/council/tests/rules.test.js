// Run: node --test en/council/tests/rules.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Hall = require('../../town-hall/logic.js');
const C = require('../rules.js');

const TODAY = '2026-12-16', NOW = Date.parse('2026-12-16T12:00:00Z'), DAY = 864e5;
const street = name => C.STREETS.find(s => s.name === name);
const mill = street('Mill Lane');
const dates = (s, today, n) => C.collections(s, today, n).map(x => [x.date, x.what]);

/* A. Streets and postcodes */
test('A2 a postcode is found whatever the spaces and capitals', () => {
  for (const t of ['ZZ99 2AB', 'zz992ab', '  zz99   2ab ', 'ZZ9 92AB', 'zz99-2ab']) assert.equal(C.postcode(t).street, mill, t);
});
test('A3 every street has its own postcode, a ward with two councillors, a bin day and a place on the map', () => {
  assert.ok(C.STREETS.length >= 3);
  assert.equal(new Set(C.STREETS.map(s => s.postcode)).size, C.STREETS.length);
  const svg = fs.readFileSync(path.join(__dirname, '../img/map.svg'), 'utf8');
  for (const s of C.STREETS) {
    assert.match(s.postcode, /^ZZ99 \d[A-Z]{2}$/);
    assert.equal(C.WARDS[s.ward].length, 2, s.name);
    assert.ok(s.day >= 1 && s.day <= 5, s.name);
    assert.ok(svg.includes(`>${s.name}<`), `${s.name} is not on the map`);
    assert.equal(C.placeText(s.x, s.y), s.name, `${s.name} marks a corner or another street`);
  }
});
test('A4 nothing typed, half a postcode and a postcode from somewhere else get different messages', () => {
  const said = ['', 'ZZ99', 'ZZ99 9ZZ', 'harbour'].map(t => C.postcode(t));
  assert.deepEqual(said.map(r => r.code), ['empty', 'shape', 'unknown', 'shape']);
  assert.ok(said.every(r => !r.street && r.message));
  assert.match(said[2].message, /ZZ99 9ZZ/);
});
test('A4 a long paste is not repeated back', () => assert.ok(C.postcode('x'.repeat(5000)).message.length < 120));

/* B. Bin days */
test('B2 recycling and rubbish take turns, one collection a week', () => {
  assert.deepEqual(dates(mill, '2026-11-02', 4), [['2026-11-06', 'recycling'], ['2026-11-13', 'rubbish'], ['2026-11-20', 'recycling'], ['2026-11-27', 'rubbish']]);
});
test('B1 today counts as the next bin day, and tomorrow moves on', () => {
  assert.equal(C.collections(mill, '2026-12-18', 1)[0].date, '2026-12-18');
  assert.equal(C.collections(mill, '2026-12-19', 1)[0].date, '2026-12-27');
});
test('B3 Mill Lane is as the approved design says on 16 December 2026', () => {
  assert.deepEqual(C.collections(mill, TODAY, 3), [
    { date: '2026-12-18', usual: '2026-12-18', what: 'recycling' },
    { date: '2026-12-27', usual: '2026-12-25', what: 'rubbish' },
    { date: '2027-01-03', usual: '2027-01-01', what: 'recycling' },
  ]);
});
test('B3 the 2026 table is the one in the approved design', () => {
  const x = C.christmas(TODAY);
  assert.deepEqual(x.rows, [['2026-12-25', '2026-12-27'], ['2026-12-28', '2026-12-29'], ['2026-12-29', '2026-12-30'], ['2026-12-30', '2026-12-31'], ['2026-12-31', '2027-01-02'], ['2027-01-01', '2027-01-03']].map(([usual, date]) => ({ usual, date })));
  assert.equal(x.back, '2027-01-04');
});
test('B3 a year when Christmas falls on a Thursday only moves the days that clash', () => {
  assert.deepEqual(C.christmas('2025-12-10').rows.map(r => [r.usual, r.date]), [['2025-12-25', '2025-12-27'], ['2025-12-26', '2025-12-28'], ['2026-01-01', '2026-01-02'], ['2026-01-02', '2026-01-03']]);
});
// The same days as gov.uk/bank-holidays.json, checked on 16 December 2026 for 2021 to 2029. Only one-off holidays (2022, 2023) differ.
test('B3 bank holidays in England, weekends and stand-in days included', () => {
  const of = y => C.holidays(y).map(d => d.slice(5));
  assert.deepEqual(of(2026), ['01-01', '04-03', '04-06', '05-04', '05-25', '08-31', '12-25', '12-26', '12-28']);
  assert.deepEqual(of(2027), ['01-01', '03-26', '03-29', '05-03', '05-31', '08-30', '12-25', '12-26', '12-27', '12-28']);
  assert.deepEqual(of(2028), ['01-01', '01-03', '04-14', '04-17', '05-01', '05-29', '08-28', '12-25', '12-26']);
  assert.deepEqual([2024, 2025, 2026, 2027, 2028, 2030, 2035, 2038].map(C.easter), ['2024-03-31', '2025-04-20', '2026-04-05', '2027-03-28', '2028-04-16', '2030-04-21', '2035-03-25', '2038-04-25']);
});
test('B3 Good Friday uses the Saturday, and Easter Monday moves the week along', () => {
  const next = (day, today, n) => C.collections({ ...mill, day }, today, n).map(c => c.date);
  assert.deepEqual(next(5, '2027-03-22', 3), ['2027-03-27', '2027-04-03', '2027-04-09']);
  assert.deepEqual([1, 2, 3, 4, 5].map(d => next(d, '2027-03-29', 1)[0]), ['2027-03-30', '2027-03-31', '2027-04-01', '2027-04-02', '2027-04-03']);
  assert.deepEqual([1, 2, 3, 4, 5].map(d => next(d, '2027-08-30', 1)[0]), ['2027-08-31', '2027-09-01', '2027-09-02', '2027-09-03', '2027-09-04']);
});
test('B3 for 30 years: no crew on a holiday, no day doubled, nothing early, nothing lost', () => {
  for (let y = 2025; y < 2055; y++) {
    const x = C.christmas(`${y}-12-20`), off = new Set([...C.holidays(y), ...C.holidays(y + 1)]);
    assert.ok([`${y}-12-25`, `${y}-12-26`, `${y + 1}-01-01`].every(d => off.has(d)));
    assert.equal(C.holidays(y).filter(d => Hall.dow(d) % 6).length, 8, `${y}: eight weekdays off`);
    assert.ok(x.rows.length && x.rows[0].usual >= `${y}-12-25`, y);
    assert.ok([1, 2, 3, 4, 5].includes(Hall.dow(x.back)) && x.back > x.rows.at(-1).date, `${y}: ${x.back}`);
    const crew = new Set();
    for (const day of [1, 2, 3, 4, 5]) {
      const run = C.collections({ ...mill, day }, `${y}-02-01`, 52);
      run.forEach((r, i) => {
        assert.ok(!off.has(r.date), `${y}: crew out on ${r.date}`); assert.ok(r.date >= r.usual && r.date <= Hall.addDays(r.usual, 4), r.usual);
        assert.ok(!crew.has(r.date), `${y}: two rounds on ${r.date}`); crew.add(r.date);
        if (i) { assert.notEqual(r.what, run[i - 1].what); assert.equal(r.usual, Hall.addDays(run[i - 1].usual, 7)); }
      });
    }
  }
});
test('B4 the Christmas table shows from 1 December until days are normal again', () => {
  assert.equal(C.christmas('2026-11-30'), null);
  assert.ok(C.christmas('2026-12-01'));
  assert.ok(C.christmas('2027-01-03'));
  assert.equal(C.christmas('2027-01-04'), null);
  assert.equal(C.christmas('2027-06-10'), null);
});
test('B3 the last collection before today is the right one, moved days included', () => {
  assert.equal(C.lastCollection(mill, TODAY).date, '2026-12-11');
  assert.equal(C.lastCollection(mill, '2026-12-28').date, '2026-12-27');
});

/* The rest of the street: always ahead of today, never on a day the council is shut */
test('A1 roadworks end in the future, and Mill Lane matches the design', () => {
  assert.equal(C.roadworks(mill, TODAY).title, 'Market Place end closed to cars until 22 December');
  assert.equal(C.roadworks(street('Quarry Road'), TODAY), null);
  for (let d = TODAY, i = 0; i < 400; i++, d = Hall.addDays(d, 1)) assert.ok(C.worksEnd(d) > d && !Hall.isShut(C.worksEnd(d)), d);
});
test('A1 meetings and the councillors’ surgery match the design, and stay ahead all year', () => {
  assert.deepEqual(C.meetings(TODAY).map(m => [m.date, m.name]), [['2026-12-17', 'Planning Committee'], ['2027-01-05', 'Cabinet'], ['2027-01-13', 'Full Council']]);
  assert.equal(C.surgery(TODAY), '2027-01-09');
  for (let d = TODAY, i = 0; i < 400; i++, d = Hall.addDays(d, 1)) {
    const m = C.meetings(d);
    assert.equal(m.length, 3);
    assert.ok(m.every(x => x.date >= d && !Hall.isShut(x.date)) && m[0].date <= m[1].date && m[1].date <= m[2].date, d);
    assert.ok(C.surgery(d) >= d);
  }
});
test('A1 news is never about a day that has gone', () => {
  assert.match(C.news(TODAY)[0].title, /last weekend before Christmas/);
  assert.match(C.news(TODAY)[0].text, /Saturday 19 December/);
  for (let d = '2026-11-01', i = 0; i < 1500; i++, d = Hall.addDays(d, 1)) for (const n of C.news(d)) { assert.ok(n.date < d); assert.ok(n.until >= d, `${n.title} ${n.until} on ${d}`); }
});

/* C. Places */
test('C2 a place can be typed as a street, a postcode or both', () => {
  for (const t of ['Mill Lane', 'mill lane', 'Mill Ln', 'ZZ99 2AB', 'Mill Lane, ZZ99 2AB', 'zz992ab']) assert.equal(C.findStreet(t), mill, t);
  assert.equal(C.findStreet('High St')?.name, 'High Street');
  assert.equal(C.findStreet('harbour')?.name, 'Harbour Street');
  for (const t of ['', 'Lane', 'Mill', 'Baker Street', '🙂', 'x'.repeat(9999)]) assert.equal(C.findStreet(t), t === 'Mill' ? mill : null, t);
});
test('C2 the pin names the nearest street, and the one it meets', () => {
  assert.equal(C.placeText(703, 574), 'Mill Lane');
  assert.equal(C.placeText(738, 655), 'Mill Lane, by Ropewalk');
  assert.equal(C.nearest(560, 960).street.name, 'Marine Parade');
});

/* C. Reports */
const fresh = () => ({ ...C.seed(NOW), reports: [] });
const good = { kind: 'pothole', x: 703, y: 574, placed: true, more: '', email: '', photos: [], key: 'a' };
test('C1 C6 a report gets a reference and starts as reported', () => {
  const db = fresh(), { errors, report } = C.addReport(db, good, NOW);
  assert.deepEqual(errors, {});
  assert.match(report.ref, /^DR-[A-Z0-9]{6}$/);
  assert.equal(report.state, 'reported');
  assert.equal(report.street, 'Mill Lane');
  assert.equal(C.findReport(db, ' ' + report.ref.toLowerCase() + ' '), report);
});
test('C6 the same report sent twice is kept once', () => {
  const db = fresh(), a = C.addReport(db, good, NOW).report, b = C.addReport(db, good, NOW + 5).report;
  assert.equal(a, b); assert.equal(db.reports.length, 1);
  C.addReport(db, { ...good, key: 'b' }, NOW); assert.equal(db.reports.length, 2);
});
const refused = (over, field) => { const db = fresh(), r = C.addReport(db, { ...good, ...over }, NOW); assert.deepEqual(Object.keys(r.errors), [].concat(field)); assert.equal(r.report, null); assert.equal(db.reports.length, 0); return r.errors; };
test('C4 a report with no kind or no place is refused', () => {
  refused({ kind: '' }, 'kind'); refused({ kind: 'dragon' }, 'kind');
  refused({ placed: false }, 'where');
  refused({ kind: '', placed: false }, ['kind', 'where']);
});
test('C3 a place far from any street, off the map or not a number is refused', () => {
  refused({ x: 600, y: 985 }, 'where'); refused({ x: 5000, y: 10 }, 'where'); refused({ x: NaN, y: 10 }, 'where'); refused({ x: '703; drop', y: 10 }, 'where');
});
test('C4 “something else” needs a few words, and a wrong email is caught', () => {
  refused({ kind: 'other', more: '  ' }, 'more');
  refused({ email: 'me@' }, 'mail');
  assert.equal(C.title(C.addReport(fresh(), { ...good, kind: 'other', more: 'Broken bench\nby the shelter' }, NOW).report), 'Broken bench');
});
test('C5 only three pictures made by the page are kept', () => {
  const ok = 'data:image/jpeg;base64,AAAA';
  assert.equal(C.addReport(fresh(), { ...good, photos: [ok, ok, ok] }, NOW).report.photos.length, 3);
  refused({ photos: [ok, ok, ok, ok] }, 'photo');
  refused({ photos: ['https://example.com/a.jpg'] }, 'photo');
  refused({ photos: ['data:image/svg+xml,<svg onload=alert(1)>'] }, 'photo');
});
test('C7 a new report comes first on its street and is on the list near the pin', () => {
  const db = C.seed(NOW), r = C.addReport(db, good, NOW).report;
  assert.equal(C.forStreet(db, 'Mill Lane', TODAY)[0], r);
  assert.equal(C.near(db, mill, TODAY)[0], r);
  assert.ok(!C.forStreet(db, 'Harbour Street', TODAY).includes(r));
});
test('C7 the list near a pin is four at most, nearest first, without old repairs', () => {
  const db = C.seed(NOW), list = C.near(db, mill, TODAY);
  assert.deepEqual(list.map(C.title).sort(), ['Fly-tipping', 'Graffiti', 'Pothole', 'Street light out']);
  const b = list.find(r => r.state === 'fixed');
  assert.ok(!C.near(db, mill, Hall.addDays(TODAY, 30)).includes(b));
});
test('C8 the public view of a report has no email address in it', () => {
  const r = C.addReport(fresh(), { ...good, email: 'sam@example.com' }, NOW).report;
  assert.equal(r.email, 'sam@example.com');
  assert.ok(!JSON.stringify(C.publicView(r)).includes('sam@'));
});

/* D. Staff */
test('D3 staff can book, fix and reopen a report, and each says so in words', () => {
  const db = fresh(), r = C.addReport(db, good, NOW).report, set = o => C.setState(db, r.ref, o, NOW).errors;
  assert.equal(C.stateText(r, TODAY), 'We’re looking at it');
  assert.deepEqual(set({ state: 'booked', on: '2026-12-18' }), {});
  assert.equal(C.stateText(r, TODAY), 'Repair booked for Friday 18 December');
  assert.equal(C.stateText(r, '2026-12-18'), 'Repair booked for today, Friday 18 December');
  assert.equal(C.stateText(r, '2026-12-21'), 'Repair was due on Friday 18 December');
  assert.deepEqual(set({ state: 'fixed' }), {});
  assert.equal(C.stateText(r, TODAY), 'Fixed today, 16 December');
  assert.equal(C.stateText(r, '2026-12-20'), 'Fixed on 16 December');
  assert.deepEqual(set({ state: 'reported' }), {});
  assert.equal(r.on, '');
  assert.deepEqual(r.log.map(l => l.state), ['reported', 'booked', 'fixed', 'reported']);
});
test('D3 rubbish and graffiti get a crew, not a repair', () => {
  const db = fresh(), r = C.addReport(db, { ...good, kind: 'tipping' }, NOW).report;
  C.setState(db, r.ref, { state: 'booked', on: '2026-12-17' }, NOW);
  assert.equal(C.stateText(r, TODAY), 'Crew coming on Thursday 17 December');
});
test('D3 a booking with no date, a past date or a made-up state is refused and changes nothing', () => {
  const db = fresh(), r = C.addReport(db, good, NOW).report;
  for (const on of ['', '2026-12-15', '2026-02-31', '2029-01-01', 'soon']) assert.deepEqual(Object.keys(C.setState(db, r.ref, { state: 'booked', on }, NOW).errors), ['on'], on);
  assert.deepEqual(Object.keys(C.setState(db, r.ref, { state: 'lost' }, NOW).errors), ['state']);
  assert.deepEqual(Object.keys(C.setState(db, 'DR-NOPE00', { state: 'fixed' }, NOW).errors), ['state']);
  assert.equal(r.state, 'reported'); assert.equal(r.log.length, 1);
});
test('D3 saving the same state twice does not fill the history', () => {
  const db = fresh(), r = C.addReport(db, good, NOW).report;
  for (let i = 0; i < 3; i++) C.setState(db, r.ref, { state: 'booked', on: '2026-12-18' }, NOW);
  assert.equal(r.log.length, 2);
});
test('the invented reports make sense on every day of the year', () => {
  for (let i = 0; i < 400; i++) {
    const now = NOW + i * DAY, today = Hall.uk(now).date, db = C.seed(now);
    assert.ok(db.reports.length >= 8);
    assert.equal(new Set(db.reports.map(r => r.ref)).size, db.reports.length);
    for (const r of db.reports) {
      const at = Hall.uk(r.at).date;
      assert.ok(at <= today && r.street && C.KINDS[r.kind], today);
      if (r.state === 'booked') assert.ok(r.on > today && !Hall.isShut(r.on) && ![0, 6].includes(Hall.dow(r.on)), `${today} ${r.on}`);
      if (r.state === 'fixed') assert.ok(r.on >= at && r.on <= today && !Hall.isShut(r.on), `${today} ${at} ${r.on}`);
    }
  }
});
test('on 16 December 2026 the invented reports are those in the design', () => {
  const said = C.seed(NOW).reports.map(r => `${C.title(r)} | ${r.place} | ${Hall.uk(r.at).date} | ${C.stateText(r, TODAY)}`);
  for (const t of ['Street light out | Mill Lane, by Ropewalk | 2026-12-11 | Repair booked for Friday 18 December', 'Pothole | Netmakers Row | 2026-12-09 | Fixed on 14 December', 'Fly-tipping | Brewery Yard | 2026-12-15 | Crew coming on Thursday 17 December', 'Graffiti | Shelter on Marine Parade | 2026-12-14 | We’re looking at it']) assert.ok(said.includes(t), t + '\n' + said.join('\n'));
});
test('invented bookings are marked fixed once their day has passed, but not ones people made', () => {
  const db = C.seed(NOW), r = C.addReport(db, good, NOW).report;
  C.setState(db, r.ref, { state: 'booked', on: '2026-12-18' }, NOW);
  assert.equal(C.sweep(db, NOW), false);
  assert.equal(C.sweep(db, NOW + 5 * DAY), true);
  assert.equal(r.state, 'booked');
  assert.ok(db.reports.filter(x => x !== r).every(x => x.state !== 'booked' || x.on >= '2026-12-21'));
});

/* E. Search and links */
const top = q => C.search(q)[0]?.title;
test('E1 people’s words find the right page', () => {
  assert.equal(top('missed bin'), 'Missed bin');
  assert.equal(top('my bin was missed'), 'Missed bin');
  assert.equal(top('potholes'), 'Report a pothole');
  assert.equal(top('report a broken street lamp'), 'Report a street light');
  assert.equal(top('council tax'), 'Council tax');
  assert.equal(top('when is my bin day'), 'Bins and recycling');
  assert.equal(top('tickets'), 'What’s on at the Town Hall');
  assert.equal(top('SCHOOL HOLIDAYS'), 'Term dates');
  assert.equal(top('rubbish dumped'), 'Report fly-tipping');
});
test('E1 every service and job finds itself', () => {
  for (const p of C.PAGES) assert.ok(C.search(p.title).slice(0, 3).some(r => r.title === p.title), p.title);
});
test('E3 nonsense, nothing and very long words find nothing and break nothing', () => {
  for (const q of ['', '   ', 'zxqv', 'the', '<script>', '((((', 'a'.repeat(1e5)]) assert.deepEqual(C.search(q), [], q.slice(0, 20));
});
test('E4 E5 every result goes to a file that exists, and every part not built has its own address', () => {
  for (const p of C.PAGES) {
    const [file, query] = p.href.split('#')[0].split('?');
    assert.ok(fs.existsSync(path.join(__dirname, '..', file)), p.href);
    if (!p.built) assert.equal(C.page(new URLSearchParams(query).get('p')), p, p.title);
  }
  assert.equal(C.page('nope'), null); assert.equal(C.page('constructor'), null);
});
test('G4 phone numbers are from the range kept for drama', () => {
  for (const f of fs.readdirSync(path.join(__dirname, '..')).filter(f => /\.(html|js)$/.test(f))) {
    const s = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    for (const n of s.match(/\+44\d+|\b0\d{4} \d{3} \d{3}\b/g) || []) assert.match(n.replace(/\D/g, '').replace(/^44/, '0'), /^01632960\d{3}$/, f);
  }
});
