/* Parts every page of the website shares, the council's and the Town Hall's: header, footer, the street this device remembers, and the map. */
'use strict';

const C = Council, Reports = makeStore('demoford-council', C.seed, C.sweep), Events = makeStore('demoford-town-hall', Hall.seed, Hall.sweep);
const onPage = document.body.dataset.page, staff = onPage.startsWith('staff');
// The Town Hall's pages live in the folder next door. Addresses in rules.js are written from the council's folder.
const inHall = document.currentScript.getAttribute('src').startsWith('..'), Store = inHall ? Events : Reports;
const at = href => inHall && !href.startsWith('../') ? '../council/' + href : href;
const today = () => Hall.uk(Date.now()).date;
const HALL = '../town-hall/';

// The street is kept apart from the reports, so putting the demo back to the start doesn't lose it.
// A browser that blocks storage still works, it just forgets.
const My = {
  key: 'demoford-street',
  saved() { try { return C.byName(localStorage.getItem(this.key)); } catch { return null; } },
  get() { return this.now || this.saved() || C.STREETS[0]; },
  set(street) { this.now = street; try { localStorage.setItem(this.key, street.name); } catch { /* shown, not remembered */ } },
};

const nb = s => String(s).replace(/(\d) (?=[A-Z])/g, '$1 '); // keeps "18 December" and "ZZ99 2AB" on one line
const plate = (name, small) => html`<span class="plate" style="--len:${Math.max(...name.split(' ').map(w => w.length))}">${name}${small ? html`<small>${nb(small)}</small>` : ''}</span>`;
const priceFrom = ev => {
  if (ev.free) return 'Free';
  const p = Hall.prices(ev).filter(x => x.id !== 'companion').map(x => x.pence);
  if (!p.length) return 'Price to come';
  return Math.min(...p) === Math.max(...p) ? Hall.money(p[0]) : `${Hall.money(Math.min(...p))} to ${Hall.money(Math.max(...p))}`;
};
const dayBlock = iso => html`<p class="day">${Hall.DAYS[Hall.dow(iso)].slice(0, 3)}<b>${+iso.slice(8)}</b>${Hall.MONTHS[+iso.slice(5, 7) - 1].slice(0, 3)}</p>`;
const reported = r => nb(C.short(Hall.uk(r.at).date));
const problemUrl = r => url('problem', { ref: r.ref });

(() => {
  const menu = staff
    ? [['staff.html', 'Reports', !inHall], [HALL + 'staff.html', 'Events', inHall]]
    : [['index.html#services', 'Services'], [HALL + 'whats-on.html', 'What’s on', inHall && onPage !== 'accessibility'], ['index.html#news', 'News'], ['index.html#council', 'Your council']];
  const side = staff ? ['index.html', 'Public site'] : [C.toPage('My account'), 'My account'];
  const links = list => list.map(([href, t, here]) => html`<li><a href="${at(href)}"${here ? new Safe(' aria-current="true"') : ''}>${t}</a></li>`);
  document.currentScript.insertAdjacentHTML('beforebegin', part(html`
    <a class="skip" href="#main">Skip to main content</a>
    <p class="demo in">Demo website. Demoford is not a real place.</p>
    <header class="top in">
      <a class="plate logo" href="${at(staff ? 'staff.html' : 'index.html')}">Demoford<span>Council${staff ? ' staff' : ''}</span></a>
      <nav aria-label="Main"><ul class="menu">${links(menu)}</ul></nav>
      ${staff ? '' : html`<a class="find" href="${at('index.html#q')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.500 3a7.500 7.500 0 1 1 0 15 7.500 7.500 0 0 1 0-15zM16 16l5.500 5.500" fill="none" stroke="currentColor" stroke-width="2.600"/></svg><span>Search</span></a>`}
      <a class="button line small account" href="${at(side[0])}">${side[1]}</a>
      <details class="phone-menu"><summary>Menu</summary><ul>${links([...menu, side])}</ul></details>
    </header>
    <div id="say" class="vh" role="status"></div>`));
  const details = $('.phone-menu');
  details.addEventListener('click', e => { if (e.target.closest('a')) details.open = false; });
  document.addEventListener('click', e => { if (!details.contains(e.target)) details.open = false; });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && details.open) { details.open = false; $('summary', details).focus(); } });

  const to = (title, label) => { const p = C.PAGES.find(x => x.title === title); return html`<li><a href="${at(p.href)}"${p.lang ? new Safe(` lang="${p.lang}"`) : ''}>${label || title}</a></li>`; };
  addEventListener('DOMContentLoaded', () => document.body.insertAdjacentHTML('beforeend', part(html`<footer class="in"><div class="foot">
    <div><h2>Contact us</h2><p><a class="tel" href="tel:+441632960100">01632 960 100</a></p><p>Monday to Friday, 8.30am to 5pm</p><p>At night and weekends, for dangerous roads, trees or buildings: <a href="tel:+441632960199">01632 960 199</a></p></div>
    <div><h2>Come and see us</h2><p>Help desk, Town Hall<br>1 Market Place, Demoford ZZ99&nbsp;1AA</p><p>Tuesday to Saturday, 10am to 5pm<br>Closed 24 to 28&nbsp;December, 31&nbsp;December and 1&nbsp;January</p><ul>${to('Visit the Town Hall', 'Plan a visit')}${to('Change or cancel a booking')}</ul></div>
    <div><h2>This website</h2><ul>${to('Accessibility')}${to('Privacy')}${to('Cookies')}${to('Jobs', 'Jobs with the council')}${to('Reports for staff', 'For staff')}</ul></div>
    <div><h2>Languages</h2><ul>${to('Polski')}${to('Română')}${to('Português')}${to('British Sign Language')}${to('Large print and braille')}</ul></div>
  </div></footer>`)));
})();

const crumbs = (...way) => html`<nav class="crumb in" aria-label="Breadcrumb"><ol>${way.map((w, i) => Array.isArray(w) ? html`<li><a href="${w[0]}">${w[1]}</a></li>` : html`<li aria-current="page">${w}</li>`)}</ol></nav>`;

// Staff pages can put the whole demo back, reports and bookings together.
const restart = async () => {
  if (!await ask('Put the demo back to the start?', 'This removes every report, event and booking you have added in this browser, and puts the invented ones back.', 'Put it back')) return;
  await Promise.all([Reports.reset(), Events.reset()]);
  sessionStorage.clear(); // half-finished bookings
  say('The demo is back to the start'); focusOn($('h1'));
};

// One message beside one field, for forms that have only one.
const fieldError = (input, message, more = '') => {
  const form = input.form, old = $('.error', form);
  old?.remove(); input.removeAttribute('aria-invalid'); input.removeAttribute('aria-describedby');
  if (!message) return;
  input.closest('.join').insertAdjacentHTML('beforebegin', part(html`<p class="error" id="${input.id}-error">${message}</p>`));
  input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', `${input.id}-error`);
  if (more) $('.error', form).insertAdjacentHTML('beforeend', part(more));
  input.focus();
};
// Postcodes that work, as buttons. Nobody can guess the postcodes of an invented town.
const tryThese = except => {
  const some = ['Harbour Street', 'Station Road', 'Orchard Road', 'Mill Lane'].map(C.byName).filter(s => s !== except).slice(0, 3);
  return some.map((s, i) => html`${i ? i === 2 ? ' or ' : ', ' : ''}<button type="button" class="textlink" data-street="${s.name}"><span class="vh">${s.name}, </span>${nb(s.postcode)}</button>`);
};

// The map. Pins live on the drawing, in per cent of its width and height, so they stay put at any size.
const PIN = (fill, line) => new Safe(`<svg viewBox="0 0 38 48" aria-hidden="true"><path d="M19 46.500C10 34 2 27 2 18.500a17 17 0 0 1 34 0C36 27 28 34 19 46.500z" fill="${fill}" stroke="${line}" stroke-width="2.500"/></svg>`);
const spotAt = p => `left:${(p.x / 12).toFixed(2)}%;top:${(p.y / 10).toFixed(2)}%`;
const makeMap = (el, { onmove, label = true } = {}) => {
  const inner = $('.map-in', el), limit = (n, lo, hi) => Math.min(Math.max(n, lo), hi);
  let pin = null, view = { x: 640, y: 560 }, others = [], zoom = 1;
  const draw = () => {
    inner.style.setProperty('--zoom', zoom);
    const halfX = Math.min(el.clientWidth / inner.offsetWidth * 600, 600), halfY = Math.min(el.clientHeight / inner.offsetHeight * 500, 500);
    // Look at the pin, but never past the edge of the drawing.
    const at = { x: limit((pin || view).x, halfX, 1200 - halfX), y: limit((pin || view).y, halfY, 1000 - halfY) };
    view = pin ? { ...pin } : view;
    inner.style.transform = `translate(${(-at.x / 12).toFixed(3)}%, ${(-at.y / 10).toFixed(3)}%)`;
    put($('.pins', el), html`${others.map((r, i) => html`<span class="pin" style="${spotAt(r)}">${PIN('#fff', '#14211c')}<b>${'ABCD'[i]}</b></span>`)}${
      pin ? html`<span class="pin you" style="${spotAt(pin)}">${PIN('#0a4f3d', '#fff')}</span>${label ? html`<span class="plate spot ${pin.y / 1000 * inner.offsetHeight < parseFloat(getComputedStyle(document.documentElement).fontSize) * 9 ? 'under' : ''}" style="${spotAt(pin)}">${label === true ? C.nearest(pin.x, pin.y).street.name : label}</span>` : ''}` : ''}`);
  };
  const go = (p, done = true) => { pin = { x: limit(p.x, 0, 1200), y: limit(p.y, 0, 1000) }; draw(); if (onmove) onmove(pin, done); };
  if (onmove) {
    // Dragging moves the map under the pin. A tap puts the pin where it landed, so nobody has to drag.
    let from = null;
    const unit = () => 1200 / inner.offsetWidth;
    el.addEventListener('pointerdown', e => {
      if (e.button || e.target.closest('button')) return;
      from = { x: e.clientX, y: e.clientY, pin: { ...view }, far: false };
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', e => {
      if (!from) return;
      const dx = e.clientX - from.x, dy = e.clientY - from.y;
      if (!from.far && Math.hypot(dx, dy) < 6) return;
      from.far = true; el.classList.add('dragging');
      go({ x: from.pin.x - dx * unit(), y: from.pin.y - dy * unit() }, false);
    });
    const drop = e => {
      if (!from) return;
      const tap = !from.far; from = null; el.classList.remove('dragging');
      if (e.type === 'pointercancel') return pin && go(pin);
      if (!tap) return go(pin);
      const r = inner.getBoundingClientRect();
      go({ x: (e.clientX - r.left) * unit(), y: (e.clientY - r.top) * unit() });
    };
    el.addEventListener('pointerup', drop); el.addEventListener('pointercancel', drop);
    const size = n => { const z = limit(zoom * n, .8, 2.6); say(z === zoom ? 'The map doesn’t go any further' : n > 1 ? 'Closer' : 'Further away'); zoom = z; draw(); };
    el.addEventListener('click', e => { const b = e.target.closest('[data-zoom]'); if (b) size(+b.dataset.zoom); });
    el.addEventListener('keydown', e => {
      const step = (e.shiftKey ? 60 : 12) / zoom, way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (way) { e.preventDefault(); go({ x: view.x + way[0] * step, y: view.y + way[1] * step }); }
      else if (e.key === '+' || e.key === '=') size(1.35);
      else if (e.key === '-') size(1 / 1.35);
    });
  }
  new ResizeObserver(draw).observe(el);
  return { go, others(list) { others = list; draw(); }, get pin() { return pin; }, show(p) { pin = p; draw(); } };
};
