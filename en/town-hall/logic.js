/* Demoford Town Hall: the rules. No page code here, so the same file runs in the tests.
   Everything in the seed is invented. Money is whole pence. Dates are ISO strings in UK time.
   Functions that change data take the database, change it, and throw RuleError if they can't. */
'use strict';
const Hall = (() => {
  class RuleError extends Error { constructor(code, message) { super(message); this.code = code; } }
  const no = (code, message) => { throw new RuleError(code, message); };

  // Lists. Rooms carry what the rooms slice will need to add prices and layouts to.
  const KINDS = { music: 'Music and dance', stage: 'Stage and screen', talks: 'Talks and heritage', family: 'Families', make: 'Make and mend' };
  const ACCESS = { relaxed: 'Relaxed', bsl: 'BSL interpreted', captioned: 'Captioned', loop: 'Hearing loop', quiet: 'Quiet space' };
  const ROOMS = {
    assembly: { name: 'Assembly Room', where: 'First floor, by stairs or lift', seats: 180, about: 'The big room, with a sprung dance floor and a stage.' },
    entrance: { name: 'Entrance Hall', where: 'Ground floor, step-free', seats: 120, about: 'The tiled hall and main stairs, good for choirs and markets.' },
    chamber: { name: 'Old Council Chamber', where: 'First floor, by stairs or lift', seats: 60, about: 'Curved benches and good sound for talks and hearings.' },
    garden: { name: 'Garden Room', where: 'Ground floor, step-free', seats: 40, about: 'A bright room with a kitchen and doors to the courtyard.' },
    workshop: { name: 'Workshop', where: 'Ground floor, step-free', seats: 16, about: 'Benches, sinks and tools for classes.' },
  };
  const PRICES = {
    full: { label: 'Full price' },
    conc: { label: 'Concession', note: 'Students, over 65s, disabled people, and anyone on Universal Credit or Pension Credit' },
    under16: { label: 'Under 16' },
    companion: { label: 'Essential companion', note: 'Free, for someone you need with you' },
    free: { label: 'Free place' },
  };
  const VAT = { standard: { label: 'Standard rate, 20% included', code: 'T1', rate: 20 }, exempt: { label: 'Exempt', code: 'T2', rate: 0 }, zero: { label: 'Zero rate', code: 'T0', rate: 0 } };
  const ARTS = { bells: 'Brass bells', clock: 'Clock', grin: 'Big grin', stairs: 'Stairs', tiles: 'Floor tiles', cups: 'Teacups', quotes: 'Quote marks', beam: 'Projector', pinwheel: 'Dancers', nuts: 'Nuts and bolts', houses: 'Rooftops', blocks: 'Toy blocks', waves: 'Sound waves', lamp: 'Lamp' };
  const INKS = { gold: 'Gold', scarlet: 'Scarlet', sky: 'Sky', plum: 'Plum', green: 'Green' };

  // Dates and times, always in UK time.
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const ukParts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  const uk = ms => {
    const p = Object.fromEntries(ukParts.formatToParts(ms).map(x => [x.type, x.value]));
    const date = `${p.year}-${p.month}-${p.day}`, time = `${p.hour}:${p.minute}`;
    return { date, time, stamp: `${date}T${time}` };
  };
  const utc = iso => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const addDays = (iso, n) => new Date(utc(iso) + n * 864e5).toISOString().slice(0, 10);
  const dow = iso => new Date(utc(iso)).getUTCDay();
  const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && addDays(s, 0) === s;
  const isTime = s => /^([01]\d|2[0-3]):[0-5]\d$/.test(s || '');
  const day = (iso, year) => `${DAYS[dow(iso)]} ${+iso.slice(8)} ${MONTHS[+iso.slice(5, 7) - 1]}${year ? ' ' + iso.slice(0, 4) : ''}`;
  const time = t => {
    if (t === '12:00') return 'midday';
    const [h, m] = t.split(':').map(Number);
    return `${h % 12 || 12}${m ? '.' + String(m).padStart(2, '0') : ''}${h < 12 ? 'am' : 'pm'}`;
  };

  // Money.
  const money = (p, exact) => {
    const s = (Math.abs(p) / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return (p < 0 ? '−£' : '£') + (exact ? s : s.replace(/\.00$/, ''));
  };
  const pence = s => { const m = /^£?\s*(\d{1,4})(?:\.(\d{1,2}))?$/.exec(String(s ?? '').trim()); return m ? m[1] * 100 + +(m[2] || '').padEnd(2, '0') : null; };

  // Opening times.
  const HOURS = [['11:00', '16:00'], null, ...Array(5).fill(['10:00', '17:00'])];
  const SHUT = new Set(['12-24', '12-25', '12-26', '12-27', '12-28', '12-31', '01-01']);
  const isShut = iso => SHUT.has(iso.slice(5));
  const hours = iso => isShut(iso) ? null : HOURS[dow(iso)];
  const openState = now => {
    const n = uk(now), h = hours(n.date);
    if (h && n.time >= h[0] && n.time < h[1]) return { open: true, text: `Open now until ${time(h[1])}` };
    if (h && n.time < h[0]) return { open: false, text: `Opens today at ${time(h[0])}` };
    let d = addDays(n.date, 1);
    while (!hours(d)) d = addDays(d, 1);
    return { open: false, text: `Closed ${h ? 'now' : 'today'}. Open ${d === addDays(n.date, 1) ? 'tomorrow' : 'again on ' + day(d)} from ${time(hours(d)[0])}` };
  };

  // Looking things up.
  const findEvent = (db, id) => db.events.find(e => e.id === id) || null;
  const tidyRef = r => String(r || '').trim().toUpperCase();
  const findBooking = (db, ref) => db.bookings.find(b => b.ref === tidyRef(ref)) || null;
  const findWait = (db, ref) => db.waiting.find(w => w.ref === tidyRef(ref)) || null;
  const sameEmail = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
  const lookup = (db, ref, email) => { const x = findBooking(db, ref) || findWait(db, ref); return x && sameEmail(x.email, email) ? x : null; };

  const count = lines => lines.reduce((a, l) => a + l.qty, 0);
  const prices = ev => ev.free ? [{ id: 'free', pence: 0, ...PRICES.free }]
    : [...['full', 'conc', 'under16'].filter(id => ev[id] != null).map(id => ({ id, pence: ev[id], ...PRICES[id] })),
      ...(ev.companion ? [{ id: 'companion', pence: 0, ...PRICES.companion }] : [])];
  const sold = (db, ev) => db.bookings.reduce((a, b) => b.eventId === ev.id && b.status === 'confirmed' ? a + count(b.lines) : a, 0);
  const held = (db, ev) => db.waiting.reduce((a, w) => w.eventId === ev.id && w.status === 'offered' ? a + w.qty : a, 0);
  const left = (db, ev) => Math.max(0, (ev.capacity || 0) - sold(db, ev) - held(db, ev));
  const started = (ev, now) => `${ev.date}T${ev.start}` <= uk(now).stamp;
  const ended = (ev, now) => `${ev.date}T${ev.end}` <= uk(now).stamp;
  const isPublic = ev => ev.status !== 'draft';

  const places = n => n === 1 ? '1 place' : `${n} places`;
  const state = (db, ev, now) => {
    if (ev.status === 'draft') return { id: 'draft', text: 'Draft' };
    if (ev.status === 'cancelled') return { id: 'cancelled', text: 'Cancelled' };
    if (ended(ev, now)) return { id: 'past', text: 'Finished' };
    if (started(ev, now)) return { id: 'past', text: 'Started' };
    const n = left(db, ev);
    if (!n) return { id: 'full', text: ev.free ? 'Full' : 'Sold out' };
    return n <= Math.max(3, ev.capacity * 0.1) ? { id: 'few', text: `${places(n)} left` } : { id: 'open', text: 'Places available' };
  };

  // Checks shared by booking, changing and joining the list.
  const ALPHABET = 'ABCDEFGHJKMNPQRTUVWXY346789';
  const code6 = (rnd = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32) => Array.from({ length: 6 }, () => ALPHABET[Math.floor(rnd() * ALPHABET.length)]).join('');
  const newRef = (db, prefix, rnd) => {
    for (;;) {
      const ref = prefix + '-' + code6(rnd);
      if (!findBooking(db, ref) && !findWait(db, ref)) return ref;
    }
  };
  const bookable = (db, id, now) => {
    const ev = findEvent(db, id);
    if (!ev || !isPublic(ev)) no('missing', 'We can’t find that event.');
    if (ev.status === 'cancelled') no('cancelled', 'This event has been cancelled.');
    if (started(ev, now)) no('started', 'This event has already started, so booking has closed.');
    return ev;
  };
  const isEmail = s => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) && s.length <= 254;
  const who = ({ name, email }) => {
    name = String(name || '').trim().slice(0, 100); email = String(email || '').trim();
    if (!name) no('name', 'Enter your full name');
    if (!isEmail(email)) no('email', 'Enter an email address, like name@example.com');
    return { name, email };
  };
  // Tickets already in a booking keep the price that was paid, even if staff change it later.
  const linesFor = (ev, qty, booking) => {
    const types = [...(booking ? booking.lines : []), ...prices(ev)].filter((t, i, a) => a.findIndex(x => x.id === t.id) === i);
    const lines = [];
    for (const [id, n] of Object.entries(qty || {})) {
      const t = types.find(x => x.id === id), q = Number(n);
      if (!t || !Number.isInteger(q) || q < 0) no('qty', 'Choose how many tickets you want');
      if (q) lines.push({ id, label: t.label, pence: t.pence, qty: q });
    }
    const all = count(lines), comp = lines.find(l => l.id === 'companion')?.qty || 0;
    if (!all) no('qty', 'Choose at least one ticket');
    if (comp > all - comp) no('companion', 'Each companion ticket needs another ticket with it');
    if (all > ev.max) no('max', `You can book up to ${ev.max} tickets at once`);
    return lines;
  };
  const total = lines => lines.reduce((a, l) => a + l.pence * l.qty, 0);
  const fits = (want, free) => {
    if (want > free) no('full', free ? `Only ${places(free)} left` : 'The last places have just gone');
  };
  const pay = (db, ev, ref, amount, now) => {
    if (amount) db.ledger.push({ at: now, ref, eventId: ev.id, title: ev.title, date: ev.date, code: ev.code, vat: ev.vat, pence: amount });
  };

  // Booking.
  const book = (db, { eventId, qty, name, email, phone, needs, key, offer, expected }, now) => {
    const again = key && db.bookings.find(b => b.key === key);
    if (again) return again;
    const ev = bookable(db, eventId, now), w = offer ? findWait(db, offer) : null;
    if (offer && (!w || w.status !== 'offered' || w.eventId !== ev.id)) no('offer', 'These places are no longer being kept for you');
    const lines = linesFor(ev, qty), person = who({ name, email });
    fits(count(lines), left(db, ev) + (w ? w.qty : 0));
    if (expected != null && expected !== total(lines)) no('price', 'The price has changed since you started');
    const b = {
      ref: newRef(db, 'TH'), eventId, ...person, phone: String(phone || '').trim().slice(0, 30), needs: String(needs || '').trim().slice(0, 500),
      lines, total: total(lines), status: 'confirmed', at: now, key, arrived: false,
    };
    db.bookings.push(b);
    pay(db, ev, b.ref, b.total, now);
    if (w) { w.status = 'booked'; promote(db, ev, now); }
    return b;
  };
  const openBooking = (db, ref, now) => {
    const b = findBooking(db, ref);
    if (!b) no('missing', 'We can’t find that booking.');
    if (b.status === 'cancelled') no('cancelled', 'This booking is already cancelled.');
    return { b, ev: bookable(db, b.eventId, now) };
  };
  const changeCost = (db, ref, qty) => { const b = findBooking(db, ref); return total(linesFor(findEvent(db, b.eventId), qty, b)) - b.total; };
  const change = (db, { ref, qty, expected }, now) => {
    const { b, ev } = openBooking(db, ref, now), lines = linesFor(ev, qty, b), diff = total(lines) - b.total;
    fits(count(lines), left(db, ev) + count(b.lines));
    if (expected != null && expected !== diff) no('price', 'The price has changed since you started');
    b.lines = lines; b.total += diff;
    pay(db, ev, b.ref, diff, now);
    promote(db, ev, now);
    return b;
  };
  const cancelBooking = (db, ref, now) => {
    const { b, ev } = openBooking(db, ref, now);
    b.status = 'cancelled';
    pay(db, ev, b.ref, -b.total, now);
    promote(db, ev, now);
    return b;
  };

  // Waiting list.
  const OFFER = 24 * 3600e3;
  const join = (db, { eventId, qty, name, email }, now) => {
    const ev = bookable(db, eventId, now), person = who({ name, email }), n = Number(qty);
    if (!Number.isInteger(n) || n < 1) no('qty', 'Choose how many places you want');
    if (n > ev.max) no('max', `You can ask for up to ${ev.max} places`);
    if (n <= left(db, ev)) no('space', `There are enough places left, so you can book now`);
    if (db.waiting.some(w => w.eventId === eventId && sameEmail(w.email, person.email) && ['waiting', 'offered'].includes(w.status))) no('already', 'That email address is already on the waiting list for this event');
    const w = { ref: newRef(db, 'WL'), eventId, qty: n, ...person, status: 'waiting', at: now, until: null };
    db.waiting.push(w);
    return w;
  };
  const leave = (db, ref, now) => {
    const w = findWait(db, ref);
    if (!w) no('missing', 'We can’t find that place on the list.');
    if (['waiting', 'offered'].includes(w.status)) { w.status = 'left'; promote(db, findEvent(db, w.eventId), now); }
    return w;
  };
  // Offer freed places down the list, in order, to each party that fits.
  const promote = (db, ev, now) => {
    if (ev.status !== 'published' || started(ev, now)) return false;
    let free = left(db, ev), moved = false;
    for (const w of db.waiting) {
      if (w.eventId !== ev.id || w.status !== 'waiting' || w.qty > free) continue;
      w.status = 'offered'; w.until = now + OFFER; free -= w.qty; moved = true;
    }
    return moved;
  };
  const ahead = (db, w) => db.waiting.filter(x => x.eventId === w.eventId && x.status === 'waiting' && x.at < w.at).length;
  // Run on every visit: ends offers that have run out and passes the places on. True if anything moved.
  const sweep = (db, now) => {
    let moved = false;
    for (const w of db.waiting) if (w.status === 'offered' && w.until <= now) { w.status = 'expired'; moved = true; }
    if (moved) for (const ev of db.events) promote(db, ev, now);
    return moved;
  };

  // Staff.
  const blank = () => ({ id: '', series: '', title: '', strap: '', about: '', kind: 'music', date: '', start: '', end: '', room: 'assembly', capacity: null, max: 6, free: false, full: null, conc: null, under16: null, companion: true, access: [], age: '', vat: 'standard', code: '4100', art: 'tiles', inks: 'gold', status: 'draft' });
  const toForm = ev => structuredClone(ev);
  const saveEvent = (db, input, now) => {
    const old = input.id ? findEvent(db, input.id) : null, e = { ...blank(), ...structuredClone(input) }, errors = {};
    for (const [k, n] of [['title', 80], ['strap', 140], ['about', 3000], ['age', 60], ['code', 8], ['series', 40]]) e[k] = String(e[k] ?? '').trim().slice(0, n);
    const bad = (k, m) => { errors[k] ??= m; };
    const whole = (k, lo, hi, m) => { if (!Number.isInteger(e[k]) || e[k] < lo || e[k] > hi) bad(k, m); };
    if (!e.title) bad('title', 'Enter a title');
    if (!e.about) bad('about', 'Describe the event in a few sentences');
    if (!(e.kind in KINDS)) bad('kind', 'Choose the kind of event');
    if (!(e.room in ROOMS)) bad('room', 'Choose a room');
    if (!isDate(e.date)) bad('date', 'Enter a real date');
    else if (e.date < uk(now).date && e.date !== old?.date) bad('date', 'Choose today or a later date');
    else if (isShut(e.date)) bad('date', `The hall is closed on ${day(e.date)}`);
    if (!isTime(e.start)) bad('start', 'Enter a start time');
    if (!isTime(e.end)) bad('end', 'Enter an end time');
    else if (isTime(e.start) && e.end <= e.start) bad('end', 'The end must be after the start');
    const seats = ROOMS[e.room]?.seats || 0;
    whole('capacity', 1, seats, `Enter a number from 1 to ${seats}. That is the most the room holds`);
    whole('max', 1, 10, 'Enter a number from 1 to 10');
    const taken = old ? sold(db, old) + held(db, old) : 0;
    if (!errors.capacity && e.capacity < taken) bad('capacity', `${places(taken)} ${taken === 1 ? 'is' : 'are'} already sold or being kept, so enter ${taken} or more`);
    if (e.free) e.full = e.conc = e.under16 = null;
    else {
      whole('full', 1, 99999, 'Enter a price, like 12 or 12.50. If it costs nothing, choose free');
      for (const k of ['conc', 'under16']) if (e[k] != null) {
        whole(k, 0, 99999, 'Enter a price, like 8 or 8.50, or leave it empty');
        if (!errors.full && e[k] > e.full) bad(k, 'This can’t be more than the full price');
      }
    }
    if (!/^\d{3,8}$/.test(e.code)) bad('code', 'Enter 3 to 8 digits, like 4100');
    if (!(e.vat in VAT)) bad('vat', 'Choose a VAT rate');
    if (!(e.art in ARTS)) e.art = 'tiles';
    if (!(e.inks in INKS)) e.inks = 'gold';
    e.access = (Array.isArray(e.access) ? e.access : []).filter(a => a in ACCESS);
    if (old && old.status === 'cancelled') bad('status', 'This event is cancelled. Copy it to run it again');
    if (e.status !== 'published') {
      e.status = 'draft';
      if (taken) bad('status', 'Tickets are sold, so this can’t go back to a draft. Cancel the event instead');
      // A draft can be half finished: only complain about things that were filled in wrongly.
      for (const k of Object.keys(errors)) if (k !== 'title' && (e[k] == null || e[k] === '')) delete errors[k];
    } else if (!errors.date && !errors.start && !errors.end) {
      const clash = db.events.find(x => x.id !== e.id && x.status === 'published' && x.room === e.room && x.date === e.date && x.start < e.end && e.start < x.end);
      if (clash) bad('start', `The ${ROOMS[e.room].name} is in use then for “${clash.title}”, ${time(clash.start)} to ${time(clash.end)}`);
    }
    if (Object.keys(errors).length) return { errors, event: null };
    e.id ||= 'e' + newRef(db, 'E').slice(2).toLowerCase();
    if (old) Object.assign(old, e); else db.events.push(e);
    const event = old || e;
    if (event.status === 'published') promote(db, event, now);
    return { errors, event };
  };
  const cancelEvent = (db, id, now) => {
    const ev = findEvent(db, id);
    if (!ev) no('missing', 'We can’t find that event.');
    if (started(ev, now)) no('started', 'This event has already started.');
    if (ev.status === 'cancelled') return ev;
    ev.status = 'cancelled';
    for (const b of db.bookings) if (b.eventId === id && b.status === 'confirmed') { b.status = 'cancelled'; b.byHall = true; pay(db, ev, b.ref, -b.total, now); }
    for (const w of db.waiting) if (w.eventId === id && ['waiting', 'offered'].includes(w.status)) w.status = 'closed';
    return ev;
  };
  const arrive = (db, ref, yes) => { const b = findBooking(db, ref); if (b && b.status === 'confirmed') b.arrived = !!yes; return b; };
  const sales = (db, ev) => {
    const mine = db.ledger.filter(l => l.eventId === ev.id), sum = f => Math.abs(mine.filter(f).reduce((a, l) => a + l.pence, 0));
    return { sold: sold(db, ev), held: held(db, ev), left: left(db, ev), waiting: db.waiting.filter(w => w.eventId === ev.id && w.status === 'waiting').length, taken: sum(l => l.pence > 0), refunded: sum(l => l.pence < 0) };
  };

  // Accounts file, in the column order Sage 50 uses to import bank receipts (BR) and payments (BP).
  const csvCell = v => {
    let s = String(v ?? '').replace(/[\r\n]+/g, ' ');
    if (/^[\s]*[=+\-@\t]/.test(s)) s = "'" + s;
    return /[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const split = (gross, vat) => { const tax = Math.round(gross * VAT[vat].rate / (100 + VAT[vat].rate)); return { net: gross - tax, tax }; };
  const ledgerFor = (db, eventId) => db.ledger.filter(l => !eventId || l.eventId === eventId).sort((a, b) => a.at - b.at);
  const accountsCsv = (db, eventId) => {
    const rows = [['Type', 'Account Reference', 'Nominal A/C Ref', 'Department Code', 'Date', 'Reference', 'Details', 'Net Amount', 'Tax Code', 'Tax Amount']];
    for (const l of ledgerFor(db, eventId)) {
      const { net, tax } = split(Math.abs(l.pence), l.vat), d = uk(l.at).date;
      rows.push([l.pence > 0 ? 'BR' : 'BP', '1200', l.code, '0', d.split('-').reverse().join('/'), l.ref, csvCell(`${l.title.slice(0, 45)} ${l.date}`), (net / 100).toFixed(2), VAT[l.vat].code, (tax / 100).toFixed(2)]);
    }
    return rows.map(r => r.join(',')).join('\r\n') + '\r\n';
  };

  // Invented data. Days are worked out from today, so the demo never goes out of date.
  const seed = now => {
    const today = uk(now).date, db = { version: 1, made: today, events: [], bookings: [], waiting: [], ledger: [] };
    let s = 20261215;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }, pick = a => a[Math.floor(rnd() * a.length)];
    // The nth open Saturday (or whichever day) after today; n below zero looks back.
    const on = (wd, n) => { let d = today, i = n < 0 ? n : n + 1; const step = Math.sign(i); while (i) { d = addDays(d, step); if (dow(d) === wd && !isShut(d)) i -= step; } return d; };
    const FIRST = ['Asha', 'Ben', 'Carys', 'Dele', 'Edie', 'Farid', 'Grace', 'Hamish', 'Imani', 'Joan', 'Kit', 'Leila', 'Marcus', 'Nell', 'Owen', 'Priya', 'Rosa', 'Samir', 'Tilda', 'Wes'];
    const LAST = ['Applegarth', 'Birdsall', 'Chowdhury', 'Dunmore', 'Eastwell', 'Fairlie', 'Gethin', 'Hallam', 'Ibekwe', 'Jessop', 'Kinnear', 'Lowther', 'Marsden', 'Nightingale', 'Okoro', 'Penhale', 'Quigley', 'Rashid', 'Sallow', 'Thackray'];
    const NEEDS = ['Wheelchair space, please', 'Would like a seat near the front to lip-read', 'Assistance dog', 'Would like a seat near the door', 'Needs to arrive early to settle in'];
    const person = () => { const a = pick(FIRST), b = pick(LAST); return { name: `${a} ${b}`, email: `${a}.${b}`.toLowerCase() + '@example.com' }; };
    const add = (o, n = 0) => {
      const e = { ...blank(), status: 'published', ...o, id: 's' + (db.events.length + 1) };
      db.events.push(e);
      for (let go = sold(db, e); go < n;) {
        const room = Math.min(n - go, e.max), lines = [];
        let want = Math.min(room, pick([1, 2, 2, 2, 3, 4]));
        go += want;
        if (want > 1 && e.companion && !e.free && rnd() < 0.08) { lines.push({ id: 'companion', ...PRICES.companion, pence: 0, qty: 1 }); want--; }
        const types = prices(e).filter(p => p.id === 'full' || p.id === 'conc' || p.id === 'free'), main = types[rnd() < 0.62 ? 0 : Math.floor(rnd() * types.length)];
        const kids = prices(e).find(p => p.id === 'under16'), k = kids && want > 1 && (e.kind === 'family' || rnd() < 0.15) ? Math.floor(want / 2) : 0; // always with an adult
        if (k) lines.push({ id: 'under16', label: kids.label, pence: kids.pence, qty: k });
        lines.unshift({ id: main.id, label: main.label, pence: main.pence, qty: want - k });
        const at = Math.min(now - 36e5, utc(e.date)) - Math.floor(rnd() * 18 * 864e5);
        const b = { ref: newRef(db, 'TH', rnd), eventId: e.id, ...person(), phone: '', needs: rnd() < 0.07 ? pick(NEEDS) : '', lines, total: total(lines), status: 'confirmed', at, key: '', arrived: e.date < today && rnd() < 0.93 };
        db.bookings.push(b);
        pay(db, e, b.ref, b.total, at);
      }
      return e;
    };
    const stairs = on(0, 0), carols = /-12-(0\d|1\d|2[0-3])$/.test(stairs);

    add({ title: 'The Floor Beneath Your Feet', strap: 'A tour of the tiles, the stairs and the tunnel to the old police cells', kind: 'talks', art: 'tiles', inks: 'scarlet', date: on(3, 0), start: '11:00', end: '12:00', room: 'entrance', capacity: 15, max: 4, full: 400, conc: 300, access: ['quiet'], vat: 'exempt', code: '4120',
      about: 'There are 11,000 tiles in the Entrance Hall and no two borders match. Volunteer guide Nell Penhale explains who laid them, what went wrong, and why there is a fish by the door.\n\nThe tour lasts an hour and takes in three floors. There is a lift to every floor except the cells, which have nine steps down. We show those on a tablet to anyone who would rather not.' }, 14);
    const tea = { title: 'Thursday Tea Dance', series: 'tea-dance', strap: 'Two hours of waltz, foxtrot and cake', kind: 'music', art: 'cups', start: '14:00', end: '16:00', room: 'assembly', capacity: 90, full: 650, conc: 500, access: ['loop'], code: '4110',
      about: 'A live trio, a sprung floor and a pot of tea on every table. Come with a partner or on your own. Our hosts will dance with anyone who asks.\n\nThe first 20 minutes are a gentle lesson, so beginners are welcome.' };
    add({ ...tea, inks: 'sky', date: on(4, 0) }, 47);
    add({ title: 'Toddler Tunes', series: 'toddler-tunes', strap: 'Songs, drums and a lot of bubbles, for under-fives', kind: 'family', art: 'blocks', inks: 'gold', date: on(5, 0), start: '10:00', end: '10:45', room: 'garden', capacity: 40, max: 4, free: true, age: 'Under 5, with an adult', access: ['relaxed'],
      about: 'Forty-five minutes of singing and shaking things. Walk about, lie down, join in or just watch.\n\nBook a place for each adult and child. Buggies can stay in the corridor outside.' }, 22);
    add({ title: 'Stand Up, Sit Down', strap: 'Four comedians, one host and a very old chandelier', kind: 'stage', art: 'grin', inks: 'plum', date: on(5, 0), start: '20:00', end: '22:15', room: 'assembly', capacity: 180, full: 1400, conc: 1100, age: '16 and over', access: ['bsl', 'loop'],
      about: 'Our monthly comedy night. Four acts, one interval, and a bar run by the Friends of the Town Hall.\n\nRosa Quigley interprets in British Sign Language from the left of the stage. Choose those seats when you arrive. There is strong language.' }, 121);
    const clock = { title: 'The Clock That Told Lies', series: 'clock', strap: 'A family play about the day Demoford lost an hour', kind: 'family', art: 'clock', room: 'assembly', capacity: 120, full: 1100, conc: 900, under16: 600, age: '5 and over' };
    add({ ...clock, inks: 'sky', date: on(6, 0), start: '11:00', end: '12:10', access: ['relaxed', 'loop', 'quiet'],
      about: 'The town clock has stopped telling the truth, and nobody can agree when lunch is. Tilda, aged nine, climbs the tower to find out why.\n\nThis is the relaxed performance. The lights stay half up, the loud bits are quieter, and you can come and go as you like. There is a quiet room next door.' }, 88);
    const full = add({ ...clock, inks: 'gold', date: on(6, 0), start: '14:00', end: '15:10', access: ['captioned', 'loop'],
      about: 'The town clock has stopped telling the truth, and nobody can agree when lunch is. Tilda, aged nine, climbs the tower to find out why.\n\nA play with songs, puppets and one very loud bell, lasting 70 minutes with no interval.' }, 120);
    add({ title: 'Repair Café', series: 'repair', strap: 'Bring something broken. Leave with it working, or know why not', kind: 'make', art: 'nuts', inks: 'green', date: on(6, 0), start: '10:00', end: '13:00', room: 'garden', capacity: 40, max: 2, free: true, access: ['quiet'],
      about: 'Volunteers with soldering irons, sewing machines and patience. Bring one thing you can carry: a lamp, a toaster, a coat, a bike wheel.\n\nBooking a place helps us plan the benches. Repairs are free, and there is a jar for donations.' }, 17);
    add({ title: carols ? 'Carols on the Stairs' : 'Songs on the Stairs', strap: 'Stand anywhere. Sing anything. Song sheets provided', kind: 'music', art: 'stairs', inks: 'scarlet', date: stairs, start: '15:00', end: '16:00', room: 'entrance', capacity: 120, free: true, access: ['bsl', 'loop'],
      about: `An hour of singing together in the Entrance Hall, where the echo does half the work. ${carols ? 'All the old carols, and one nobody knows.' : 'Old favourites, and one song nobody knows.'}\n\nThere are chairs at the front for anyone who would like one. Song sheets come in large print.` }, 74);
    add({ title: 'Who Built Demoford?', strap: 'The bricklayers, surveyors and chancers behind the High Street', kind: 'talks', art: 'houses', inks: 'sky', date: on(2, 0), start: '19:00', end: '20:15', room: 'chamber', capacity: 60, full: 500, conc: 350, access: ['captioned', 'loop'], vat: 'exempt', code: '4120',
      about: 'Local historian Owen Gethin has spent eight years reading other people’s invoices. He can now tell you who built your street, what it cost, and who never got paid.\n\nAn illustrated talk with live captions, then questions.' }, 31);
    add({ title: 'Print Your Street', strap: 'Cut, ink and print a lino picture of your own front door', kind: 'make', art: 'houses', inks: 'plum', date: on(3, 1), start: '18:00', end: '20:30', room: 'workshop', capacity: 12, max: 2, full: 2800, conc: 2200, age: '14 and over', code: '4130',
      about: 'Printmaker Imani Sallow teaches you to cut a lino block and pull six prints to take home. Bring a photo of a building you like.\n\nThe price includes everything you need. No drawing skill is expected.' }, 9);
    add({ ...tea, inks: 'scarlet', date: on(4, 1) }, 19);
    add({ title: 'Voices from the Mill', strap: 'Recordings from the last people to work there, played in the dark', kind: 'talks', art: 'waves', inks: 'green', date: on(4, 1), start: '18:30', end: '19:45', room: 'chamber', capacity: 60, free: true, access: ['captioned', 'loop', 'quiet'],
      about: 'In 1986 a schoolteacher took a tape recorder to the mill canteen. We have cleaned up the tapes. Come and listen to an hour of them, with the words on screen.\n\nSome of the people on the tapes will be in the room.' }, 26);
    add({ title: 'Silents with Live Piano', strap: 'A 1920s chase, a lost dog and a pianist who makes it up', kind: 'stage', art: 'beam', inks: 'plum', date: on(6, 1), start: '19:30', end: '21:15', room: 'assembly', capacity: 180, full: 900, conc: 700, access: ['captioned'],
      about: 'Three short silent films from the county archive, with Wes Thackray at the piano. He has not seen them either.\n\nAll the words are on screen.' }, 58);
    add({ title: 'The Demoford Silver Band', strap: 'Marches, film tunes and one hymn, loudly', kind: 'music', art: 'bells', inks: 'scarlet', date: on(0, 1), start: '15:00', end: '16:30', room: 'assembly', capacity: 180, full: 1000, conc: 800, under16: 400, access: ['loop'],
      about: 'Twenty-six players, aged 12 to 81, in their home hall. The band has rehearsed in the basement here since the roof of the old bandroom fell in.\n\nThere is one interval, with tea.' }, 93);
    add({ title: 'Saturday Night Ceilidh', strap: 'A caller, a fiddle band and no need to know the steps', kind: 'music', art: 'pinwheel', inks: 'gold', date: on(6, 2), start: '19:00', end: '22:00', room: 'assembly', capacity: 160, full: 1200, conc: 900, under16: 500, access: ['loop'],
      about: 'Every dance is taught before it starts, and nobody minds if you go the wrong way. Wear flat shoes.\n\nThere is seating all round the room, and the caller adapts every dance for wheelchair users.' }, 64);
    add({ title: 'Repair Café', series: 'repair', strap: 'Bring something broken. Leave with it working, or know why not', kind: 'make', art: 'nuts', inks: 'sky', date: on(6, 3), start: '10:00', end: '13:00', room: 'garden', capacity: 40, max: 2, free: true, access: ['quiet'],
      about: 'Volunteers with soldering irons, sewing machines and patience. Bring one thing you can carry: a lamp, a toaster, a coat, a bike wheel.\n\nBooking a place helps us plan the benches. Repairs are free, and there is a jar for donations.' }, 3);
    add({ ...tea, inks: 'green', date: on(4, 2) }, 8);
    const mic = add({ title: 'Garden Room Open Mic', strap: 'Five minutes each. Be kind', kind: 'stage', art: 'waves', inks: 'scarlet', date: on(5, 2), start: '19:30', end: '21:30', room: 'garden', capacity: 40, full: 300, code: '4110',
      about: 'Poems, songs, stories and one magic trick. Sign up on the door to perform.' }, 6);
    add({ title: 'Spring Makers’ Market', strap: 'Thirty stalls on three floors', kind: 'make', art: 'blocks', inks: 'scarlet', date: on(6, 7), start: '10:00', end: '16:00', room: 'entrance', capacity: 120, free: true, status: 'draft', about: '' });
    add({ ...tea, inks: 'sky', date: on(4, -1) }, 81);
    add({ title: 'Poems by Lamplight', strap: 'Six local poets and one lamp', kind: 'stage', art: 'lamp', inks: 'green', date: on(5, -1), start: '19:30', end: '21:00', room: 'chamber', capacity: 60, full: 700, conc: 500, about: 'Six poets, ten minutes each, and the Council Chamber lit by a single lamp.' }, 52);

    // A few things already under way, so staff have something real to look at.
    for (const b of db.bookings.filter((b, i) => i % 29 === 5 && b.eventId !== full.id && findEvent(db, b.eventId).date > today && b.total)) { b.status = 'cancelled'; pay(db, findEvent(db, b.eventId), b.ref, -b.total, Math.min(now - 18e5, b.at + 864e5)); }
    [2, 4, 1].forEach((qty, i) => db.waiting.push({ ref: newRef(db, 'WL', rnd), eventId: full.id, qty, ...person(), status: 'waiting', at: now - (30 - i * 7) * 36e5, until: null }));
    cancelEvent(db, mic.id, now);
    const sam = db.events.find(e => e.art === 'pinwheel'), lines = [{ id: 'full', label: 'Full price', pence: 1200, qty: 2 }, { id: 'conc', label: 'Concession', pence: 900, qty: 1 }];
    db.bookings.push({ ref: 'TH-DEMO42', eventId: sam.id, name: 'Sam Example', email: 'sam@example.com', phone: '', needs: '', lines, total: 3300, status: 'confirmed', at: now - 864e5, key: '', arrived: false });
    pay(db, sam, 'TH-DEMO42', 3300, now - 864e5);
    return db;
  };

  return { RuleError, KINDS, ACCESS, ROOMS, PRICES, VAT, ARTS, INKS, DAYS, MONTHS, uk, addDays, dow, isDate, day, time, money, pence, places, isShut, hours, openState, findEvent, findBooking, findWait, lookup, count, total, prices, sold, held, left, started, ended, isPublic, state, isEmail, code6, book, changeCost, change, cancelBooking, join, leave, ahead, sweep, blank, toForm, saveEvent, cancelEvent, arrive, sales, ledgerFor, split, csvCell, accountsCsv, seed };
})();
if (typeof module !== 'undefined') module.exports = Hall;
