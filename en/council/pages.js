/* Council pages. Each runs only on its own page, named by data-page on <body>. */
'use strict';

const link = (title, text, cls = '') => html`<a href="${C.toPage(title)}"${cls ? new Safe(` class="${cls}"`) : ''}>${text}</a>`;
const servicesIndex = () => C.SERVICES.map(s => html`<li><h3><a href="${s.href}">${s.title}</a></h3><p>${s.jobs.map(j => html`<a href="${j.href}">${j.label}</a>`)}</p></li>`);
const full = iso => nb(Hall.day(iso));
// A repair in somebody's own street doesn't need the street's name again.
const placeIn = (r, street) => r.place === street ? '' : r.place.startsWith(street + ', ') ? ' ' + r.place.slice(street.length + 2) : ', ' + r.place[0].toLowerCase() + r.place.slice(1);
const binText = (c, now) => html`${c.date === now ? 'That’s today. ' : c.date === Hall.addDays(now, 1) ? 'That’s tomorrow. ' : ''}${C.WASTE[c.what].text}.`;
const moved = c => c.date === c.usual ? full(c.date) : html`${full(c.date)}, not ${nb(Hall.DAYS[Hall.dow(c.usual)] + ' ' + +c.usual.slice(8))}`;
const printButton = html`<button type="button" class="textlink" data-print>Print these dates</button>`;
document.addEventListener('click', e => { if (e.target.closest('[data-print]')) print(); });

// The green part about bins: the Christmas table in December, this street's next dates for the rest of the year.
const binTable = (street, now) => {
  const x = C.christmas(now);
  if (!x) return html`<h2 id="bins-h">Bin days for ${street.name}</h2><table class="dates"><thead><tr><th scope="col">We’ll come on</th><th scope="col">Put out by 7am</th></tr></thead><tbody>${
    C.collections(street, now, 6).map(c => html`<tr><th scope="row">${moved(c)}</th><td>${C.WASTE[c.what].name}</td></tr>`)}</tbody></table><p>${printButton}</p>`;
  const d = iso => nb(`${Hall.DAYS[Hall.dow(iso)].slice(0, 3)} ${C.short(iso)}`);
  return html`<h2 id="bins-h">Bin days change over Christmas</h2><table class="dates"><thead><tr><th scope="col">If your day is</th><th scope="col">We’ll come on</th></tr></thead><tbody>${
    x.rows.map(r => { const mine = Hall.dow(r.usual) === street.day; return html`<tr${mine ? new Safe(' class="mine"') : ''}><th scope="row">${d(r.usual)}${mine ? html`<small>${street.name}’s day</small>` : ''}</th><td>${d(r.date)}</td></tr>`; })}</tbody></table><p>Days go back to normal on ${full(x.back)}. ${printButton}</p>`;
};

const PAGE = {
  home() {
    const now = today(), mini = makeMap($('.map.mini'), { label: false }), pc = $('#pc');
    put($('.index'), servicesIndex());

    const x = C.christmas(now);
    if (x) $('#main').insertAdjacentHTML('afterbegin', part(html`<p class="notice in"><strong>Bin days change over Christmas,</strong> from ${full(x.rows[0].usual)}. <a href="#bins">See the new days</a></p>`));

    const streetParts = async () => {
      const s = My.get(), [next, then] = C.collections(s, now, 2), works = C.roadworks(s, now), [a, b] = C.WARDS[s.ward];
      put($('#street-h'), plate(s.name, s.postcode));
      put($('#try'), html`Demoford is invented, so try ${tryThese(s)}.`);
      pc.value = s.postcode;
      mini.show(s);
      put($('#bins > div'), binTable(s, now));
      put($('#who'), html`<b>${a}</b> and <b>${b}</b> speak for ${s.ward} ward, which includes ${s.name}. Meet them on ${full(C.surgery(now))}, 10am to noon, at the library.`);
      put($('#write'), html`${link('Write to a councillor', `Write to ${a.split(' ')[0]}`)} &nbsp; ${link('Write to a councillor', `Write to ${b.split(' ')[0]}`)}`);
      const rows = reports => html`<div class="now"><dt>Next bin day</dt><dd><strong>${moved(next)}</strong>${binText(next, now)} Put it out by 7am.</dd></div>
        <div><dt>After that</dt><dd><strong>${moved(then)}</strong>${C.WASTE[then.what].text}.</dd></div>
        <div><dt>Roadworks</dt><dd><strong>${works ? nb(works.title) : 'None planned'}</strong>${works ? works.text : `Nothing is being dug up in ${s.name}.`}</dd></div>
        <div><dt>Reported</dt><dd>${reports}</dd></div>
        <div><dt>Councillors</dt><dd><strong>${a} and ${b}</strong>${s.ward} ward. <a href="#council">Contact them</a></dd></div>`;
      put($('.answers'), rows(html`<strong>Looking</strong>`));
      const list = C.forStreet(await Store.read(), s.name, now).slice(0, 3);
      if (My.get() !== s) return;
      put($('.answers'), rows(html`${list.length ? list.map(r => html`<strong><a href="${problemUrl(r)}">${C.title(r)}${placeIn(r, s.name)}</a></strong><span class="line">${nb(C.stateText(r, now))}.</span>`) : html`<strong>Nothing at the moment</strong>`} <a href="report.html">${list.length ? 'Report another' : 'Report a problem'}</a>`));
    };
    const show = street => {
      My.set(street); fieldError(pc, ''); streetParts(); say(`Now showing ${street.name}`);
      // On a phone the postcode box is below the answers, so go up to the new sign.
      const sign = $('#street-h');
      if (sign.getBoundingClientRect().top < 0) { sign.scrollIntoView(); sign.focus({ preventScroll: true }); }
    };
    $('#street-form').addEventListener('submit', e => {
      e.preventDefault();
      const r = C.postcode(pc.value);
      if (r.street) show(r.street); else fieldError(pc, r.message, r.code === 'unknown' ? html`<span class="more">Check it and try again, or use ${tryThese()}.</span>` : '');
    });
    $('#street-form').addEventListener('click', e => { const b = e.target.closest('[data-street]'); if (b) { show(C.byName(b.dataset.street)); if (document.activeElement === document.body) pc.focus(); } });
    $('#who-form').addEventListener('submit', e => {
      e.preventDefault();
      const box = $('#pc2'), r = C.postcode(box.value), w = r.street && C.WARDS[r.street.ward];
      fieldError(box, r.message || '', r.code === 'unknown' ? html`<span class="more">Postcodes that work: ${C.STREETS.filter((s, i) => i % 5 === 1).slice(0, 3).map(s => s.postcode).join(', ')}.</span>` : '');
      put($('#found'), w ? html`<b>${w[0]}</b> and <b>${w[1]}</b> speak for ${r.street.ward} ward, which includes ${r.street.name}. ${link('Write to a councillor', 'Write to them')}` : '');
    });

    put($('#news ul'), C.news(now).map((n, i) => {
      const words = html`<h3><a href="${C.toPage('Full news stories')}">${nb(n.title)}</a></h3><p>${nb(n.text)}</p><p><time datetime="${n.date}">${nb(C.short(n.date))}</time></p>`;
      return html`<li><img src="img/${n.img}.webp" width="${n.size[0]}" height="${n.size[1]}" alt="${n.alt}" loading="lazy">${i ? html`<div>${words}</div>` : words}</li>`;
    }));
    put($('.meet ul'), C.meetings(now).map(m => html`<li>${dayBlock(m.date)}<div><h3>${m.name}</h3><p>${Hall.time(m.start)}, ${m.room}</p></div><a href="${C.toPage('Meeting agendas')}">Agenda<span class="vh"> for ${m.name}, ${C.short(m.date)}</span></a></li>`));

    // The town hall's own events, from its own records, so a price or a sold-out night is the same on both.
    const events = async () => {
      const db = await makeStore('demoford-town-hall', Hall.seed, Hall.sweep).read(), t = Date.now();
      const next = db.events.filter(e => e.status === 'published' && !Hall.started(e, t) && Hall.left(db, e)).sort((a, b) => a.date + a.start < b.date + b.start ? -1 : 1).slice(0, 4);
      const to = (p, e) => `${HALL}${p}.html?id=${encodeURIComponent(e.id)}`;
      put($('.listing'), next.map(e => html`<li>${dayBlock(e.date)}<div><h3><a href="${to('event', e)}">${e.title}</a></h3><p>${e.strap}</p><p class="soft">${Hall.time(e.start)}, ${Hall.ROOMS[e.room].name}</p></div><p class="act"><b>${e.free ? 'Free' : Hall.money(e.full)}</b><a class="button small" href="${to('book', e)}">Book tickets<span class="vh"> for ${e.title}</span></a></p></li>`));
    };
    Store.watch(streetParts);
    return Promise.all([streetParts(), events()]);
  },

  async bins() {
    const now = today(), s = My.get(), last = C.lastCollection(s, now);
    put($('#street-h'), plate(s.name, s.postcode));
    put($('#days'), C.collections(s, now, 8).map(c => html`<li>${dayBlock(c.date)}<div><h3>${C.WASTE[c.what].name}</h3><p>${c.date === now ? 'Today' : c.date === Hall.addDays(now, 1) ? 'Tomorrow' : c.what === 'recycling' ? 'Paper, card, tins and glass' : 'Black bin and food caddy'}</p>${c.date === c.usual ? '' : html`<p class="soft">Moved from ${full(c.usual)}</p>`}</div></li>`));
    if (C.christmas(now)) put($('#bins > div'), binTable(s, now)); else $('#bins').remove();
    put($('#last'), html`We were last in ${s.name} on <b>${full(last.date)}</b>, for ${C.WASTE[last.what].name.toLowerCase()}. If yours was out by 7am and we left it, tell us. If today is your bin day, wait until 5pm first.`);
  },

  async report() {
    const form = $('.report'), where = $('#where'), said = $('#where-said'), now = today();
    let photos = [], said0 = '', busy = false;
    const key = crypto.randomUUID?.() || String(Math.random());

    const chosen = Object.hasOwn(C.KINDS, param('kind')) ? param('kind') : '';
    const radio = (id, i) => html`<input type="radio" name="kind" value="${id}"${i ? '' : new Safe(' id="kind"')}${id === chosen ? new Safe(' checked') : ''}>`;
    const kinds = Object.entries(C.KINDS);
    put($('#kinds'), html`<div class="kinds">${kinds.filter(([, k]) => k.img).map(([id, k], i) => html`<label class="kind"><img src="img/${k.img}.webp" width="900" height="600" alt=""><span>${radio(id, i)}<span class="words"><b>${k.name}</b><small>${k.hint}</small></span></span></label>`)}</div>${
      kinds.filter(([id, k]) => !k.img && (id === 'other' || id === chosen)).map(([id, k]) => html`<label class="other">${radio(id, 1)}${k.name}</label>`)}`);
    put($('#streets'), C.STREETS.map(s => html`<option value="${s.name}, ${s.postcode}"></option>`));

    const nearList = async () => {
      const list = C.near(await Store.read(), map.pin || C.STREETS[0], now);
      put($('#near'), list.length
        ? html`<p>If yours is on this list, you don’t need to tell us again.</p><ul>${list.map((r, i) => html`<li><b>${'ABCD'[i]}</b><div><strong><a href="${problemUrl(r)}">${C.title(r)}</a></strong>${r.place}<br>Reported ${reported(r)}</div><p class="state">${nb(C.stateText(r, now))}</p></li>`)}</ul>`
        : html`<p>Nothing has been reported near here.</p>`);
      map.others(list);
      return list.length;
    };
    const named = s => `${s.name}, ${s.postcode}`;
    const map = makeMap($('.map'), { onmove(p, done) {
      where.value = said0 = named(C.nearest(p.x, p.y).street);
      said.textContent = '';
      if (done) nearList().then(n => say(`The pin is on ${C.placeText(p.x, p.y)}. ${n ? `${n} already reported near here` : 'Nothing reported near here'}`));
    } });
    // What is typed counts once it names a street. Until then the old pin must not be sent by mistake.
    const placed = () => !!map.pin && where.value === said0;
    const locate = () => {
      if (!where.value.trim() || placed()) return;
      const s = C.findStreet(where.value);
      if (s) map.go(s); else said.textContent = `We can’t find “${where.value.trim().slice(0, 40)}”. Check the spelling, or use the map.`;
    };
    where.addEventListener('input', () => { said.textContent = ''; if (map.pin && !placed()) map.show(null); });
    where.addEventListener('change', locate);
    where.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); locate(); } });
    $('#here').addEventListener('click', () => {
      map.go({ x: 826, y: 651 });
      said.textContent = 'This demo has put you on Ropewalk. A real site would ask your phone where you are.';
    });
    const mine = My.saved();
    if (mine) { where.value = said0 = named(mine); map.show(mine); }

    // Drawing the picture again makes it small and drops what the camera wrote into it, such as the exact place.
    const small = async file => {
      const pic = await createImageBitmap(file), k = Math.min(1, 1200 / Math.max(pic.width, pic.height)), c = document.createElement('canvas');
      c.width = Math.round(pic.width * k); c.height = Math.round(pic.height * k);
      c.getContext('2d').drawImage(pic, 0, 0, c.width, c.height); pic.close();
      return c.toDataURL('image/jpeg', .82);
    };
    const pick = $('#photo');
    const showPhotos = () => {
      put($('#photos'), photos.map((p, i) => html`<li class="added"><img src="${p}" width="800" height="600" alt="Photo ${i + 1} you added"><p><b>Photo added</b><br><button type="button" class="textlink" data-photo="${i}">Remove it<span class="vh">, photo ${i + 1}</span></button></p></li>`));
      $('label[for=photo]').textContent = photos.length ? 'Add another photo' : 'Add a photo';
      $('#photo-pick').hidden = photos.length >= C.PHOTOS;
    };
    pick.addEventListener('change', async () => {
      const files = [...pick.files], bad = [], note = $('#photo-said');
      pick.value = ''; note.textContent = files.length ? 'Adding' : '';
      for (const f of files.slice(0, C.PHOTOS - photos.length)) { try { photos.push(await small(f)); } catch { bad.push(f.name); } }
      const over = files.length - bad.length > 0 && photos.length >= C.PHOTOS && files.length > 1;
      showPhotos();
      note.textContent = bad.length ? `We can’t open ${bad[0].slice(0, 40)}. Choose a picture, like a JPG or PNG.` : over ? `${C.PHOTOS} photos is the most you can add.` : '';
      if (!bad.length) say(photos.length === 1 ? '1 photo added' : `${photos.length} photos added`);
      if ($('#photo-pick').hidden) $('#photos [data-photo]').focus();
    });
    $('#photos').addEventListener('click', e => {
      const b = e.target.closest('[data-photo]');
      if (b) { photos.splice(+b.dataset.photo, 1); showPhotos(); $('#photo-said').textContent = ''; say('Photo removed'); pick.focus(); }
    });

    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (busy) return;
      locate();
      const input = { kind: form.kind.value, ...map.pin, placed: placed(), more: $('#more').value, email: $('#mail').value, photos, key };
      busy = true;
      try {
        const { errors, report } = await Store.write(db => C.addReport(db, input, Date.now()));
        if (report) return void (location.href = url('problem', { ref: report.ref, new: 1 }));
        if (errors.where && where.value.trim() && !input.placed) { errors.where = said.textContent; said.textContent = ''; }
        showErrors(form, errors);
      } catch {
        showErrors(form, { send: 'We couldn’t save your report in this browser. Nothing you typed is lost. Try again with fewer photos' });
      }
      busy = false;
    });
    // Coming back with the Back button starts a new report.
    addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
    Store.watch(nearList);
    await nearList();
  },

  async problem() {
    const main = $('#main'), ref = param('ref'), now = today(), crumb = text => html`<nav class="crumb in" aria-label="Breadcrumb"><ol><li><a href="index.html">Home</a></li><li><a href="report.html">Report a problem</a></li><li aria-current="page">${text}</li></ol></nav>`;
    const found = C.findReport(await Store.read(), ref);
    if (!found) {
      document.title = 'Check a report - Demoford Council';
      put(main, html`${crumb('Check a report')}<div class="intro in"><h1>Check a report</h1><p>Type the reference we gave you when you told us about the problem.</p></div>
        <form class="in one" novalidate><label for="ref">Reference, like DR-AB34CD</label><div class="join"><input class="input" id="ref" name="ref" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${ref.slice(0, 20)}"><button class="button">Check</button></div></form>`);
      const box = $('#ref'), no = v => fieldError(box, v.trim() ? `We can’t find ${v.trim().slice(0, 20)}. Check it and try again` : 'Enter your reference');
      $('form').addEventListener('submit', async e => { e.preventDefault(); const r = C.findReport(await Store.read(), box.value); if (r) location.href = problemUrl(r); else no(box.value); });
      if (ref) no(ref);
      return;
    }
    const fresh = param('new'), r0 = C.publicView(found), name = `${C.title(r0)}, ${r0.place}`;
    document.title = `${fresh ? 'Report sent' : name} - Demoford Council`;
    put(main, html`${crumb(C.title(r0))}<div class="intro in solo"><h1${fresh ? new Safe(' tabindex="-1"') : ''}>${fresh ? 'Thank you. We’ve got your report' : C.title(r0)}</h1>${fresh ? html`<p>Your reference is <b class="ref">${r0.ref}</b>. Keep it, and you can check this page any time.</p>` : html`<p>${r0.place}</p>`}</div>
      <div class="told in"><dl class="answers"></dl><div><div class="map"><div class="map-in"><img src="img/map.svg" alt=""><div class="pins" aria-hidden="true"></div></div></div></div></div>
      <div class="next in"><h2>What next?</h2><ul class="links"><li><a href="report.html">Report something else</a></li><li><button type="button" class="textlink" id="to-street">See everything for ${r0.street}</button></li><li><a href="${url('staff-report', { ref: r0.ref })}">Play the council: change this report’s state</a></li></ul></div>`);
    makeMap($('.map')).show(r0);
    const facts = async () => {
      const r = C.publicView(C.findReport(await Store.read(), ref) || found);
      put($('.answers'), html`<div class="now"><dt>Now</dt><dd><strong>${nb(C.stateText(r, now))}</strong>${r.state === 'reported' ? 'Somebody will look within two working days.' : ''}</dd></div>
        ${fresh ? html`<div><dt>The problem</dt><dd><strong>${C.title(r)}</strong></dd></div>` : ''}
        <div><dt>Where</dt><dd><strong>${r.place}</strong></dd></div>
        <div><dt>Reference</dt><dd><strong>${r.ref}</strong></dd></div>
        ${r.more ? html`<div><dt>Details</dt><dd class="typed">${r.more}</dd></div>` : ''}
        ${r.photos.length ? html`<div><dt>${r.photos.length > 1 ? 'Photos' : 'Photo'}</dt><dd class="shots">${r.photos.map((p, i) => html`<img src="${p}" alt="Photo ${i + 1} of the problem">`)}</dd></div>` : ''}
        <div><dt>So far</dt><dd><ul class="log">${r.log.map(l => html`<li>${nb(C.short(Hall.uk(l.at).date))}: ${l.state === 'reported' ? 'reported' : l.state === 'booked' ? html`booked for ${full(l.on)}` : 'fixed'}</li>`)}</ul></dd></div>`);
    };
    await facts();
    Store.watch(async () => { const was = $('.now strong').textContent; await facts(); const is = $('.now strong').textContent; if (is !== was) say(`This report has changed. ${is}`); });
    $('#to-street').addEventListener('click', () => { My.set(C.byName(r0.street)); location.href = 'index.html#street'; });
    if (fresh) {
      $('h1').focus();
      if (found.email) $('.intro').insertAdjacentHTML('beforeend', '<p>This is a demo, so no email will be sent when it’s fixed.</p>');
      history.replaceState(null, '', url('problem', { ref: r0.ref }));
    }
  },

  async staff() {
    const now = today(), views = { '': ['All', () => true], reported: ['To do', r => r.state === 'reported'], booked: ['Booked', r => r.state === 'booked'], fixed: ['Fixed', r => r.state === 'fixed'] };
    const view = Object.hasOwn(views, param('show')) ? param('show') : '';
    const draw = async () => {
      const all = (await Store.read()).reports.sort((a, b) => b.at - a.at), list = all.filter(views[view][1]);
      put($('#views'), Object.entries(views).map(([id, [name, f]]) => html`<li><a href="${url('staff', { show: id })}"${id === view ? new Safe(' aria-current="true"') : ''}>${name} (${all.filter(f).length})</a></li>`));
      put($('.listing'), list.length ? list.map(r => html`<li>${dayBlock(Hall.uk(r.at).date)}<div><h2><a href="${url('staff-report', { ref: r.ref })}">${C.title(r)}</a></h2><p>${r.place}</p><p class="soft">${r.ref}${r.photos.length ? ', with a photo' : ''}</p></div><p class="act"><b>${nb(C.stateText(r, now))}</b></p></li>`) : html`<li class="none">Nothing here.</li>`);
    };
    Store.watch(draw);
    $('#restart').addEventListener('click', async () => {
      if (await ask('Put the demo back to the start?', 'This removes every report you have sent in this browser, and puts the invented ones back.', 'Put it back')) { await Store.reset(); say('The demo is back to the start'); focusOn($('h1')); }
    });
    await draw();
  },

  async 'staff-report'() {
    const main = $('#main'), ref = param('ref'), now = today(), r = C.findReport(await Store.read(), ref);
    const crumb = html`<nav class="crumb in" aria-label="Breadcrumb"><ol><li><a href="staff.html">Reports</a></li><li aria-current="page">${r ? C.title(r) : 'Not found'}</li></ol></nav>`;
    if (!r) return put(main, html`${crumb}<div class="intro in"><h1>We can’t find that report</h1><p><a href="staff.html">See all reports</a></p></div>`);
    document.title = `${C.title(r)}, ${r.place} - Council staff`;
    const says = { reported: 'We’re looking at it', booked: C.KINDS[r.kind].job === 'Repair' ? 'A repair has a day' : 'A crew has a day', fixed: 'The work is done' };
    const form = html`<form class="change" novalidate><fieldset class="q"><legend>Change the state</legend><div data-field="state">${Object.entries(C.STATES).map(([id, name], i) => html`<label class="other"><input type="radio" name="state" value="${id}"${i ? '' : new Safe(' id="state"')}${r.state === id ? new Safe(' checked') : ''}><span><b>${name}</b><small>${says[id]}</small></span></label>`)}</div>
      <div data-field="on" class="on"><label for="on">${C.KINDS[r.kind].job === 'Repair' ? 'Day of the repair' : 'Day the crew will go'}</label><input class="input" type="date" id="on" min="${now}" value="${r.on > now ? r.on : ''}"></div></fieldset>
      <button class="button send">Save</button></form>`;
    put(main, html`${crumb}<div class="intro in solo"><h1>${C.title(r)}</h1><p>${r.place}</p></div>
      <div class="told in"><dl class="answers"></dl><div>${form}<div class="map"><div class="map-in"><img src="img/map.svg" alt=""><div class="pins" aria-hidden="true"></div></div></div></div></div>`);
    makeMap($('.map')).show(r);
    const facts = async () => {
      const x = C.findReport(await Store.read(), ref);
      if (!x) return location.replace('staff.html');
      put($('.answers'), html`<div class="now"><dt>Now</dt><dd><strong>${nb(C.stateText(x, now))}</strong></dd></div>
        <div><dt>Reported</dt><dd><strong>${full(Hall.uk(x.at).date)}</strong>at ${Hall.time(Hall.uk(x.at).time)}</dd></div><div><dt>Reference</dt><dd><strong>${x.ref}</strong><a href="${problemUrl(x)}">See what residents see</a></dd></div>
        <div><dt>Details</dt><dd class="typed">${x.more || 'Nothing more'}</dd></div>
        <div><dt>Photos</dt><dd class="shots">${x.photos.length ? x.photos.map((p, i) => html`<img src="${p}" alt="Photo ${i + 1} of the problem">`) : 'None'}</dd></div>
        <div><dt>Email</dt><dd>${x.email ? html`<span class="typed">${x.email}</span><br>Wants to know when it’s fixed. The demo sends nothing.` : 'Not given'}</dd></div>
        <div><dt>So far</dt><dd><ul class="log">${x.log.map(l => html`<li>${nb(C.short(Hall.uk(l.at).date))}: ${l.state === 'booked' ? html`booked for ${full(l.on)}` : C.STATES[l.state].toLowerCase()}</li>`)}</ul></dd></div>`);
    };
    const f = $('form'), dayBox = $('.on'), toggle = () => { dayBox.hidden = f.state.value !== 'booked'; };
    f.addEventListener('change', toggle); toggle();
    f.addEventListener('submit', async e => {
      e.preventDefault();
      $('.saved')?.remove();
      const { errors, report } = await Store.write(db => C.setState(db, ref, { state: f.state.value, on: $('#on').value }, Date.now()));
      if (!report) return showErrors(f, errors);
      clearErrors(f);
      f.insertAdjacentHTML('afterbegin', part(html`<p class="saved" tabindex="-1"><b>Saved.</b> Residents now see “${nb(C.stateText(report, now))}”. <a href="${problemUrl(report)}">See their page</a></p>`));
      $('.saved').focus();
    });
    Store.watch(facts);
    await facts();
  },

  async search() {
    const q = param('q').trim(), list = C.search(q), box = $('#q');
    box.value = q;
    if (!q) { put($('#results'), html`<h2>All services</h2><ul class="index">${servicesIndex()}</ul>`); return box.focus(); }
    const shown = q.slice(0, 60);
    document.title = `${shown} - Search - Demoford Council`;
    put($('#results'), list.length
      ? html`<h2>${list.length === 1 ? '1 page' : `${list.length} pages`} for “${shown}”</h2><ul class="results">${list.map(p => html`<li><h3><a href="${p.href}"${p.lang ? new Safe(` lang="${p.lang}"`) : ''}>${p.title}</a></h3><p class="soft">${[p.under && p.under !== p.title ? p.under : '', p.built ? '' : 'Not built in this demo'].filter(Boolean).join('. ')}</p></li>`)}</ul>`
      : html`<h2>Nothing found for “${shown}”</h2><p>Try one or two plain words, like “bins” or “parking”. Or pick a service:</p><ul class="index">${servicesIndex()}</ul>`);
  },

  async service() {
    const p = C.page(param('p')), parent = p && C.PAGES.find(x => x.title === p.under), name = p ? p.title : 'We can’t find that page';
    document.title = `${name} - Demoford Council`;
    put($('#main'), html`<nav class="crumb in" aria-label="Breadcrumb"><ol><li><a href="index.html">Home</a></li>${parent ? html`<li><a href="${parent.href}">${parent.title}</a></li>` : ''}<li aria-current="page">${name}</li></ol></nav>
      <div class="intro in solo"><h1${p?.lang ? new Safe(` lang="${p.lang}"`) : ''}>${name}</h1><p>${p ? 'This part isn’t built in the demo.' : 'It may have moved, or the address may be wrong.'}</p></div>
      <div class="next in"><h2>These parts work</h2><ul class="index">
        <li><h3><a href="report.html">Report a problem</a></h3><p>Choose what’s wrong, mark the place and get a reference</p></li>
        <li><h3><a href="bins.html">Bin days for ${My.get().name}</a></h3><p>The next eight collections, with any changes</p></li>
        <li><h3><a href="${C.toPage('What’s on at the Town Hall')}">What’s on at the Town Hall</a></h3><p>Book, change or cancel tickets</p></li>
        <li><h3><a href="staff.html">Reports for staff</a></h3><p>See what residents sent and change its state</p></li></ul></div>`);
  },

  async about() {},
};

// A link to part of a page lands before the records are read and the page grows, so go there again after.
PAGE[onPage]().then(() => { const to = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1))); if (to) { to.scrollIntoView(); if (to.matches('input')) to.focus(); } });
