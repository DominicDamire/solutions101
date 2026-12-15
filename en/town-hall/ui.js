/* Shared page parts: safe HTML, the browser database, header and footer, posters and form helpers. */
'use strict';

// html`` escapes everything put into it, unless it came from html`` itself. Nothing else writes to the page.
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const part = v => v instanceof Safe ? v.s : Array.isArray(v) ? v.map(part).join('') : v == null || v === false || v === true ? '' : esc(v);
const html = (t, ...v) => new Safe(t.reduce((a, p, i) => a + p + (i < v.length ? part(v[i]) : ''), ''));
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
// Redrawing part of a page keeps the keyboard where it was, if the same thing is still there.
const put = (el, h) => {
  const a = document.activeElement, inside = a && a !== el && el.contains(a), q = s => CSS.escape(s);
  const same = !inside ? '' : a.id ? '#' + q(a.id) : a.dataset.ref ? `[data-ref="${q(a.dataset.ref)}"]` : a.getAttribute('href') ? `[href="${q(a.getAttribute('href'))}"]` : '';
  el.innerHTML = part(h);
  if (same) $(same, el)?.focus({ preventScroll: true });
};
const paras = s => s.split(/\n\s*\n/).filter(Boolean).map(p => html`<p>${p}</p>`);
const param = k => new URLSearchParams(location.search).get(k) || '';
const url = (page, o = {}) => { const q = new URLSearchParams(Object.entries(o).filter(([, v]) => v)).toString(); return page + '.html' + (q ? '?' + q : ''); };

// One record in IndexedDB. Read, check and write share one transaction, and the browser runs those one at
// a time across every window, so two people can't both be told they have the last place.
const Store = (() => {
  let opening;
  const listeners = [], chan = 'BroadcastChannel' in window ? new BroadcastChannel('demoford-town-hall') : null;
  const tell = () => listeners.forEach(f => f());
  if (chan) chan.onmessage = tell;
  const open = () => opening ||= new Promise((ok, no) => {
    const r = indexedDB.open('demoford-town-hall', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
  // Seeded dates are worked out from the day the data was made, so old data is replaced: the next day if
  // nobody changed anything, or after three weeks if they did.
  const stale = db => {
    if (!db || db.version !== 1) return true;
    const today = Hall.uk(Date.now()).date;
    return db.touched ? Hall.addDays(db.made, 21) <= today : db.made !== today;
  };
  const run = async fn => {
    const idb = await open();
    return new Promise((ok, no) => {
      const t = idb.transaction('kv', 'readwrite'), s = t.objectStore('kv');
      let out, err, wrote = false;
      s.get('db').onsuccess = e => {
        try {
          let db = e.target.result;
          if (stale(db)) { db = Hall.seed(Date.now()); wrote = true; }
          if (Hall.sweep(db, Date.now())) wrote = true;
          if (fn) { out = fn(db); db.touched = true; wrote = true; } else out = db;
          if (wrote) s.put(db, 'db');
        } catch (x) { err = x; t.abort(); }
      };
      t.oncomplete = () => { if (fn) { chan?.postMessage(1); tell(); } ok(out); };
      t.onabort = () => no(err || t.error || new Error('The browser could not save this'));
    });
  };
  return {
    read: () => run(),
    write: fn => run(fn),
    reset: () => run(db => { const s = Hall.seed(Date.now()); for (const k of Object.keys(db)) delete db[k]; Object.assign(db, s); }),
    watch: f => listeners.push(f),
  };
})();

// Posters. Flat shapes on a 300 by 400 sheet, printed in four of the hall's six inks.
// a is the paper, b, c and d are the inks on it. Each set is used by staff too.
const Art = (() => {
  let n = 0;
  const g = (x, y, inner, turn = 0) => `<g transform="translate(${x} ${y}) rotate(${turn})">${inner}</g>`;
  const ring = (x, y, list) => list.map(([r, c]) => `<circle class="${c}" cx="${x}" cy="${y}" r="${r}"/>`).join('');
  const box = (c, x, y, w, h) => `<rect class="${c}" x="${x}" y="${y}" width="${w}" height="${h}"/>`;
  const draw = {
    bells: () => ring(300, 400, [[232, 'b'], [196, 'a'], [164, 'c'], [128, 'd'], [92, 'a'], [56, 'b']]) + ring(52, 372, [[84, 'd'], [64, 'b'], [42, 'a'], [20, 'c']]),
    clock: () => ring(150, 272, [[122, 'b'], [104, 'd']]) + '<path class="c" d="M150 272 L150 168 A104 104 0 0 1 240 220 Z"/>'
      + Array.from({ length: 12 }, (_, i) => g(150, 272, box('b', -4, -98, 8, i % 3 ? 14 : 26), i * 30)).join('')
      + g(150, 272, box('b', -5, -84, 10, 96), 205) + g(150, 272, box('b', -7, -56, 14, 66), 300) + g(150, 272, box('c', -3, -96, 6, 116), 118) + ring(150, 272, [[12, 'b']]),
    grin: () => { const id = 'm' + ++n; return `<clipPath id="${id}"><path d="M14 204 H286 A136 152 0 0 1 14 204 Z"/></clipPath><g clip-path="url(#${id})">${box('b', 0, 200, 300, 200)}${ring(150, 372, [[86, 'c']])}${[0, 1, 2, 3, 4, 5].map(i => box('d', 16 + i * 45.5, 204, 41, 42)).join('')}</g>`; },
    stairs: () => [0, 1, 2, 3, 4].map(i => { const h = 46 + i * 34, x = i * 60, y = 400 - h; return box('bdcbd'[i], x, y, 60, h) + ring(x + 30, y - 24, [[24, 'dcbdc'[i]]]) + `<ellipse class="a" cx="${x + 30}" cy="${y - 17}" rx="8" ry="10"/>`; }).join(''),
    tiles: () => {
      const tile = (x, y, i) => g(x, y, box('b', 0, 0, 100, 100) + '<path class="c" d="M0 0H50A50 50 0 0 1 0 50ZM100 0V50A50 50 0 0 1 50 0ZM100 100H50A50 50 0 0 1 100 50ZM0 100V50A50 50 0 0 1 50 100Z"/>'
        + (i === 4 ? '<path class="d" d="M20 50 Q46 22 70 50 L86 36 V64 L70 50 Q46 78 20 50Z"/><circle class="b" cx="38" cy="46" r="4"/>' : '<path class="d" d="M50 14 86 50 50 86 14 50Z"/><path class="a" d="M50 34 66 50 50 66 34 50Z"/>'));
      return Array.from({ length: 9 }, (_, i) => tile(i % 3 * 100, 152 + Math.floor(i / 3) * 100, i)).join('');
    },
    cups: () => [['d', 118, 336], ['c', 176, 262], ['b', 124, 188]].map(([c, x, y], i) => `<circle class="line ${c}" cx="${x + (i % 2 ? -62 : 62)}" cy="${y + 20}" r="17"/><path class="${c}" d="M${x - 60} ${y} H${x + 60} A60 56 0 0 1 ${x - 60} ${y} Z"/>${box(c, x - 82, y + 60, 164, 8)}`).join(''),
    quotes: () => [[84, 'b'], [218, 'c']].map(([x, c]) => `<circle class="${c}" cx="${x}" cy="236" r="58"/><path class="${c}" d="M${x + 58} 236 A122 122 0 0 1 ${x - 58} 366 L${x - 58} 330 A76 76 0 0 0 ${x} 262 Z"/>`).join('') + ring(84, 236, [[20, 'd']]) + ring(218, 236, [[20, 'd']]),
    beam: () => '<path class="d" d="M30 250 L300 138 V344 L30 262Z"/>' + box('a', 178, 236, 70, 26) + box('a', 236, 212, 36, 28) + '<path class="a" d="M240 214 L232 236 L248 232Z M180 240 L156 218 L162 212 L190 238Z"/>' + [182, 198, 226, 238].map(x => box('a', x, 258, 8, 30)).join('') + box('b', 0, 232, 52, 50) + ring(14, 226, [[22, 'c']]) + ring(52, 222, [[16, 'c']])
      + box('d', 0, 344, 300, 56) + [1, 2, 3, 4, 5, 6, 7, 8].map(i => box('a', i * 33.3 - 1, 344, 2, 56)).join('') + [1, 2, 4, 5, 6, 8].map(i => box('b', i * 33.3 - 10, 344, 20, 34)).join(''),
    pinwheel: () => Array.from({ length: 8 }, (_, i) => g(150, 270, `<path class="${'bcd'[i % 2 ? 2 : i % 4 ? 1 : 0]}" d="M0 0 A62 62 0 0 1 124 0 Z"/>`, i * 45)).join('') + ring(150, 270, [[16, 'a']]),
    nuts: () => [[96, 292, 92, 'b', 0], [226, 214, 58, 'c', 16], [238, 348, 44, 'd', 8]].map(([x, y, r, c, t]) => g(x, y, `<path class="${c}" d="M${r} 0 ${r / 2} ${r * .866} ${-r / 2} ${r * .866} ${-r} 0 ${-r / 2} ${-r * .866} ${r / 2} ${-r * .866}Z"/><circle class="a" r="${r * .46}"/>`, t)).join('') + g(96, 292, box('c', -13, -42, 26, 84) + [-30, -10, 10].map(y => box('a', -13, y, 26, 7)).join(''), 30),
    houses: () => [[-10, 232, 72, 'b', 'd'], [62, 190, 60, 'c', 'd'], [122, 252, 74, 'd', 'b'], [196, 208, 58, 'b', 'd'], [254, 240, 60, 'c', 'd']].map(([x, y, w, c, win]) => `<path class="${c}" d="M${x} 400 V${y} L${x + w / 2} ${y - 38} L${x + w} ${y} V400Z"/>` + [0, 1, 2].filter(i => y + 60 + i * 46 < 372).map(i => box(win, x + w * .18, y + 16 + i * 46, w * .24, 26) + box(win, x + w * .58, y + 16 + i * 46, w * .24, 26)).join('') + box('a', x + w / 2 - 9, 368, 18, 32)).join(''),
    blocks: () => box('b', 20, 310, 90, 90) + '<path class="c" d="M110 400 V310 H290 V400 H245 A45 45 0 0 0 155 400Z"/><path class="d" d="M20 310 L65 226 L110 310Z"/>' + box('d', 120, 262, 160, 48) + ring(200, 214, [[48, 'b'], [20, 'a']]) + ring(65, 355, [[26, 'a']]),
    waves: () => [38, 70, 104, 60, 150, 206, 120, 176, 88, 132, 54, 30].map((h, i) => box('bbcbdbbcbbdb'[i], 12 + i * 23.6, 280 - h / 2, 15, h)).join(''),
    lamp: () => '<path class="d" d="M104 226 H196 L286 400 H14Z"/><path class="b" d="M112 150 H188 L216 232 H84Z"/>' + box('b', 146, 232, 8, 132) + '<path class="c" d="M106 384 A44 26 0 0 1 194 384Z"/>' + box('c', 92, 382, 116, 12),
  };
  const low = new Set(['stairs']);
  // Just the picture, cropped for lists.
  const crop = ev => new Safe(`<svg class="art ink-${ev.inks in Hall.INKS ? ev.inks : 'gold'}" viewBox="0 150 300 250" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">${(draw[ev.art] || draw.tiles)()}</svg>`);
  // The whole sheet with its lettering. Hidden from screen readers: the same words are always beside it.
  const poster = ev => {
    const t = ev.title || 'Your title', size = t.length < 15 ? 19 : t.length < 23 ? 15.5 : t.length < 34 ? 13 : t.length < 52 ? 10 : 8;
    return html`<div class="poster ink-${ev.inks in Hall.INKS ? ev.inks : 'gold'}" aria-hidden="true"><svg viewBox="0 0 300 400" preserveAspectRatio="xMidYMax slice" focusable="false">${new Safe((draw[ev.art] || draw.tiles)())}</svg><p class="poster-title${low.has(ev.art) ? ' narrow' : ''}" style="font-size:${size}cqw">${t}</p><p class="poster-date"><span>${ev.date && Hall.isDate(ev.date) ? html`${Hall.DAYS[Hall.dow(ev.date)].slice(0, 3)} ${+ev.date.slice(8)} ${Hall.MONTHS[+ev.date.slice(5, 7) - 1].slice(0, 3)}` : 'Date'}</span><span>${ev.start ? Hall.time(ev.start) : ''}</span></p></div>`;
  };
  return { poster, crop };
})();

// The hall, drawn from the same shapes as the posters. Its clock is right and its windows light up after dark.
const drawHall = now => {
  const { time } = Hall.uk(now), [h, m] = time.split(':').map(Number);
  const arch = (x, y, w, ht, c) => `<path class="${c}" d="M${x} ${y + ht} V${y + w / 2} A${w / 2} ${w / 2} 0 0 1 ${x + w} ${y + w / 2} V${y + ht}Z"/>`;
  const wing = x => `<path class="wall" d="M${x} 490 V286 H${x + 206} V490Z"/><path class="trim" d="M${x - 8} 276 H${x + 214} V288 H${x - 8}Z M${x} 384 H${x + 206} V390 H${x}Z"/>`
    + Array.from({ length: 9 }, (_, i) => `<path class="trim" d="M${x + 2 + i * 23.4} 262 h15 v14 h-15z"/>`).join('') + `<path class="trim" d="M${x - 8} 256 H${x + 214} V263 H${x - 8}Z"/>`
    + [0, 1, 2, 3].map(i => arch(x + 16 + i * 47, 304, 32, 68, (i * 3 + (x > 300)) % 4 ? 'lit' : 'pane') + `<path class="${(i + (x > 300)) % 3 ? 'lit' : 'pane'}" d="M${x + 16 + i * 47} 408 h32 v50 h-32z"/>`).join('');
  const hand = (len, w, deg) => `<path class="roof" transform="rotate(${deg} 320 128)" d="M${320 - w / 2} ${128 - len} h${w} v${len + 5} h${-w}z"/>`;
  return new Safe(`<svg class="hall" viewBox="0 0 640 520" role="img" aria-label="A drawing of the town hall. The clock on its tower shows the right time">
    ${wing(24)}${wing(410)}
    <path class="roof" d="M312 8 h6 v40 h-6z"/><path class="flag" d="M318 8 h46 l-12 12 12 12 h-46z"/>
    <path class="roof" d="M266 74 A54 46 0 0 1 374 74Z"/><path class="trim" d="M258 74 H382 V84 H258Z"/>
    <path class="wall" d="M268 84 H372 V230 H268Z"/><circle class="trim" cx="320" cy="128" r="40"/>
    ${Array.from({ length: 12 }, (_, i) => `<path class="roof" transform="rotate(${i * 30} 320 128)" d="M318.500 91 h3 v${i % 3 ? 5 : 9} h-3z"/>`).join('')}
    ${hand(21, 6, (h % 12) * 30 + m / 2)}${hand(32, 4, m * 6)}
    ${[0, 1, 2].map(i => arch(280 + i * 29, 178, 22, 42, 'lit')).join('')}
    <path class="wall" d="M222 300 H418 V490 H222Z"/><path class="roof" d="M208 300 L320 226 L432 300Z"/><circle class="trim" cx="320" cy="272" r="13"/><path class="trim" d="M208 300 H432 V312 H208Z"/>
    ${[236, 280, 344, 388].map(x => `<path class="trim" d="M${x} 322 h16 v168 h-16z M${x - 4} 312 h24 v10 h-24z"/>`).join('')}
    ${arch(299, 372, 42, 118, 'door')}<path class="lit" d="M303 393 A17 17 0 0 1 337 393Z"/>
    <path class="trim" d="M212 490 H428 V500 H212Z M196 500 H444 V510 H196Z M180 510 H460 V520 H180Z"/></svg>`);
};

// Header, demo bar and footer.
const ADDRESS = '1 Market Place, Demoford, ZZ99 1AA';
const MARK = new Safe('<svg class="mark" viewBox="0 0 40 40" aria-hidden="true" focusable="false"><path class="m1" d="M0 0h40v40H0z"/><path class="m2" d="M0 0h20A20 20 0 0 1 0 20zM40 0v20A20 20 0 0 1 20 0zM40 40H20a20 20 0 0 1 20-20zM0 40V20a20 20 0 0 1 20 20z"/><path class="m3" d="M20 10l10 10-10 10-10-10z"/></svg>');
const page = document.body.dataset.page, staff = page.startsWith('staff');
(() => {
  const here = (p, label) => html`<li><a href="${p}.html"${p === (document.body.dataset.nav || '') ? new Safe(' aria-current="page"') : ''}>${label}</a></li>`;
  document.currentScript.insertAdjacentHTML('beforebegin', part(html`
    <a class="skip" href="#main">Skip to main content</a>
    <section class="demo" aria-label="About this demo">
      <p><strong>Demo: invented data</strong> <span>Demoford is not a real place</span></p>
      <ul><li><a href="index.html"${staff ? '' : new Safe(' aria-current="true"')}>Visitor side</a></li><li><a href="staff.html"${staff ? new Safe(' aria-current="true"') : ''}>Staff side</a></li></ul>
      <button type="button" id="reset">Reset demo</button>
    </section>
    <header class="top">
      <a class="logo" href="${staff ? 'staff' : 'index'}.html">${MARK}<span>Demoford Town Hall${staff ? ' staff' : ''}</span></a>
      ${staff ? html`<nav aria-label="Staff"><ul class="menu"><li><a href="staff.html"${page === 'staff' ? new Safe(' aria-current="page"') : ''}>Events and sales</a></li><li><a href="staff-event.html"${page === 'staff-event' && !param('id') ? new Safe(' aria-current="page"') : ''}>Add an event</a></li></ul></nav>`
    : html`<button type="button" class="burger" aria-expanded="false" aria-controls="menu">Menu</button><nav aria-label="Main"><ul class="menu" id="menu">${here('whats-on', 'What’s on')}${here('visit', 'Plan a visit')}${here('rooms', 'Rooms')}${here('archive', 'Archive')}${here('volunteer', 'Volunteer')}${here('booking', 'Your booking')}</ul></nav>`}
    </header>
    <div id="say" class="vh" role="status"></div>`));
  addEventListener('DOMContentLoaded', () => {
    document.body.insertAdjacentHTML('beforeend', part(html`
      <footer><div class="floor" aria-hidden="true"></div><div class="foot">
        <div><h2>Find us</h2><p>${ADDRESS}</p><p><a href="tel:+441632960150">01632 960150</a><br><a href="mailto:hello@example.com">hello@example.com</a></p></div>
        <div><h2>Useful</h2><ul><li><a href="visit.html">Plan a visit</a></li><li><a href="booking.html">Change or cancel a booking</a></li><li><a href="accessibility.html">Accessibility</a></li></ul></div>
        <div><h2>About this demo</h2><p>Made by 101 Solutions. The town, the hall, the events and the people are all invented. Nothing you type leaves this browser.</p></div>
      </div></footer>
      <dialog id="ask" aria-labelledby="ask-title"><h2 id="ask-title"></h2><p></p><div class="actions"><button type="button" class="button" value="yes"></button><button type="button" class="button plain" value="">Go back</button></div></dialog>`));
  });
  document.addEventListener('click', async e => {
    const b = e.target.closest('button');
    if (b?.classList.contains('burger')) b.setAttribute('aria-expanded', b.getAttribute('aria-expanded') !== 'true');
    if (b?.id === 'reset' && await ask('Reset the demo?', 'This removes every booking and event you have added in this browser, and puts the invented ones back.', 'Reset the demo')) {
      await Store.reset();
      sessionStorage.clear();
      location.href = staff ? 'staff.html' : 'index.html';
    }
  });
})();
const say = t => { const s = $('#say'); s.textContent = ''; setTimeout(() => { s.textContent = t; }, 60); };

// A yes or no question. The browser's own dialog keeps the keyboard inside and closes on Escape.
const ask = (title, text, yes) => new Promise(done => {
  const d = $('#ask'), [ok, back] = $$('button', d);
  $('h2', d).textContent = title; $('p', d).textContent = text; ok.textContent = yes;
  let answer = false;
  ok.onclick = () => { answer = true; d.close(); };
  back.onclick = () => d.close();
  d.onclose = () => done(answer);
  d.showModal(); back.focus();
});

// Forms.
const opts = (list, value) => list.map(([v, label]) => html`<option value="${v}"${String(v) === String(value ?? '') ? new Safe(' selected') : ''}>${label}</option>`);
const field = ({ id, label, hint, value = '', type = 'text', optional, list, rows, ...attrs }) => {
  const a = new Safe(Object.entries(attrs).filter(([, v]) => v != null && v !== false).map(([k, v]) => ` ${k}="${v === true ? '' : esc(v)}"`).join('') + (hint ? ` aria-describedby="${id}-hint"` : ''));
  return html`<div class="field" data-field="${id}"><label for="${id}">${label}${optional ? html` <span>(optional)</span>` : ''}</label>${hint ? html`<p class="hint" id="${id}-hint">${hint}</p>` : ''}${
    list ? html`<select id="${id}" name="${id}"${a}>${opts(list, value)}</select>`
      : rows ? html`<textarea id="${id}" name="${id}" rows="${rows}"${a}>${value}</textarea>`
        : html`<input id="${id}" name="${id}" type="${type}" value="${value ?? ''}"${a}>`}</div>`;
};
const tick = ({ id, name = id, label, hint, value = '1', checked, type = 'checkbox' }) => html`<div class="tick"><input type="${type}" id="${id}" name="${name}" value="${value}"${checked ? new Safe(' checked') : ''}${hint ? html` aria-describedby="${id}-hint"` : ''}><label for="${id}">${label}</label>${hint ? html`<p class="hint" id="${id}-hint">${hint}</p>` : ''}</div>`;
// errors is { fieldId: message }. The list at the top takes focus, and each item links to its field.
const title0 = document.title;
const clearErrors = form => {
  $('.problem', form)?.remove();
  $$('.error', form).forEach(x => x.remove());
  $$('[aria-invalid]', form).forEach(x => { x.removeAttribute('aria-invalid'); const d = (x.getAttribute('aria-describedby') || '').split(' ').filter(i => i && !i.endsWith('-error')).join(' '); d ? x.setAttribute('aria-describedby', d) : x.removeAttribute('aria-describedby'); });
  document.title = document.title.replace(/^Error: /, '');
};
const showErrors = (form, errors, more = '') => {
  clearErrors(form);
  const list = Object.entries(errors);
  for (const [id, text] of list) {
    const wrap = $(`[data-field="${id}"]`, form), el = document.getElementById(id);
    if (!wrap) continue;
    wrap.insertAdjacentHTML('afterbegin', part(html`<p class="error" id="${id}-error">${text}</p>`));
    if (el && el.matches('input,select,textarea')) { el.setAttribute('aria-invalid', 'true'); el.setAttribute('aria-describedby', `${id}-error ${el.getAttribute('aria-describedby') || ''}`.trim()); }
  }
  form.insertAdjacentHTML('afterbegin', part(html`<div class="problem" tabindex="-1" role="alert" aria-labelledby="problem-title"><h2 id="problem-title">There is a problem</h2><ul>${list.map(([id, text]) => html`<li>${document.getElementById(id) ? html`<a href="#${id}">${text}</a>` : text}</li>`)}</ul>${more}</div>`));
  document.title = 'Error: ' + document.title;
  const box = $('.problem', form);
  box.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (a) { e.preventDefault(); const t = document.getElementById(a.hash.slice(1)); t.scrollIntoView({ block: 'center' }); t.focus(); } });
  box.focus();
};
const focusOn = el => { if (el) { el.setAttribute('tabindex', '-1'); el.focus(); } };
const saveFile = (name, text) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

// One event in a list, on both sides.
const tag = s => html`<span class="state ${s.id}">${s.text}</span>`;
const priceFrom = ev => {
  if (ev.free) return 'Free';
  const p = Hall.prices(ev).filter(x => x.id !== 'companion').map(x => x.pence);
  if (!p.length) return 'Price to come';
  return Math.min(...p) === Math.max(...p) ? Hall.money(p[0]) : `${Hall.money(Math.min(...p))} to ${Hall.money(Math.max(...p))}`;
};
const eventRow = (db, ev, now, level = 'h3', link = true) => {
  const s = Hall.state(db, ev, now), d = ev.date && Hall.isDate(ev.date), H3 = new Safe(level);
  return html`<li class="row"><p class="when"><span class="num">${d ? +ev.date.slice(8) : '?'}</span> <span>${d ? html`${Hall.DAYS[Hall.dow(ev.date)]} <br>${Hall.MONTHS[+ev.date.slice(5, 7) - 1]}` : 'Date to come'}</span></p>
    <div class="what"><${H3}>${link ? html`<a href="${url('event', { id: ev.id })}">${ev.title}</a>` : ev.title || 'Your title'}</${H3}><p>${ev.strap}</p>
    <p class="facts">${ev.start ? Hall.time(ev.start) : 'Time to come'}, ${Hall.ROOMS[ev.room]?.name}. ${priceFrom(ev)}${ev.access.length ? html`. ${ev.access.map(a => Hall.ACCESS[a]).join(', ')}` : ''}</p>${tag(s)}</div>
    <div class="thumb">${Art.crop(ev)}</div></li>`;
};
