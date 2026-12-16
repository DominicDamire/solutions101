/* The staff side: events and sales, the event form, and the door list. */
'use strict';
const main = $('#main');
const now = () => Date.now();
const short = iso => `${Hall.DAYS[Hall.dow(iso)].slice(0, 3)} ${+iso.slice(8)} ${Hall.MONTHS[+iso.slice(5, 7) - 1].slice(0, 3)}`;
const way = (...steps) => crumbs(['staff.html', 'Events'], ...steps);
const note = html`<p>In a real site, staff sign in here with their own account. This demo leaves that out.</p>`;
const gone = () => put(main, html`${way('Not found')}<div class="intro in solo"><h1>We can’t find that event</h1><p><a class="button" href="staff.html">Back to events</a></p></div>`);
const download = (db, ev) => {
  saveFile(`demoford-town-hall-sales-${ev ? ev.id + '-' : ''}${Hall.uk(now()).date}.csv`, Hall.accountsCsv(db, ev?.id));
  say('Accounts file downloaded');
};
const about = html`<p class="hint">One line for each payment or refund, in the column order Sage 50 uses for bank receipts. Other systems can match up the headings. It holds no names or email addresses.</p>`;

const pages = {
  async staff() {
    const draw = async () => {
      const db = await Store.read(), all = [...db.events].sort((a, b) => ((a.date || '9') + a.start).localeCompare((b.date || '9') + b.start));
      const past = all.filter(e => e.date && e.end && Hall.ended(e, now()) && e.status !== 'draft').reverse(), next = all.filter(e => !past.includes(e));
      const sum = list => list.reduce((a, e) => { const s = Hall.sales(db, e); a.sold += s.sold; a.taken += s.taken; a.refunded += s.refunded; return a; }, { sold: 0, taken: 0, refunded: 0 });
      const table = (id, name, list) => {
        const t = sum(list);
        return html`<div class="scroll" role="region" aria-labelledby="${id}" tabindex="0"><table class="data"><caption id="${id}">${name}</caption>
          <thead><tr><th scope="col">Event</th><th scope="col">Status</th><th scope="col" class="n">Sold</th><th scope="col" class="n">Waiting</th><th scope="col" class="n">Taken</th><th scope="col" class="n">Refunded</th><th scope="col">Actions</th></tr></thead>
          <tbody>${list.map(e => { const s = Hall.sales(db, e), st = Hall.state(db, e, now()); return html`<tr><th scope="row"><a href="${url('staff-event', { id: e.id })}">${e.title}</a><span>${e.date ? `${short(e.date)}${e.start ? ', ' + Hall.time(e.start) : ''}` : 'No date yet'}</span></th><td data-label="Status">${tag(st)}</td><td class="n" data-label="Sold">${s.sold} of ${e.capacity || 0}<progress max="${e.capacity || 1}" value="${s.sold}" aria-hidden="true"></progress></td><td class="n" data-label="Waiting">${s.waiting}</td><td class="n" data-label="Taken">${Hall.money(s.taken, true)}</td><td class="n" data-label="Refunded">${Hall.money(s.refunded, true)}</td>
            <td data-label="Actions"><a href="${url('staff-door', { id: e.id })}">Door list<span class="vh"> for ${e.title}, ${e.date ? short(e.date) : 'no date'}</span></a> <a href="${url('staff-event', { copy: e.id })}">Copy<span class="vh"> ${e.title}, ${e.date ? short(e.date) : 'no date'}</span></a></td></tr>`; })}</tbody>
          <tfoot><tr><th scope="row">Total</th><td></td><td class="n" data-label="Sold">${t.sold}</td><td></td><td class="n" data-label="Taken">${Hall.money(t.taken, true)}</td><td class="n" data-label="Refunded">${Hall.money(t.refunded, true)}</td><td></td></tr></tfoot></table></div>`;
      };
      const t = sum(all);
      put(main, html`<div class="intro in solo"><h1>Events and sales</h1>${note}
        <p class="actions"><a class="button" href="staff-event.html">Add an event</a><button type="button" class="button line" id="file">Download accounts file</button></p>${about}</div><div class="desk in">
        <p class="big" id="net">${Hall.money(t.taken, true)} taken, less ${Hall.money(t.refunded, true)} refunded, is <strong>${Hall.money(t.taken - t.refunded, true)}</strong>.</p>
        ${table('t-next', 'Coming up and drafts', next)}${past.length ? table('t-past', 'Finished', past) : ''}
        <p><button type="button" class="button line" id="restart">Put the demo back to the start</button></p></div>`);
      $('#restart').onclick = () => restart();
      $('#file').onclick = () => download(db);
    };
    await draw(); Store.watch(draw);
  },

  async 'staff-event'() {
    const db = await Store.read(), id = param('id'), src = id || param('copy'), from = src ? Hall.findEvent(db, src) : null;
    if (src && !from) return gone();
    const ev = from ? Hall.toForm(from) : Hall.blank();
    if (!id && from) Object.assign(ev, { id: '', date: '', status: 'draft', series: from.series || from.id });
    const live = ev.status === 'published', off = ev.status === 'cancelled', s = id ? Hall.sales(db, from) : null;
    const pounds = p => p == null ? '' : (p / 100).toFixed(2);
    const heading = id ? 'Edit event' : from ? 'Copy an event' : 'Add an event';
    document.title = `${id ? `${ev.title}: ` : ''}${heading} - Council staff`;
    put(main, html`${way(id ? ev.title : heading)}<div class="intro in solo"><div class="saved" id="done" tabindex="-1" hidden></div><h1>${heading}</h1>${note}
      ${off ? html`<p class="big">This event is cancelled and everyone has been refunded. <a href="${url('staff-event', { copy: id })}">Copy it</a> to run it again.</p>` : ''}
      ${s?.sold ? html`<p>${Hall.places(s.sold)} booked. If you change the date, time or room, tell the people on the <a href="${url('staff-door', { id })}">door list</a>.</p>` : ''}</div>
      <div class="edit in"><form novalidate id="event">
        <fieldset><legend>What it is</legend>
          ${field({ id: 'title', label: 'Title', value: ev.title, maxlength: 80 })}
          ${field({ id: 'strap', label: 'One line about it', value: ev.strap, maxlength: 140, optional: true })}
          ${field({ id: 'about', label: 'Description', hint: 'Leave an empty line to start a new paragraph.', value: ev.about, rows: 7, maxlength: 3000 })}
          ${field({ id: 'kind', label: 'Kind of event', list: Object.entries(Hall.KINDS), value: ev.kind })}
          ${field({ id: 'age', label: 'Who it’s for', hint: 'For example: 16 and over.', value: ev.age, maxlength: 60, optional: true })}</fieldset>
        <fieldset><legend>When and where</legend>
          ${field({ id: 'date', label: 'Date', type: 'date', value: ev.date })}
          <div class="pair">${field({ id: 'start', label: 'Starts', type: 'time', value: ev.start })}${field({ id: 'end', label: 'Ends', type: 'time', value: ev.end })}</div>
          ${field({ id: 'room', label: 'Room', list: Object.entries(Hall.ROOMS).map(([k, r]) => [k, `${r.name}, up to ${r.seats}`]), value: ev.room })}</fieldset>
        <fieldset><legend>Places and prices</legend>
          <div class="pair">${field({ id: 'capacity', label: 'Places', value: ev.capacity, inputmode: 'numeric' })}${field({ id: 'max', label: 'Most per booking', value: ev.max, inputmode: 'numeric' })}</div>
          ${tick({ id: 'free', label: 'This event is free', checked: ev.free })}
          <div id="priced"><div class="pair">${field({ id: 'full', label: 'Full price in pounds', value: pounds(ev.full), inputmode: 'decimal' })}${field({ id: 'conc', label: 'Concession', value: pounds(ev.conc), inputmode: 'decimal', optional: true })}${field({ id: 'under16', label: 'Under 16', value: pounds(ev.under16), inputmode: 'decimal', optional: true })}</div>
          ${tick({ id: 'companion', label: 'Offer a free essential companion ticket', checked: ev.companion })}
          <div class="pair">${field({ id: 'vat', label: 'VAT', list: Object.entries(Hall.VAT).map(([k, v]) => [k, v.label]), value: ev.vat })}${field({ id: 'code', label: 'Accounts code', value: ev.code, inputmode: 'numeric' })}</div></div></fieldset>
        <fieldset><legend>Access at this event</legend>${Object.entries(Hall.ACCESS).map(([k, t]) => tick({ id: 'a-' + k, name: 'access', value: k, label: t, checked: ev.access.includes(k) }))}</fieldset>
        <div data-field="status" class="actions">${off ? '' : html`<button class="button" value="published">${live ? 'Save changes' : 'Publish'}</button>${live ? '' : html`<button class="button line" value="draft">Save as a draft</button>`}`}${live && !Hall.started(from, now()) ? html`<button type="button" class="button line" id="cancel">Cancel this event</button>` : ''}</div></form>
      <section class="preview" aria-labelledby="pv"><h2 id="pv">Preview</h2><p class="hint">This changes as you type. Visitors see it once you publish. The picture comes from the room.</p><div id="preview"></div></section></div>`);

    const form = $('#event'), num = k => { const v = $('#' + k).value.trim(); return v === '' ? null : /^\d+$/.test(v) ? +v : NaN; }, cash = k => $('#' + k).value.trim() === '' ? null : Hall.pence($('#' + k).value) ?? NaN;
    const read = status => ({ ...ev, ...Object.fromEntries(['title', 'strap', 'about', 'kind', 'age', 'date', 'start', 'end', 'room', 'vat', 'code'].map(k => [k, $('#' + k).value])), capacity: num('capacity'), max: num('max'), free: $('#free').checked, full: cash('full'), conc: cash('conc'), under16: cash('under16'), companion: $('#companion').checked, access: $$('[name=access]:checked', form).map(x => x.value), status });
    const preview = () => {
      const e = read('published'), blank = { bookings: [], waiting: [], ledger: [] };
      for (const k of ['full', 'conc', 'under16', 'capacity']) if (Number.isNaN(e[k])) e[k] = null;
      $('#priced').hidden = e.free;
      const view = { ...e, id: 'preview', date: Hall.isDate(e.date) ? e.date : '', start: e.start, end: e.end || '23:59' };
      const ready = view.date && view.start && view.capacity;
      put($('#preview'), html`${roomPicture(view.room)}<ul class="rows listing">${eventRow(ready ? (id ? db : blank) : blank, ready ? { ...view, id: id || 'preview' } : { ...view, status: 'draft' }, now(), 'h3', false)}</ul><div class="pv-about">${paras(e.about)}</div>`);
    };
    let dirty = false;
    form.addEventListener('input', () => { dirty = true; preview(); });
    addEventListener('beforeunload', e => { if (dirty) e.preventDefault(); });
    form.onsubmit = async e => {
      e.preventDefault();
      const status = e.submitter?.value || (live ? 'published' : 'draft');
      const r = await Store.write(d => Hall.saveEvent(d, read(status), now()));
      if (Object.keys(r.errors).length) { if (r.errors.vat || r.errors.code || r.errors.full) $('#priced').hidden = false; return showErrors(form, r.errors); }
      dirty = false;
      location.href = url('staff-event', { id: r.event.id, saved: live ? 'changes' : status });
    };
    if ($('#cancel')) $('#cancel').onclick = async () => {
      const t = Hall.sales(await Store.read(), from);
      if (!await ask('Cancel this event?', `${t.sold ? `${Hall.places(t.sold)} booked. Everyone gets a full refund: ${Hall.money(t.taken - t.refunded)} (pretend).` : 'Nobody has booked yet.'} Visitors will see that it is cancelled. This can’t be undone.`, 'Cancel the event')) return;
      dirty = false;
      await Store.write(d => Hall.cancelEvent(d, id, now()));
      location.href = url('staff-event', { id, saved: 'cancelled' });
    };
    preview();
    if (id && param('saved')) {
      const text = { published: 'Published. Visitors can see it now.', draft: 'Draft saved. Visitors can’t see it.', changes: 'Changes saved. Visitors can see them now.', cancelled: 'Event cancelled and refunds made.' }[param('saved')] || 'Saved.';
      put($('#done'), html`<p>${text} ${ev.status === 'draft' ? '' : html`<a href="${url('event', { id })}">See it on the visitor side</a>`}</p>`);
      $('#done').hidden = false; $('#done').focus();
      history.replaceState(null, '', url('staff-event', { id }));
    }
  },

  async 'staff-door'() {
    const id = param('id');
    const draw = async () => {
      const db = await Store.read(), ev = Hall.findEvent(db, id);
      if (!ev) return gone();
      const s = Hall.sales(db, ev), list = db.bookings.filter(b => b.eventId === id && b.status === 'confirmed').sort((a, b) => a.name.split(' ').pop().localeCompare(b.name.split(' ').pop()) || a.name.localeCompare(b.name));
      const waits = db.waiting.filter(w => w.eventId === id && ['waiting', 'offered'].includes(w.status)), here = list.filter(b => b.arrived).reduce((a, b) => a + Hall.count(b.lines), 0);
      const types = {};
      for (const b of list) for (const l of b.lines) { const t = types[l.label] ||= { n: 0, p: 0 }; t.n += l.qty; t.p += l.qty * l.pence; }
      document.title = `Door list, ${ev.title} - Council staff`;
      put(main, html`${way([url('staff-event', { id }), ev.title], 'Door list')}<div class="intro in solo"><h1>Door list</h1><p class="big">${ev.title}. ${ev.date ? `${Hall.day(ev.date, true)}, ${ev.start ? Hall.time(ev.start) : ''}` : 'No date yet'}, ${Hall.ROOMS[ev.room].name}</p>
        <p class="actions"><button type="button" class="button" id="print">Print</button><a class="button line" href="${url('staff-event', { id })}">Edit event</a><button type="button" class="button line" id="file">Download accounts file</button></p>
        </div><div class="desk in"><dl class="info"><div><dt>Sold</dt><dd>${s.sold} of ${ev.capacity || 0}</dd></div><div><dt>Arrived</dt><dd id="here">${here}</dd></div><div><dt>Waiting list</dt><dd>${s.waiting}${s.held ? `, and ${s.held} kept` : ''}</dd></div><div><dt>Taken</dt><dd>${Hall.money(s.taken, true)}</dd></div><div><dt>Refunded</dt><dd>${Hall.money(s.refunded, true)}</dd></div></dl>
        ${list.length ? html`<div class="scroll" role="region" aria-labelledby="t-door" tabindex="0"><table class="data door"><caption id="t-door">Bookings by surname</caption><thead><tr><th scope="col">Arrived</th><th scope="col">Name</th><th scope="col">Tickets</th><th scope="col">Asked for</th><th scope="col">Reference</th></tr></thead>
          <tbody>${list.map(b => html`<tr><td data-label="Arrived"><input type="checkbox" data-ref="${b.ref}" aria-label="${b.name} has arrived"${b.arrived ? new Safe(' checked') : ''}></td><th scope="row">${b.name}</th><td data-label="Tickets">${b.lines.map(l => `${l.qty} × ${l.label.toLowerCase()}`).join(', ')}</td><td data-label="Asked for"${b.needs ? '' : new Safe(' class="nil"')}>${b.needs || '–'}</td><td data-label="Reference">${b.ref}</td></tr>`)}</tbody></table></div>
          <div class="scroll" role="region" aria-labelledby="t-types" tabindex="0"><table class="data small"><caption id="t-types">Tickets by type</caption><thead><tr><th scope="col">Ticket</th><th scope="col" class="n">Sold</th><th scope="col" class="n">Value</th></tr></thead><tbody>${Object.entries(types).map(([k, t]) => html`<tr><th scope="row">${k}</th><td class="n" data-label="Sold">${t.n}</td><td class="n" data-label="Value">${Hall.money(t.p, true)}</td></tr>`)}</tbody></table></div>` : html`<p>${ev.status === 'cancelled' ? 'This event is cancelled, so there is no door list.' : 'Nobody has booked yet.'}</p>`}
        ${waits.length ? html`<div class="scroll" role="region" aria-labelledby="t-wait" tabindex="0"><table class="data small"><caption id="t-wait">Waiting list, in order</caption><thead><tr><th scope="col">Name</th><th scope="col" class="n">Places</th><th scope="col">Status</th></tr></thead><tbody>${waits.map(w => html`<tr><th scope="row">${w.name}</th><td class="n" data-label="Places">${w.qty}</td><td data-label="Status">${w.status === 'offered' ? `Offered, kept until ${Hall.time(Hall.uk(w.until).time)} on ${short(Hall.uk(w.until).date)}` : 'Waiting'}</td></tr>`)}</tbody></table></div>` : ''}</div>`);
      $('#print').onclick = () => print();
      $('#file').onclick = () => download(db, ev);
    };
    main.addEventListener('change', async e => {
      const ref = e.target.dataset.ref;
      if (!ref) return;
      await Store.write(db => Hall.arrive(db, ref, e.target.checked));
    });
    await draw(); Store.watch(draw);
  },
};
pages[onPage]?.();
