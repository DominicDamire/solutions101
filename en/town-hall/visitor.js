/* The visitor side: home, what's on, an event, booking, and looking after a booking. */
'use strict';
const main = $('#main');
const now = () => Date.now();
const coming = db => db.events.filter(e => Hall.isPublic(e) && !Hall.ended(e, now())).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
const notFound = what => put(main, html`<div class="plain"><h1>We can’t find that ${what}</h1><p class="lead">It may have been removed, or the address may be wrong.</p><p><a class="button" href="whats-on.html">See what’s on</a></p></div>`);
const lineText = lines => lines.map(l => `${l.qty} × ${l.label.toLowerCase()}`).join(', ');
const whenText = ev => `${Hall.day(ev.date, true)}, ${Hall.time(ev.start)} to ${Hall.time(ev.end)}`;
const readQty = (form, types) => Object.fromEntries(types.map(t => [t.id, +$(`#q-${t.id}`, form).value]).filter(([, n]) => n));
const ticketRows = (types, qty, max) => html`<div class="tickets" data-field="qty">${types.map(t => html`<div class="ticket"><label for="q-${t.id}"><strong>${t.label}</strong> <span>${t.pence ? Hall.money(t.pence) : 'Free'}</span></label>${t.note ? html`<p class="hint" id="q-${t.id}-hint">${t.note}</p>` : ''}<select id="q-${t.id}" name="${t.id}"${t.note ? html` aria-describedby="q-${t.id}-hint"` : ''}>${opts(Array.from({ length: max + 1 }, (_, i) => [i, i]), qty[t.id] || 0)}</select></div>`)}</div>`;
// Ticket mistakes belong to the group, so point them at its first box.
const ticketErrors = (form, types, message, more) => {
  showErrors(form, { [`q-${types[0].id}`]: message }, more);
  $('.tickets', form).insertAdjacentHTML('afterbegin', part(html`<p class="error" id="q-${types[0].id}-error">${message}</p>`));
  const s = $(`#q-${types[0].id}`, form);
  s.setAttribute('aria-invalid', 'true'); s.setAttribute('aria-describedby', `q-${types[0].id}-error`);
};

// ponytail: three looks for the top of the first page, seen with ?look=a, b or c. When Damir has picked one, keep it and delete this switch and the other two.
const OUTSIDE = 'The red brick and pale stone town hall with its clock tower, across the market place on a winter afternoon';
const DANCE = 'The Assembly Room laid out for a tea dance, with tables round the floor and tall arched windows';
const outside = html`<picture><source media="(max-width: 700px)" srcset="photos/outside-tall.webp" width="1080" height="1920"><img src="photos/outside.webp" width="1920" height="1080" alt="${OUTSIDE}"></picture>`;
const wide = html`<img src="photos/outside.webp" width="1920" height="1080" alt="${OUTSIDE}">`;
const LOOKS = { a: outside, b: wide, c: html`${wide}<img src="photos/dance.webp" width="1440" height="1080" alt="${DANCE}">` };

const pages = {
  async index() {
    const look = Object.hasOwn(LOOKS, param('look')) ? param('look') : 'c';
    $('.hero').classList.add('look-' + look);
    put($('#photos'), LOOKS[look]);
    const draw = async () => {
      const db = await Store.read(), list = coming(db).filter(e => e.status === 'published'), seen = new Set();
      // Four different things, soonest first, so a weekly class doesn't fill the row.
      const four = list.filter(e => !seen.has(e.title) && seen.add(e.title)).slice(0, 4);
      put($('#next'), four.map(ev => html`<li><a href="${url('event', { id: ev.id })}"><span class="day">${Hall.DAYS[Hall.dow(ev.date)].slice(0, 3)} ${+ev.date.slice(8)} ${Hall.MONTHS[+ev.date.slice(5, 7) - 1].slice(0, 3)}</span> <strong>${ev.title}</strong></a><p>${ev.strap}</p><p>${Hall.time(ev.start)}, ${Hall.ROOMS[ev.room].name}</p>${tag(Hall.state(db, ev, now()))}</li>`));
    };
    const clock = () => {
      const { date, time } = Hall.uk(now()), h = +time.slice(0, 2);
      $('.hero').classList.toggle('night', h >= 17 || h < 7);
      const o = Hall.openState(now()).text;
      if ($('#open').textContent !== o) $('#open').textContent = o;
      $('#hours').innerHTML || put($('#hours'), hoursTable(date));
    };
    clock(); setInterval(clock, 20000);
    await draw(); Store.watch(draw);
  },

  visit() {
    const tick = () => { $('#open').textContent = Hall.openState(now()).text; put($('#hours'), hoursTable(Hall.uk(now()).date)); };
    tick(); setInterval(tick, 20000);
  },
  rooms() { put($('#rooms'), Object.values(Hall.ROOMS).map(r => html`<li><h2>${r.name}</h2><p>${r.about}</p><p class="facts">${r.where}. Up to ${r.seats} seats.</p></li>`)); },

  async 'whats-on'() {
    const form = $('#filters'), KEYS = ['kind', 'when', 'access', 'free', 'view', 'month'];
    const WHEN = ['week', 'weekend', 'month'];
    // Anything in the address that isn't a real choice counts as no choice.
    const state = () => {
      const s = Object.fromEntries(KEYS.map(k => [k, param(k)]));
      if (!Object.hasOwn(Hall.KINDS, s.kind)) s.kind = '';
      if (!Object.hasOwn(Hall.ACCESS, s.access)) s.access = '';
      if (!WHEN.includes(s.when)) s.when = '';
      return s;
    };
    let db = await Store.read();
    put($('#kinds'), [['', 'Everything'], ...Object.entries(Hall.KINDS)].map(([v, label]) => tick({ type: 'radio', id: 'kind-' + (v || 'all'), name: 'kind', value: v, label })));
    put($('#access'), opts([['', 'Any'], ...Object.entries(Hall.ACCESS)], ''));
    const match = s => {
      const today = Hall.uk(now()).date, sat = Hall.addDays(today, (6 - Hall.dow(today) + 7) % 7), weekend = Hall.dow(today) === 0 ? [today, today] : [sat, Hall.addDays(sat, 1)];
      const span = { week: [today, Hall.addDays(today, 6)], weekend, month: [today, Hall.addDays(today, 29)] }[s.when];
      return coming(db).filter(e => (!s.kind || e.kind === s.kind) && (!s.access || e.access.includes(s.access)) && (!s.free || e.free) && (!span || (e.date >= span[0] && e.date <= span[1])));
    };
    const go = (o, replace) => { const s = { ...state(), ...o }; history[replace ? 'replaceState' : 'pushState'](null, '', url('whats-on', s)); draw(true); };
    const draw = announce => {
      const s = state(), list = match(s), cal = s.view === 'calendar';
      for (const r of $$('[name=kind]', form)) r.checked = r.value === s.kind;
      $('#when').value = s.when; $('#access').value = s.access; $('#free').checked = !!s.free;
      put($('#views'), [['', 'List'], ['calendar', 'Calendar']].map(([v, t]) => html`<li><a href="${url('whats-on', { ...s, view: v, month: '' })}" data-view="${v}"${(v === 'calendar') === cal ? new Safe(' aria-current="true"') : ''}>${t}</a></li>`));
      const months = [...new Set(list.map(e => e.date.slice(0, 7)))], month = /^\d{4}-(0[1-9]|1[0-2])$/.test(s.month) ? s.month : months[0] || Hall.uk(now()).date.slice(0, 7);
      const shown = cal ? list.filter(e => e.date.startsWith(month)) : list, name = `${Hall.MONTHS[+month.slice(5) - 1]} ${month.slice(0, 4)}`;
      const text = `${shown.length} ${shown.length === 1 ? 'event' : 'events'}${cal ? ' in ' + name : ''}`;
      $('#count').textContent = text;
      if (announce) say(text);
      if (!list.length) put($('#results'), html`<div class="empty"><h2>Nothing matches</h2><p>Try a different date or kind of event.</p><button type="button" class="button" id="clear">Show everything</button></div>`);
      else if (cal) put($('#results'), calendar(shown, month, name, s));
      else put($('#results'), html`<ol class="rows">${list.map(e => eventRow(db, e, now(), 'h2'))}</ol>`);
    };
    const calendar = (list, month, name, s) => {
      const first = month + '-01', start = Hall.addDays(first, -((Hall.dow(first) + 6) % 7)), today = Hall.uk(now()).date, weeks = [];
      // Weeks that have gone are left out, so this month starts with this week.
      for (let d = start; d.slice(0, 7) <= month; d = Hall.addDays(d, 7)) if (!month.startsWith(today.slice(0, 7)) || Hall.addDays(d, 6) >= today) weeks.push(Array.from({ length: 7 }, (_, i) => Hall.addDays(d, i)));
      const step = n => { const [y, m] = month.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); };
      const nav = (n, t) => html`<a href="${url('whats-on', { ...s, month: step(n) })}" data-month="${step(n)}"><span class="vh">${t} month, </span>${Hall.MONTHS[+step(n).slice(5) - 1]}</a>`;
      return html`<h2 id="month" class="vh">${name}</h2><div class="month">${nav(-1, 'Previous')}${nav(1, 'Next')}</div>
        <table class="cal" aria-labelledby="month"><thead><tr>${[1, 2, 3, 4, 5, 6, 0].map(d => html`<th scope="col"><abbr title="${Hall.DAYS[d]}">${Hall.DAYS[d].slice(0, 3)}</abbr></th>`)}</tr></thead>
        <tbody>${weeks.map(w => html`<tr>${w.map(d => {
        const on = list.filter(e => e.date === d);
        return d.startsWith(month) ? html`<td class="${on.length ? 'has' : ''}${d === today ? ' today' : ''}"><p class="date"><span class="short">${+d.slice(8)}</span><span class="long">${Hall.day(d)}</span>${d === today ? ' today' : ''}</p>${on.length ? html`<ul>${on.map(e => { const st = Hall.state(db, e, now()); return html`<li><a class="ink-${e.inks}" href="${url('event', { id: e.id })}"><span>${Hall.time(e.start)}</span> ${e.title}${st.id === 'open' ? '' : html` <em>${st.text}</em>`}</a></li>`; })}</ul>` : ''}</td>` : html`<td class="out"></td>`;
      })}</tr>`)}</tbody></table>${list.length ? '' : html`<p class="lead">Nothing this month. Try the next one, or the list.</p>`}`;
    };
    form.addEventListener('change', () => go({ kind: $('[name=kind]:checked', form).value, when: $('#when').value, access: $('#access').value, free: $('#free').checked ? '1' : '', month: '' }));
    form.addEventListener('submit', e => e.preventDefault());
    // On a phone the filters fold away so the events come first. With more room they are always open.
    const roomy = matchMedia('(min-width: 701px)'), fold = () => { const s = state(); $('#fold').open = roomy.matches || !!(s.kind || s.when || s.access || s.free); };
    roomy.addEventListener('change', fold); fold();
    document.addEventListener('click', e => {
      const a = e.target.closest('[data-view],[data-month],#clear');
      if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      if (a.id === 'clear') { go({ kind: '', when: '', access: '', free: '', month: '' }); focusOn($('#count')); }
      else if ('view' in a.dataset) { go({ view: a.dataset.view, month: '' }); $(`[data-view="${a.dataset.view}"]`).focus(); }
      else { const forward = a.dataset.month > ($('[data-month]').dataset.month); go({ month: a.dataset.month }); $$('[data-month]')[forward ? 1 : 0]?.focus(); }
    });
    addEventListener('popstate', () => draw(true));
    Store.watch(async () => { db = await Store.read(); draw(); });
    draw();
  },

  async event() {
    const draw = async () => {
      const db = await Store.read(), ev = Hall.findEvent(db, param('id'));
      if (!ev || !Hall.isPublic(ev)) return notFound('event');
      document.title = `${ev.title}, ${Hall.day(ev.date)} - Demoford Town Hall`;
      const s = Hall.state(db, ev, now()), n = Hall.left(db, ev), room = Hall.ROOMS[ev.room], link = url('book', { id: ev.id });
      const others = coming(db).filter(e => ev.series && e.series === ev.series && e.id !== ev.id && e.status === 'published');
      const action = s.id === 'cancelled' ? html`<p class="lead">This event is cancelled. Everyone who booked has been refunded.</p><a class="button" href="whats-on.html">See what else is on</a>`
        : s.id === 'past' ? html`<p class="lead">Booking has closed for this event.</p><a class="button" href="whats-on.html">See what’s coming up</a>`
          : s.id === 'full' ? html`<p class="lead">Every place is taken. If someone cancels, we offer their place to the waiting list.</p><a class="button" href="${link}&amp;list=1">Join the waiting list</a>`
            : html`<a class="button big" href="${link}">${ev.free ? 'Book a free place' : 'Book tickets'}</a>`;
      const HELP = { relaxed: 'Lights stay half up, sound is softer, and you can move about or leave at any time.', bsl: 'An interpreter signs the whole event in British Sign Language.', captioned: 'The words appear on a screen as they are spoken or sung.', loop: 'Switch your hearing aid to T. Ask at the desk for a neck loop.', quiet: 'There is a quiet room close by if you need a break.' };
      put(main, html`<article class="event"><div class="sheet">${Art.poster(ev)}</div><div class="body">
        <p class="crumb"><a href="whats-on.html">What’s on</a></p><h1>${ev.title}</h1><p class="lead">${ev.strap}</p>
        <dl class="info"><div><dt>When</dt><dd>${Hall.day(ev.date, true)}<br>${Hall.time(ev.start)} to ${Hall.time(ev.end)}</dd></div><div><dt>Where</dt><dd>${room.name}<br>${room.where}</dd></div><div><dt>Places</dt><dd>${s.id === 'open' ? `${n} of ${ev.capacity} left` : tag(s)}</dd></div>${ev.age ? html`<div><dt>Who for</dt><dd>${ev.age}</dd></div>` : ''}</dl>
        <div class="act">${action}</div>
        ${ev.free ? html`<h2>Price</h2><p>Free, but please book so we know how many chairs to put out.</p>` : html`<h2>Prices</h2><table class="prices"><caption class="vh">Ticket prices</caption><thead class="vh"><tr><th scope="col">Ticket</th><th scope="col">Price</th></tr></thead><tbody>${Hall.prices(ev).map(p => html`<tr><th scope="row">${p.label}${p.note ? html`<span>${p.note}</span>` : ''}</th><td>${p.pence ? Hall.money(p.pence) : 'Free'}</td></tr>`)}</tbody></table><p>There is no booking fee. You can cancel for a full refund until the event starts.</p>`}
        <h2>About this event</h2>${paras(ev.about)}
        <h2>Access</h2><p>You can reach the ${room.name} without using steps.</p>${ev.access.length ? html`<ul class="ticks">${ev.access.map(a => html`<li><strong>${Hall.ACCESS[a]}.</strong> ${HELP[a]}</li>`)}</ul>` : ''}<p><a href="visit.html#access">More about access at the hall</a></p>
        ${others.length ? html`<h2>Other dates</h2><ul class="links">${others.map(e => html`<li><a href="${url('event', { id: e.id })}">${Hall.day(e.date)}, ${Hall.time(e.start)}</a> ${tag(Hall.state(db, e, now()))}</li>`)}</ul>` : ''}</div></article>`);
    };
    await draw(); Store.watch(draw);
  },

  // Tickets, then details, then a check. What has been typed is kept for this window, so Back and refresh lose nothing.
  async book() {
    let db = await Store.read();
    const id = param('id'), offer = param('offer'), ev = Hall.findEvent(db, id);
    if (!ev || !Hall.isPublic(ev)) return notFound('event');
    const key = 'book:' + id + offer, wait = offer ? Hall.findWait(db, offer) : null;
    let draft = JSON.parse(sessionStorage.getItem(key) || 'null') || { qty: {}, name: wait?.name || '', email: wait?.email || '', phone: '', needs: '', key: crypto.randomUUID() };
    const keep = o => { Object.assign(draft, o); sessionStorage.setItem(key, JSON.stringify(draft)); };
    const back = html`<p class="crumb"><a href="${url('event', { id })}">${ev.title}</a></p>`, when = html`<p class="lead">${whenText(ev)}</p>`;
    const s = Hall.state(db, ev, now());
    if (['past', 'cancelled'].includes(s.id)) return put(main, html`<div class="plain">${back}<h1>Booking is closed</h1>${when}<p>${s.id === 'cancelled' ? 'This event has been cancelled.' : 'This event has already started.'}</p><p><a class="button" href="whats-on.html">See what’s on</a></p></div>`);

    const listForm = (qty, message) => {
      document.title = `Join the waiting list, ${ev.title} - Demoford Town Hall`;
      put(main, html`<form class="plain" novalidate>${back}<h1>Join the waiting list</h1>${when}
        <p>If places come free, we offer them to the first person on the list whose group fits. They are kept for you for 24 hours. Joining costs nothing.</p>
        ${field({ id: 'w-qty', label: 'How many places do you want?', list: Array.from({ length: ev.max }, (_, i) => [i + 1, i + 1]), value: qty || 1 })}
        ${field({ id: 'w-name', label: 'Full name', value: draft.name, autocomplete: 'name' })}
        ${field({ id: 'w-email', label: 'Email address', hint: 'A real site would write to you here. This demo sends nothing.', type: 'email', value: draft.email, autocomplete: 'email' })}
        <button class="button">Join the waiting list</button></form>`);
      const form = $('form', main);
      if (message) say(message);
      form.onsubmit = async e => {
        e.preventDefault();
        const name = $('#w-name').value.trim(), email = $('#w-email').value.trim(), errors = {};
        keep({ name, email });
        if (!name) errors['w-name'] = 'Enter your full name';
        if (!Hall.isEmail(email)) errors['w-email'] = 'Enter an email address, like name@example.com';
        if (Object.keys(errors).length) return showErrors(form, errors);
        try {
          const w = await Store.write(d => Hall.join(d, { eventId: id, qty: +$('#w-qty').value, name, email }, now()));
          sessionStorage.removeItem(key);
          location.href = url('booking', { ref: w.ref, new: 1 });
        } catch (x) {
          showErrors(form, { [{ already: 'w-email', qty: 'w-qty', max: 'w-qty', space: 'w-qty' }[x.code] || 'w-name']: x.message }, x.code === 'space' ? html`<p><a href="${url('book', { id })}">Book these places now</a></p>` : '');
        }
      };
      focusOn($('h1'));
    };
    if (offer && (!wait || wait.status !== 'offered')) return put(main, html`<div class="plain">${back}<h1>These places are no longer being kept</h1>${when}<p>The offer has run out or has already been used.</p><p><a class="button" href="${url('event', { id })}">Back to the event</a></p></div>`);
    if (param('list') || (s.id === 'full' && !offer)) return listForm(param('qty'));

    const types = Hall.prices(ev), free = () => Hall.left(db, ev) + (wait ? wait.qty : 0), sum = q => types.reduce((a, t) => a + t.pence * (q[t.id] || 0), 0), parties = q => Object.values(q).reduce((a, n) => a + n, 0);
    const check = q => {
      const n = parties(q), c = q.companion || 0;
      return !n ? 'Choose at least one ticket' : c > n - c ? 'Each companion ticket needs another ticket with it' : n > ev.max ? `You can book up to ${ev.max} tickets at once` : n > free() ? `Only ${Hall.places(free())} left` : '';
    };
    const waitLink = q => parties(q) > free() && parties(q) <= ev.max ? html`<p><a href="${url('book', { id, list: 1, qty: parties(q) })}">Join the waiting list for ${parties(q)} places</a></p>` : '';
    const trail = at => html`<ol class="trail">${['Tickets', 'Your details', ev.free ? 'Check' : 'Check and pay'].map((t, i) => html`<li${i === at ? new Safe(' aria-current="step"') : ''}>${i < at ? html`<a href="${['#tickets', '#details'][i]}">${t}</a>` : t}</li>`)}</ol>`;
    const steps = {
      tickets(error) {
        put(main, html`<form class="plain" novalidate>${back}${trail(0)}<h1>${ev.free ? 'How many places?' : 'Choose tickets'}</h1>${when}
          <p>${offer ? `We are keeping ${Hall.places(wait.qty)} for you.` : `${Hall.places(free())} left.`} You can book up to ${ev.max} at once. There is no time limit on this form, but places aren’t yours until you confirm.</p>
          ${ticketRows(types, draft.qty, ev.max)}<p class="total">Total <output id="total"></output></p><button class="button">Continue</button></form>`);
        const form = $('form', main), add = () => { const q = readQty(form, types); $('#total').textContent = parties(q) ? `${Hall.money(sum(q))} for ${parties(q)} ${parties(q) === 1 ? 'ticket' : 'tickets'}` : Hall.money(0); };
        add(); form.onchange = add;
        form.onsubmit = e => {
          e.preventDefault();
          const q = readQty(form, types), bad = check(q);
          keep({ qty: q });
          bad ? ticketErrors(form, types, bad, waitLink(q)) : location.hash = '#details';
        };
        if (error) ticketErrors(form, types, error, waitLink(draft.qty));
      },
      details() {
        put(main, html`<form class="plain" novalidate>${back}${trail(1)}<h1>Your details</h1>
          ${field({ id: 'name', label: 'Full name', value: draft.name, autocomplete: 'name' })}
          ${field({ id: 'email', label: 'Email address', hint: 'You need this to change or cancel. This demo sends no email, so any address will do.', type: 'email', value: draft.email, autocomplete: 'email' })}
          ${field({ id: 'phone', label: 'Phone number', hint: 'Only used if the event changes on the day.', type: 'tel', value: draft.phone, autocomplete: 'tel', optional: true })}
          ${field({ id: 'needs', label: 'Anything we can do to make your visit easier?', hint: 'For example a wheelchair space, a seat near the front, or coming in early. The team on the door will see this.', value: draft.needs, rows: 3, maxlength: 500, optional: true })}
          <button class="button">Continue</button></form>`);
        const form = $('form', main);
        form.oninput = () => keep({ name: $('#name').value, email: $('#email').value, phone: $('#phone').value, needs: $('#needs').value });
        form.onsubmit = e => {
          e.preventDefault();
          const errors = {};
          if (!draft.name.trim()) errors.name = 'Enter your full name';
          if (!Hall.isEmail(draft.email.trim())) errors.email = 'Enter an email address, like name@example.com';
          if (draft.phone.trim() && !/^[+\d][\d\s()-]{6,}$/.test(draft.phone.trim())) errors.phone = 'Enter a phone number, like 01632 960150';
          Object.keys(errors).length ? showErrors(form, errors) : location.hash = '#check';
        };
      },
      check() {
        const cost = sum(draft.qty), lines = types.filter(t => draft.qty[t.id]);
        put(main, html`<form class="plain" novalidate>${back}${trail(2)}<h1>${cost ? 'Check and pay' : 'Check and confirm'}</h1>
          <dl class="summary"><div><dt>Event</dt><dd>${ev.title}<br>${whenText(ev)}</dd></div>
          <div><dt>Tickets</dt><dd>${lines.map(t => html`${draft.qty[t.id]} × ${t.label}, ${t.pence ? Hall.money(t.pence * draft.qty[t.id]) : 'free'}<br>`)}<a href="#tickets">Change<span class="vh"> tickets</span></a></dd></div>
          <div><dt>Your details</dt><dd>${draft.name}<br>${draft.email}${draft.phone ? html`<br>${draft.phone}` : ''}${draft.needs ? html`<br>${draft.needs}` : ''}<br><a href="#details">Change<span class="vh"> your details</span></a></dd></div>
          <div><dt>Total</dt><dd><strong>${Hall.money(cost)}</strong></dd></div></dl>
          ${cost ? html`<div class="pretend"><h2>This payment is pretend</h2><p>A real site would hand over to a payment company here. This demo has no card form and takes no money.</p></div>` : ''}
          <button class="button big">${cost ? `Pretend to pay ${Hall.money(cost)}` : 'Confirm booking'}</button></form>`);
        const form = $('form', main);
        let busy = false;
        form.onsubmit = async e => {
          e.preventDefault();
          if (busy) return;
          busy = true;
          try {
            const b = await Store.write(d => Hall.book(d, { eventId: id, ...draft, offer, expected: cost }, now()));
            sessionStorage.removeItem(key);
            location.replace(url('booking', { ref: b.ref, new: 1 }));
          } catch (x) {
            busy = false;
            db = await Store.read();
            const n = free();
            showErrors(form, { none: `${x.message}. Nothing has been charged, and your details are still here.` },
              x.code === 'full' ? html`<p>${n ? html`<a href="#tickets">Choose fewer tickets</a> or ` : ''}<a href="${url('book', { id, list: 1, qty: parties(draft.qty) })}">join the waiting list for ${Hall.places(parties(draft.qty))}</a></p>`
                : x.code === 'price' ? html`<p><a href="${location.pathname.split('/').pop()}${location.search}">Start again with the new price</a></p>` : html`<p><a href="${url('event', { id })}">Back to the event</a></p>`);
          }
        };
      },
    };
    const show = first => {
      let step = location.hash.slice(1) || 'tickets', bad = '';
      if (!(step in steps)) { if (!first) return; step = 'tickets'; } // the skip link also changes the address
      if (step !== 'tickets' && (bad = check(draft.qty))) step = 'tickets';
      if (step === 'check' && (!draft.name.trim() || !Hall.isEmail(draft.email.trim()))) step = 'details';
      steps[step](parties(draft.qty) ? bad : '');
      document.title = `${$('h1').textContent}, ${ev.title} - Demoford Town Hall`;
      if (!first && !$('.problem')) { scrollTo(0, 0); focusOn($('h1')); }
    };
    addEventListener('hashchange', () => show());
    Store.watch(async () => { db = await Store.read(); });
    show(true);
  },

  // A real site would put a signed link in the email. Here the reference is enough to open the page.
  async booking() {
    const ref = param('ref');
    if (!ref) {
      const form = $('#find');
      form.onsubmit = async e => {
        e.preventDefault();
        const r = $('#ref').value.trim(), email = $('#email').value.trim(), errors = {};
        if (!r) errors.ref = 'Enter your booking reference, like TH-ABC234';
        if (!Hall.isEmail(email)) errors.email = 'Enter the email address you booked with';
        if (!Object.keys(errors).length) {
          const x = Hall.lookup(await Store.read(), r, email);
          if (x) return void (location.href = url('booking', { ref: x.ref }));
          errors.ref = 'We can’t find a booking with that reference and email address';
        }
        showErrors(form, errors);
      };
      return;
    }
    const draw = async (message, focus) => {
      const db = await Store.read(), w = Hall.findWait(db, ref), b = Hall.findBooking(db, ref), x = b || w;
      if (!x) return notFound('booking');
      const ev = Hall.findEvent(db, x.eventId), fresh = param('new') && !message, live = !Hall.started(ev, now());
      const done = message ? html`<div class="done" tabindex="-1" id="done"><p>${message}</p></div>` : '';
      const event = html`<div><dt>Event</dt><dd><a href="${url('event', { id: ev.id })}">${ev.title}</a><br>${whenText(ev)}<br>${Hall.ROOMS[ev.room].name}</dd></div>`;
      if (w) {
        const n = Hall.ahead(db, w), open = ['waiting', 'offered'].includes(w.status);
        const head = { waiting: 'You’re on the waiting list', offered: 'Good news: places have come free', booked: 'You’ve booked these places', left: 'You’ve left the waiting list', expired: 'This offer has run out', closed: 'This event was cancelled' }[w.status];
        put(main, html`<div class="plain">${done}<h1>${head}</h1><p class="ref">${w.ref}</p><dl class="summary">${event}<div><dt>Places wanted</dt><dd>${w.qty}</dd></div>
          ${w.status === 'waiting' ? html`<div><dt>Your turn</dt><dd>${n ? `${n} ${n === 1 ? 'group is' : 'groups are'} ahead of you` : 'You are first in line'}</dd></div>` : ''}${w.status === 'offered' ? html`<div><dt>Kept until</dt><dd>${Hall.time(Hall.uk(w.until).time)} on ${Hall.day(Hall.uk(w.until).date)}</dd></div>` : ''}</dl>
          ${w.status === 'waiting' ? html`<p>Keep this reference. In this demo no email is sent, so come back to this page to see if places have come free.</p>` : ''}
          <p class="actions">${w.status === 'offered' ? html`<a class="button" href="${url('book', { id: ev.id, offer: w.ref })}">Book these places</a>` : ''}${open ? html`<button type="button" class="button plain" id="leave">Leave the waiting list</button>` : html`<a class="button" href="whats-on.html">See what’s on</a>`}</p></div>`);
        if ($('#leave')) $('#leave').onclick = async () => { if (await ask('Leave the waiting list?', 'You will lose your place in line.', 'Leave the list')) { await Store.write(d => Hall.leave(d, ref, now())); draw('You’ve left the list.', true); } };
      } else {
        const off = b.status === 'cancelled', types = [...b.lines, ...Hall.prices(ev)].filter((t, i, a) => a.findIndex(y => y.id === t.id) === i).map(t => ({ ...Hall.PRICES[t.id], ...t })), qty = Object.fromEntries(b.lines.map(l => [l.id, l.qty]));
        put(main, html`<div class="plain">${done}<h1>${off ? 'This booking is cancelled' : fresh ? 'You’re booked' : 'Your booking'}</h1><p class="ref">${b.ref}</p>
          ${fresh && !off ? html`<p class="lead">Keep this reference. Give your name at the door.</p>` : ''}
          <dl class="summary">${event}<div><dt>Name</dt><dd>${b.name}<br>${b.email}</dd></div><div><dt>Tickets</dt><dd>${lineText(b.lines)}</dd></div><div><dt>${off ? 'Refunded' : 'Paid'}</dt><dd>${b.total ? html`${Hall.money(b.total)} (pretend)` : 'Nothing, it’s free'}</dd></div>${b.needs ? html`<div><dt>You asked for</dt><dd>${b.needs}</dd></div>` : ''}</dl>
          ${off ? html`<p>${b.byHall ? 'We had to cancel this event. We’re sorry.' : ''}</p><p><a class="button" href="whats-on.html">See what’s on</a></p>`
        : !live ? html`<p>This event has started, so the booking can’t be changed.</p>`
          : html`<form id="change" novalidate><h2>Change this booking</h2><p>${Hall.places(Hall.left(db, ev))} left besides yours. You can book up to ${ev.max}.</p>${ticketRows(types, qty, Math.max(ev.max, Hall.count(b.lines)))}<p class="total">Difference <output id="diff">None</output></p><button class="button">Change booking</button></form>
            <h2>Cancel this booking</h2><p>${b.total ? `You will get ${Hall.money(b.total)} back.` : 'This frees your place for someone else.'} This can’t be undone.</p><button type="button" class="button plain" id="cancel">Cancel booking</button>`}</div>`);
        const form = $('#change');
        if (form) {
          const price = q => types.reduce((a, t) => a + t.pence * (q[t.id] || 0), 0), diff = () => price(readQty(form, types)) - b.total;
          form.onchange = () => { const d = diff(); $('#diff').textContent = d ? `${Hall.money(Math.abs(d))} ${d > 0 ? 'to pay' : 'to refund'}` : 'None'; };
          form.onsubmit = async e => {
            e.preventDefault();
            const q = readQty(form, types), d = diff();
            if (types.every(t => (q[t.id] || 0) === (qty[t.id] || 0))) return ticketErrors(form, types, 'Choose a different number of tickets first');
            try {
              await Store.write(y => Hall.change(y, { ref, qty: q, expected: d }, now()));
              draw(`Booking changed. ${d ? `${Hall.money(Math.abs(d))} ${d > 0 ? 'paid' : 'refunded'}, pretend.` : 'There is nothing to pay.'}`, true);
            } catch (y) { ticketErrors(form, types, y.message + '. Nothing has changed'); }
          };
          $('#cancel').onclick = async () => {
            if (!await ask('Cancel this booking?', `${ev.title}, ${Hall.day(ev.date)}. ${b.total ? `${Hall.money(b.total)} goes back to you (pretend).` : ''} This can’t be undone.`, 'Cancel booking')) return;
            try { await Store.write(y => Hall.cancelBooking(y, ref, now())); draw('Your places have gone back on sale, or to the waiting list.', true); } catch (y) { draw(y.message, true); }
          };
        }
      }
      document.title = `${$('h1').textContent} - Demoford Town Hall`;
      if (focus) $('#done').focus();
    };
    await draw();
    Store.watch(() => { if (!$('#ask')?.open && !$('#done') && (document.hidden || /^wl/i.test(ref))) draw(); });
  },
};

const hoursTable = today => {
  const rows = [['Monday', 'Closed', 1], ['Tuesday to Saturday', '10am to 5pm', 2, 3, 4, 5, 6], ['Sunday', '11am to 4pm', 0]];
  return html`<table class="hours"><caption class="vh">Opening times</caption><tbody>${rows.map(([d, t, ...n]) => html`<tr><th scope="row">${d}${n.includes(Hall.dow(today)) ? html` <em>today</em>` : ''}</th><td>${n.includes(Hall.dow(today)) && Hall.isShut(today) ? 'Closed today' : t}</td></tr>`)}</tbody></table>`;
};
pages[page]?.();
