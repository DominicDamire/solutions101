/* Demoford Council: the rules. No page code here, so the same file runs in the tests.
   Every street, person and report is invented. Dates are ISO strings in UK time, and the date and
   money helpers are the town hall's own (../town-hall/logic.js), so both parts agree what "today" is. */
'use strict';
const Council = (Hall => {
  const { addDays, dow, day, uk } = Hall;
  const short = iso => day(iso).replace(/^\S+ /, '');
  const when = (iso, today) => iso === today ? `today, ${day(iso)}` : day(iso);

  // Streets. Each line follows the road on the drawn map, in map units of about a metre. The last
  // number says how far along it the nameplate sits. Bin day 1 is Monday; round 0 and 1 take turns.
  const WARDS = { Market: ['Dilys Crane', 'Tom Adeyemi'], Harbour: ['Ruth Pascoe', 'Imran Hale'], Station: ['Joyce Fenn', 'Sanjay Rowe'], Orchard: ['Moira Kettle', 'Ben Osei'] };
  const STREETS = [
    ['Mill Lane', '2AB', 'Harbour', 5, 0, '640,470 676,526 703,574 721,615 736,660 752,722 770,800', .3],
    ['Harbour Street', '2DL', 'Harbour', 5, 1, '340,520 364,604 384,698 400,800', .25],
    ['Netmakers Row', '2EN', 'Harbour', 5, 0, '380,640 489,642 603,635 722,618', .5],
    ['Ropewalk', '2FP', 'Harbour', 5, 1, '742,670 820,652 897,626 972,590', .5],
    ['Marine Parade', '2GR', 'Harbour', 4, 0, '-20,770 113,783 220,791 300,796 376,798 471,800 585,800 699,798 796,793 875,785 960,769 1075,741 1220,700', .45],
    ['Market Place', '1AA', 'Market', 1, 0, '640,240 647,319 647,396 640,470', .75],
    ['High Street', '1AE', 'Market', 1, 0, '-20,470 85,490 173,504 245,512 308,515 369,515 430,510 493,501 563,488 640,470', .75],
    ['Brewery Yard', '1BD', 'Market', 1, 1, '655,360 745,361 835,358 925,350', .5],
    ['Chapel Street', '1DF', 'Market', 1, 1, '340,520 341,434 338,348 330,262', .75],
    ['Albert Terrace', '1EH', 'Market', 2, 0, '640,240 649,153 649,67 640,-20', .4],
    ['Station Road', '3AT', 'Station', 2, 1, '-20,250 192,255 360,256 485,251 586,243 681,233 770,222 878,211 1028,200 1220,190', .4],
    ['North Street', '3BW', 'Station', 2, 0, '330,-20 321,74 321,168 330,262', .6],
    ['School Lane', '3DX', 'Station', 3, 1, '-20,390 96,388 218,388 345,390', .6],
    ['Windmill Road', '3EZ', 'Station', 3, 0, '150,505 147,597 163,693 200,792', .5],
    ['Orchard Road', '4AD', 'Orchard', 4, 1, '980,770 977,668 967,590 950,535 934,491 926,446 925,400 924,347 916,282 900,205', .15],
    ['Upper Orchard', '4BG', 'Orchard', 4, 0, '920,470 1016,449 1116,426 1220,400', .4],
    ['Coastguard Road', '4EJ', 'Orchard', 3, 0, '980,600 1060,576 1140,556 1220,540', .4],
    ['Quarry Road', '4FL', 'Orchard', 3, 1, '900,-20 891,54 891,129 900,205', .6],
  ].map(([name, code, ward, day, round, points, at]) => {
    const line = points.split(' ').map(p => p.split(',').map(Number)), leg = line.slice(1).map((b, i) => Math.hypot(b[0] - line[i][0], b[1] - line[i][1]));
    let d = leg.reduce((a, b) => a + b) * at, i = 0;
    while (d > leg[i]) d -= leg[i++];
    const [a, b] = [line[i], line[i + 1]], f = d / leg[i];
    return { name, postcode: 'ZZ99 ' + code, ward, day, round, line, x: Math.round(a[0] + (b[0] - a[0]) * f), y: Math.round(a[1] + (b[1] - a[1]) * f) };
  });
  const byName = name => STREETS.find(s => s.name === name) || null;

  const tidy = t => String(t ?? '').slice(0, 200).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const postcode = text => {
    const t = tidy(text), no = (code, message) => ({ street: null, code, message });
    if (!t) return no('empty', 'Enter a postcode, like ZZ99 2AB');
    if (!/^[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2}$/.test(t)) return no('shape', 'Enter a full postcode, like ZZ99 2AB');
    const full = t.slice(0, -3) + ' ' + t.slice(-3), street = STREETS.find(s => s.postcode === full);
    return street ? { street } : no('unknown', `We can’t find ${full} in Demoford`);
  };
  // A street can be typed as its name, the start of its name, its postcode, or "Mill Lane, ZZ99 2AB".
  const LONG = { ST: 'STREET', RD: 'ROAD', LN: 'LANE', TCE: 'TERRACE', PL: 'PLACE' };
  const findStreet = text => {
    const all = String(text ?? '').slice(0, 200);
    for (const bit of [all, ...all.split(',')]) {
      const name = tidy(bit.trim().replace(/\b(st|rd|ln|tce|pl)\.?$/i, m => LONG[m.replace('.', '').toUpperCase()]));
      const hit = STREETS.filter(s => tidy(s.postcode) === name || tidy(s.name) === name);
      const some = hit.length || name.length < 4 ? hit : STREETS.filter(s => tidy(s.name).startsWith(name));
      if (some.length === 1) return some[0];
    }
    return null;
  };

  // The map. The sea is the only big gap between streets, and nobody reports a pothole out there.
  const FAR = 150, BY = 45;
  const toLine = (x, y, line) => Math.min(...line.slice(1).map((b, i) => {
    const a = line[i], dx = b[0] - a[0], dy = b[1] - a[1], f = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(x - a[0] - dx * f, y - a[1] - dy * f);
  }));
  const nearest = (x, y) => {
    const [a, b] = STREETS.map(street => ({ street, gap: toLine(x, y, street.line) })).sort((p, q) => p.gap - q.gap);
    return { ...a, by: b.gap <= BY ? b.street : null };
  };
  const placeText = (x, y) => { const { street, by } = nearest(x, y); return street.name + (by ? `, by ${by.name}` : ''); };

  // Bin days. Crews are off on every bank holiday in England and on 25 and 26 December and 1 January
  // whatever day those fall on. Each collection then goes to the next day with a free crew, so a
  // Friday holiday uses the Saturday, and a Monday holiday moves the whole week along by a day.
  const WASTE = { recycling: { name: 'Recycling', text: 'Recycling: paper, card, tins and glass' }, rubbish: { name: 'Rubbish and food waste', text: 'Rubbish and food waste' } };
  const weekend = iso => dow(iso) % 6 === 0;
  const easter = y => { // Sunday, by the Gregorian rule (Meeus, Jones and Butcher)
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
    const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7, m = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
    return `${y}-${String(Math.floor(m / 31)).padStart(2, '0')}-${String(m % 31 + 1).padStart(2, '0')}`;
  };
  // ponytail: the eight usual holidays. One-off ones, like a coronation, are announced by the government, so add them here by hand.
  const holidays = y => {
    const monday = iso => addDays(iso, (8 - dow(iso)) % 7), before = iso => addDays(monday(addDays(iso, 1)), -7), e = easter(y);
    const fixed = [`${y}-01-01`, `${y}-12-25`, `${y}-12-26`], all = new Set([...fixed, addDays(e, -2), addDays(e, 1), monday(`${y}-05-01`), before(`${y}-05-31`), before(`${y}-08-31`)]);
    for (const h of fixed) if (weekend(h)) { let d = h; while (weekend(d) || all.has(d)) d = addDays(d, 1); all.add(d); }
    return [...all].sort();
  };
  // Worked out from one February to the next: nothing is ever moved at the start of February.
  const years = new Map();
  const moves = iso => {
    const y = +iso.slice(0, 4) - (iso.slice(5, 7) === '01');
    if (!years.has(y)) {
      const off = new Set([...holidays(y), ...holidays(y + 1)]), used = new Set(), rows = [];
      for (let d = `${y}-02-01`; d < `${y + 1}-02-01`; d = addDays(d, 1)) {
        if (weekend(d)) continue;
        let date = d;
        while (off.has(date) || used.has(date)) date = addDays(date, 1);
        used.add(date);
        if (date !== d) rows.push({ usual: d, date });
      }
      years.set(y, rows);
    }
    return years.get(y);
  };
  const christmas = today => {
    const m = today.slice(5, 7);
    if (m !== '12' && m !== '01') return null;
    const rows = moves(today).filter(r => r.usual.slice(5) >= '12-25' || r.usual.slice(5, 7) === '01');
    let back = addDays(rows.at(-1).usual, 1);
    while (weekend(back)) back = addDays(back, 1);
    return today < back ? { rows, back } : null;
  };
  const ANCHOR = Date.parse('2026-12-14'); // a Monday in a recycling week for round 0
  const from = (street, start) => {
    const first = addDays(start, (street.day - dow(start) + 7) % 7);
    return i => {
      const usual = addDays(first, i * 7), week = Math.floor((Date.parse(usual) - ANCHOR) / 6048e5);
      return { date: moves(usual).find(r => r.usual === usual)?.date || usual, usual, what: (((week + street.round) % 2) + 2) % 2 ? 'rubbish' : 'recycling' };
    };
  };
  const collections = (street, today, n) => {
    const at = from(street, addDays(today, -21)), out = [];
    for (let i = 0; out.length < n; i++) { const c = at(i); if (c.date >= today) out.push(c); }
    return out;
  };
  const lastCollection = (street, today) => { const at = from(street, addDays(today, -21)); let i = 0; while (at(i + 1).date < today) i++; return at(i); };

  // Roadworks, meetings and news are worked out from today too, so nothing on the page is out of date.
  const WORKS = {
    'Mill Lane': ['Market Place end closed to cars', 'A water main is being mended. You can still walk through.'],
    'Market Place': ['No way through to Mill Lane by car', 'A water main is being mended. You can still walk through.'],
    'Harbour Street': ['Temporary lights by Netmakers Row', 'New gas pipes are going in. Allow a few more minutes.'],
    'High Street': ['No parking outside the library', 'The kerbs are being mended. Buses run as normal.'],
    'Orchard Road': ['One lane closed by Upper Orchard', 'A broken drain is being replaced. Follow the lights.'],
  };
  const worksEnd = today => { let d = addDays(today, 3); while (dow(d) !== 2 || Hall.isShut(d)) d = addDays(d, 1); return d; };
  const roadworks = (street, today) => WORKS[street.name] ? { title: `${WORKS[street.name][0]} until ${short(worksEnd(today))}`, text: WORKS[street.name][1] } : null;

  const month = (iso, n) => new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 10);
  const nth = (first, wd, n) => addDays(first, (wd - dow(first) + 7) % 7 + (n - 1) * 7);
  const MEETINGS = [['Planning Committee', 4, 3, '18:00', 'Council Chamber'], ['Cabinet', 2, 1, '10:00', 'Council Chamber'], ['Full Council', 3, 2, '18:30', 'Assembly Room']];
  const meetings = today => [0, 1, 2].flatMap(n => MEETINGS.map(([name, wd, k, start, room]) => {
    const d = nth(month(today, n), wd, k);
    return { name, start, room, date: Hall.isShut(d) ? addDays(d, 7) : d };
  })).filter(m => m.date >= today).sort((a, b) => a.date < b.date ? -1 : 1).slice(0, 3);
  const surgery = today => [0, 1].map(n => nth(month(today, n), 6, 2)).find(d => d >= today);
  const news = today => {
    const lastSat = n => { let d = addDays(month(today, n + 1), -1); while (dow(d) !== 6) d = addDays(d, -1); return d; };
    let xmas = `${today.slice(0, 4)}-12-24`; while (dow(xmas) !== 6) xmas = addDays(xmas, -1);
    const festive = today.slice(5, 7) === '12' && today <= xmas, late = festive ? xmas : [0, 1, 2].map(lastSat).find(d => d >= today && !Hall.isShut(d)), end = addDays(month(today, 2), -1), sunday = nth(month(today, 1), 0, 2);
    return [
      { date: addDays(today, -1), until: late, img: 'market', alt: 'Shoppers buying fruit and bread at a striped market stall', size: [1300, 867],
        title: festive ? 'Saturday market stays open late for the last weekend before Christmas' : `Saturday market stays open late on ${short(late)}`, text: `Stalls on Market Place will trade until 7pm on ${day(late)}. Parking at Mill Lane is free from 3pm.` },
      { date: addDays(today, -2), until: end, img: 'seafront', alt: 'People walking dogs along the seafront beside the railings', size: [1300, 867],
        title: 'Tell us what Marine Parade needs', text: `More benches, better lighting or safer crossings. Have your say by ${short(end)}.` },
      { date: addDays(today, -5), until: sunday, img: 'library', alt: 'Readers at the tables in Demoford library', size: [900, 600],
        title: 'The library will open on Sundays', text: `From ${short(sunday)}, 11am to 3pm, with a warm place to sit and free wifi.` },
    ];
  };

  // Reports. A report goes from reported to booked to fixed. Staff can also move it back.
  const KINDS = {
    pothole: { name: 'Pothole', title: 'Pothole', hint: 'or a broken road or pavement', img: 'pothole', job: 'Repair' },
    light: { name: 'Street light', title: 'Street light out', hint: 'out, flickering or on all day', img: 'lamp', job: 'Repair' },
    tipping: { name: 'Fly-tipping', title: 'Fly-tipping', hint: 'rubbish dumped on a street or land', img: 'dumped', job: 'Crew' },
    graffiti: { name: 'Graffiti', title: 'Graffiti', hint: 'on a wall, sign or shelter', img: 'spray', job: 'Crew' },
    bin: { name: 'Missed bin', title: 'Missed bin', job: 'Crew' },
    other: { name: 'Something else', title: '', job: 'Crew' },
  };
  const STATES = { reported: 'Reported', booked: 'Booked', fixed: 'Fixed' };
  const PHOTOS = 3, PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
  const own = (o, k) => Object.hasOwn(o, k);
  const title = r => r.kind === 'other' ? r.more.split('\n')[0].slice(0, 60) : KINDS[r.kind].title;
  const findReport = (db, ref) => db.reports.find(r => r.ref === String(ref || '').trim().toUpperCase()) || null;
  const newRef = (db, rnd) => { for (;;) { const ref = 'DR-' + Hall.code6(rnd); if (!findReport(db, ref)) return ref; } };
  const addReport = (db, input, now) => {
    const again = input.key && db.reports.find(r => r.key === input.key);
    if (again) return { errors: {}, report: again };
    const errors = {}, { x, y } = input, more = String(input.more || '').trim().slice(0, 1000), email = String(input.email || '').trim(), photos = input.photos || [];
    if (!own(KINDS, input.kind)) errors.kind = 'Choose what the problem is';
    const onMap = Number.isFinite(x) && Number.isFinite(y) && x >= 0 && x <= 1200 && y >= 0 && y <= 1000;
    if (!input.placed) errors.where = 'Say where it is. Type a street or postcode, or use the map';
    else if (!onMap || nearest(x, y).gap > FAR) errors.where = 'That’s too far from a street. Move the pin closer';
    if (photos.length > PHOTOS) errors.photo = `You can add up to ${PHOTOS} photos`;
    else if (!photos.every(p => PHOTO.test(p))) errors.photo = 'One of your photos can’t be used. Remove it and try another';
    if (input.kind === 'other' && !more) errors.more = 'Tell us what the problem is';
    if (email && !Hall.isEmail(email)) errors.mail = 'Enter an email address, like name@example.com, or leave it empty';
    if (Object.keys(errors).length) return { errors, report: null };
    const report = { ref: newRef(db), kind: input.kind, x: Math.round(x), y: Math.round(y), street: nearest(x, y).street.name, place: placeText(x, y), more, email, photos, key: input.key || '', at: now, state: 'reported', on: '', log: [{ at: now, state: 'reported', on: '' }] };
    db.reports.push(report);
    return { errors, report };
  };
  const publicView = ({ email, key, ...r }) => r;
  const setState = (db, ref, { state, on = '' }, now) => {
    const r = findReport(db, ref), today = uk(now).date;
    if (!r) return { errors: { state: 'We can’t find that report' }, report: null };
    if (!own(STATES, state)) return { errors: { state: 'Choose a state' }, report: null };
    if (state === 'booked') {
      const bad = !Hall.isDate(on) ? 'Enter the day the crew will go' : on < today ? 'Choose today or a later day' : on > addDays(today, 365) ? 'Choose a day within a year' : '';
      if (bad) return { errors: { on: bad }, report: null };
    } else on = state === 'fixed' ? (r.state === 'fixed' ? r.on : today) : '';
    if (r.state !== state || r.on !== on) { r.state = state; r.on = on; r.log.push({ at: now, state, on }); }
    return { errors: {}, report: r };
  };
  const stateText = (r, today) => {
    const { job } = KINDS[r.kind];
    if (r.state === 'fixed') return r.on === today ? `Fixed today, ${short(r.on)}` : `Fixed on ${short(r.on)}`;
    if (r.state === 'booked') return r.on < today ? `${job} was due on ${day(r.on)}` : job === 'Crew' ? `Crew coming ${r.on === today ? '' : 'on '}${when(r.on, today)}` : `Repair booked for ${when(r.on, today)}`;
    return 'We’re looking at it';
  };
  const current = (r, today) => r.state !== 'fixed' || r.on >= addDays(today, -14);
  const near = (db, { x, y }, today) => db.reports.filter(r => current(r, today)).map(r => [Math.hypot(r.x - x, r.y - y), r]).filter(([d]) => d <= 350).sort((a, b) => a[0] - b[0] || b[1].at - a[1].at).slice(0, 4).map(([, r]) => r);
  const forStreet = (db, name, today) => db.reports.filter(r => r.street === name && current(r, today)).sort((a, b) => b.at - a.at);

  const seed = now => {
    const today = uk(now).date, db = { version: 1, made: today, reports: [] };
    let s = 20261216;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
    const work = (n, step) => { let d = addDays(today, n); while (weekend(d) || Hall.isShut(d)) d = addDays(d, step); return d; };
    for (const [kind, street, place, x, y, ago, state, n, more, photo] of [
      ['light', 'Mill Lane', 'Mill Lane, by Ropewalk', 758, 652, 5, 'booked', 2, 'It has been out since the weekend. The corner is very dark.'],
      ['pothole', 'Netmakers Row', 'Netmakers Row', 648, 634, 7, 'fixed', -2, 'Beside the kerb, about as wide as a dustbin lid.', 'img/snap.webp'],
      ['tipping', 'Brewery Yard', 'Brewery Yard', 712, 362, 1, 'booked', 1, 'A mattress and some bags behind the gate.', 'img/dumped.webp'],
      ['graffiti', 'Marine Parade', 'Shelter on Marine Parade', 640, 806, 2, 'reported', 0, 'On the side that faces the sea.', 'img/spray.webp'],
      ['pothole', 'Station Road', 'Station Road, outside the station', 262, 256, 3, 'reported', 0, 'Buses have to swing round it.'],
      ['light', 'Harbour Street', 'Harbour Street, by Netmakers Row', 372, 646, 12, 'fixed', -4, 'Flickers all night.'],
      ['tipping', 'Orchard Road', 'Orchard Road, by Upper Orchard', 927, 448, 2, 'booked', 1, 'An old fridge on the verge.'],
      ['graffiti', 'High Street', 'High Street', 430, 510, 6, 'fixed', -1, 'On the wall by the bus stop.'],
      ['pothole', 'Windmill Road', 'Windmill Road', 148, 600, 4, 'booked', 3, 'On the hill, where bikes pick up speed.'],
      ['other', 'Chapel Street', 'Chapel Street', 341, 434, 8, 'reported', 0, 'Broken slat on the bench\nIt is the one nearest the chapel.'],
      ['light', 'North Street', 'North Street', 321, 130, 1, 'reported', 0, 'Two lights are out, next to each other.'],
      ['pothole', 'Coastguard Road', 'Coastguard Road', 1100, 566, 10, 'booked', 5, 'Full of water when it rains.'],
    ]) {
      const on = state === 'reported' ? '' : work(n, Math.sign(n)), day0 = addDays(today, -ago), first = state === 'fixed' && on < day0 ? on : day0;
      const at = Math.min(now, Date.parse(first + 'T09:00:00Z') + Math.floor(rnd() * 6 * 36e5)), log = [{ at, state: 'reported', on: '' }];
      if (on) log.push({ at: state === 'fixed' ? Math.max(at, Date.parse(on + 'T15:00:00Z')) : Math.min(now, at + 36e5), state, on });
      db.reports.push({ ref: newRef(db, rnd), kind, x, y, street, place, more, email: '', photos: photo ? [photo] : [], key: '', at, state, on, log, invented: true });
    }
    return db;
  };
  // Invented repairs happen on the day they were booked for. Reports people made wait for staff.
  const sweep = (db, now) => {
    const today = uk(now).date, due = db.reports.filter(r => r.invented && r.state === 'booked' && r.on < today);
    for (const r of due) { r.state = 'fixed'; r.log.push({ at: now, state: 'fixed', on: r.on }); }
    return due.length > 0;
  };

  // Services, the jobs under each, and every page search can find. A job is [label, words people use, full title, address].
  // Anything without an address goes to one page that says it isn't built.
  const SERVICES = [
    ['Council tax', 'band money rates', '', [['Pay your bill', 'direct debit account', 'Pay your council tax bill'], ['Tell us you’ve moved', 'moving house change address new home'], ['Get a discount', 'single person student reduction exemption', 'Get a council tax discount']]],
    ['Bins and recycling', 'bin day days rubbish waste food collection calendar dates christmas', 'bins.html', [['Missed bin', 'not emptied collected late', '', 'bins.html#missed'], ['Order a new bin', 'replacement box lost broken'], ['Book a large item', 'bulky sofa mattress fridge collection']]],
    ['Report a problem', 'broken damage street', 'report.html', [['Pothole', 'road pavement broken hole', 'Report a pothole', 'report.html?kind=pothole'], ['Street light', 'lamp broken out dark lamppost', 'Report a street light', 'report.html?kind=light'], ['Fly-tipping', 'rubbish dumped dumping litter mattress', 'Report fly-tipping', 'report.html?kind=tipping']]],
    ['Planning', 'building extension', '', [['Search applications', 'extension neighbour', 'Search planning applications'], ['Comment on one', 'object neighbour', 'Comment on a planning application'], ['Do I need permission?', 'planning extension shed loft']]],
    ['Parking', 'car', '', [['Pay a fine', 'ticket penalty charge', 'Pay a parking fine'], ['Get a permit', 'resident visitor', 'Get a parking permit'], ['Find a car park', 'parking blue badge']]],
    ['Housing', 'home rent council house', '', [['Apply for a home', 'council house waiting list', 'Apply for a council home'], ['Report a repair', 'tenant boiler leak damp', 'Report a housing repair'], ['Homelessness help', 'homeless eviction nowhere live']]],
    ['Schools', 'education children', '', [['Apply for a place', 'admissions primary secondary', 'Apply for a school place'], ['Term dates', 'holidays half term calendar'], ['Free school meals', 'dinners lunch']]],
    ['Births, deaths and marriages', 'registrar certificate wedding', '', [['Register a birth', 'baby certificate'], ['Register a death', 'died certificate funeral'], ['Book a ceremony', 'wedding civil partnership marry']]],
    ['Elections', 'voting', '', [['Register to vote', 'electoral roll voting'], ['Vote by post', 'postal voting'], ['Find your polling station', 'where vote voting']]],
    ['Jobs', 'work career', '', [['Current vacancies', 'apply job'], ['Apprenticeships', 'training job'], ['Work in a school', 'teaching assistant job']]],
  ];
  const slug = t => t.toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
  const entry = (title, words, href, under = '', label = title, lang = '') => ({ title, label, words, under, lang, slug: slug(title), built: !!href, href: href || `service.html?p=${encodeURIComponent(slug(title))}` });
  const services = SERVICES.map(([name, words, href, jobs]) => ({ ...entry(name, words, href), jobs: jobs.map(([label, w, full, to]) => entry(full || label, w, to, name, label)) }));
  const PAGES = [
    ...services.flatMap(({ jobs, ...s }) => [s, ...jobs]),
    entry('Report graffiti', 'spray paint wall', 'report.html?kind=graffiti', 'Report a problem', 'Graffiti'),
    entry('Check a report', 'reference progress status track fixed', 'problem.html', 'Report a problem'),
    entry('Roadworks', 'road closed works street traffic', 'index.html#street'),
    entry('What’s on at the Town Hall', 'events tickets book show music dance theatre family', '../town-hall/whats-on.html'),
    entry('Change or cancel a booking', 'tickets events refund', '../town-hall/booking.html', 'What’s on at the Town Hall'),
    entry('Visit the Town Hall', 'opening times directions access help desk lift toilets quiet cafe', '../town-hall/visit.html'),
    entry('Rooms to hire at the Town Hall', 'book room hire wedding party meeting venue', '../town-hall/rooms.html', 'What’s on at the Town Hall'),
    entry('Council meetings', 'cabinet committee planning agenda', 'index.html#council', 'Your council'),
    entry('Find your councillor', 'councillors ward contact', 'index.html#council', 'Your council'),
    entry('News', 'latest stories', 'index.html#news'),
    entry('Accessibility', 'screen reader contrast keyboard', '../town-hall/accessibility.html'),
    entry('Privacy', 'data personal information', 'about.html#privacy'),
    entry('Cookies', 'storage tracking', 'about.html#cookies'),
    entry('Reports for staff', 'admin council staff', 'staff.html'),
    entry('Events for staff', 'admin door list sales accounts', '../town-hall/staff.html'),
    entry('My account', 'sign in login log password'),
    entry('All news', 'latest stories archive'),
    entry('Full news stories', 'article'),
    entry('Meeting agendas', 'council papers minutes', '', 'Your council'),
    entry('Watch a council meeting', 'online live video', '', 'Your council'),
    entry('Write to a councillor', 'email contact', '', 'Your council'),
    entry('Polski', 'polish translation', '', 'Languages', 'Polski', 'pl'),
    entry('Română', 'romanian translation', '', 'Languages', 'Română', 'ro'),
    entry('Português', 'portuguese translation', '', 'Languages', 'Português', 'pt'),
    entry('British Sign Language', 'bsl deaf', '', 'Languages'),
    entry('Large print and braille', 'blind sight format', '', 'Languages'),
  ];
  const page = s => PAGES.find(p => !p.built && p.slug === s) || null;
  const toPage = title => PAGES.find(p => p.title === title).href;

  const STOP = new Set('a an and are at be can do for from how i in is it me my of on or the there to was we when where with your you'.split(' '));
  const words = t => t.toLowerCase().replace(/[’']/g, '').split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 1 && !STOP.has(w));
  const same = (q, w) => w.startsWith(q) || (w.length > 2 && q.startsWith(w));
  const INDEX = PAGES.map(p => ({ p, title: words(p.title), keys: words(p.words), under: words(p.under) }));
  const search = text => {
    const q = [...new Set(words(String(text || '').slice(0, 120)))];
    if (!q.length) return [];
    const hits = INDEX.map(({ p, title, keys, under }) => {
      const points = q.map(w => title.some(t => same(w, t)) ? 4 : keys.some(t => same(w, t)) ? 3 : under.some(t => same(w, t)) ? 1 : 0);
      // A title made only of the words typed is a better answer than one that merely contains them.
      const fit = title.filter(t => q.some(w => same(w, t))).length / title.length;
      return { p, found: points.filter(Boolean).length, score: points.reduce((a, b) => a + b) + fit * 3 + (p.built ? .5 : 0) };
    }).filter(h => h.found), best = Math.max(0, ...hits.map(h => h.found));
    return hits.filter(h => h.found === best).sort((a, b) => b.score - a.score).map(h => h.p);
  };

  return { WARDS, STREETS, WASTE, KINDS, STATES, PHOTOS, SERVICES: services, PAGES, byName, short, when, postcode, findStreet, nearest, placeText, easter, holidays, christmas, collections, lastCollection, worksEnd, roadworks, meetings, surgery, news, title, findReport, addReport, publicView, setState, stateText, near, forStreet, seed, sweep, page, toPage, search };
})(typeof Hall === 'undefined' ? require('../town-hall/logic.js') : Hall);
if (typeof module !== 'undefined') module.exports = Council;
