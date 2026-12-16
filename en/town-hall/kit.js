/* Parts shared by every Demoford page, the town hall's and the council's: safe HTML, the browser database, questions and forms. */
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
const makeStore = (name, seed, sweep) => {
  let opening;
  const listeners = [], chan = 'BroadcastChannel' in window ? new BroadcastChannel(name) : null;
  const tell = () => listeners.forEach(f => f());
  if (chan) chan.onmessage = tell;
  const open = () => opening ||= new Promise((ok, no) => {
    const r = indexedDB.open(name, 1);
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
          if (stale(db)) { db = seed(Date.now()); wrote = true; }
          if (sweep(db, Date.now())) wrote = true;
          if (fn) { out = fn(db); db.touched = true; wrote = true; } else out = db;
          if (wrote) s.put(db, 'db');
        } catch (x) { err = x; t.abort(); }
      };
      // Say it is saved first: a fault in something that is only watching must not hide that.
      t.oncomplete = () => { ok(out); if (fn) { chan?.postMessage(1); tell(); } };
      t.onabort = () => no(err || t.error || new Error('The browser could not save this'));
    });
  };
  return {
    read: () => run(),
    write: fn => run(fn),
    reset: () => run(db => { const s = seed(Date.now()); for (const k of Object.keys(db)) delete db[k]; Object.assign(db, s); }),
    watch: f => listeners.push(f),
  };
};

const say = t => { const s = $('#say'); s.textContent = ''; setTimeout(() => { s.textContent = t; }, 60); };

// A yes or no question. The browser's own dialog keeps the keyboard inside and closes on Escape.
const ask = (title, text, yes) => new Promise(done => {
  if (!$('#ask')) document.body.insertAdjacentHTML('beforeend', '<dialog id="ask" aria-labelledby="ask-title"><h2 id="ask-title"></h2><p></p><div class="actions"><button type="button" class="button" value="yes"></button><button type="button" class="button line" value="">Go back</button></div></dialog>');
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
    list ? html`<select class="input" id="${id}" name="${id}"${a}>${opts(list, value)}</select>`
      : rows ? html`<textarea class="input" id="${id}" name="${id}" rows="${rows}"${a}>${value}</textarea>`
        : html`<input class="input" id="${id}" name="${id}" type="${type}" value="${value ?? ''}"${a}>`}</div>`;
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
