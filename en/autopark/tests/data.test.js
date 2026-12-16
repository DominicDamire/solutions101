// node --test en/autopark/tests/*.test.js   Fails when a screen would open nearly empty, or the sample hires clash.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const code = [...html.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]).sort((a, b) => b.length - a.length)[0];
// the page's own code, with a page that does nothing: only the sample data is wanted
const none = new Proxy(function () { }, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? function* () { } : k === 'length' ? 0 : none, apply: () => none, construct: () => none, set: () => true });
const c = vm.createContext({ console, URLSearchParams, Intl, document: none, history: none, navigator: none, setTimeout() { }, clearTimeout() { }, setInterval() { }, addEventListener() { }, matchMedia: () => ({ matches: false, addEventListener() { } }), requestAnimationFrame() { }, getComputedStyle: () => none, fetch: () => Promise.reject(new Error('no network')), location: { search: '', hash: '', protocol: 'https:', hostname: 'example.com' }, localStorage: { getItem: () => null, setItem() { }, removeItem() { } } });
c.window = c; vm.runInContext(code, c);
const d = vm.runInContext('genDemo()', c), today = vm.runInContext('today()', c);
const back = n => vm.runInContext('addDays(today(),' + -n + ')', c);

test('every list has rows, and every machine and customer has been used', () => {
  for (const [k, n] of [['units', 10], ['clients', 15], ['contracts', 100], ['shifts', 1000], ['maint', 100], ['payments', 200]]) assert.ok(d[k].length >= n, k + ': ' + d[k].length);
  for (const u of d.units) assert.ok(d.contracts.some(x => x.unitId === u.id), u.name);
  for (const x of d.clients) assert.ok(d.contracts.some(k => k.clientId === x.id), x.name);
});
test('the calendar opens on a busy fortnight', () => {
  const busy = new Set(d.contracts.filter(x => x.status !== 'cancelled' && x.to >= back(7) && x.from <= back(-7)).map(x => x.unitId));
  assert.ok(busy.size >= d.units.length / 2, busy.size + ' machines out');
  assert.ok(d.shifts.filter(s => s.date > back(30) && s.date <= today).length >= 20);
});
test('no machine is hired to two customers on the same day', () => {
  for (const u of d.units) {
    const runs = d.contracts.filter(x => x.unitId === u.id && x.status !== 'cancelled').sort((a, b) => a.from < b.from ? -1 : 1);
    runs.forEach((x, i) => assert.ok(!i || runs[i - 1].to < x.from, u.name + ' ' + x.from));
  }
});
test('most machines have something booked from today on', () => {
  const ahead = new Set(d.contracts.filter(x => x.to >= today).map(x => x.unitId));
  assert.ok(ahead.size >= d.units.length - 2, ahead.size + ' of ' + d.units.length);
  assert.equal(new Set(d.contracts.map(x => x.no)).size, d.contracts.length, 'contract numbers');
});
test('older saved data only gains hires, and loses nothing', () => {
  const old = JSON.parse(JSON.stringify(d)); old.contracts = old.contracts.filter(x => !x.id.startsWith('ka'));
  const mine = { ...old.contracts[0], id: 'k_mine', no: 'HC-151/26', from: today, to: today, unitId: 'u2', status: 'active' }; old.contracts.push(mine);
  const was = JSON.stringify(old.contracts), n = old.contracts.length;
  c.old = old; vm.runInContext('bookAhead(old)', c);
  assert.ok(old.contracts.length >= n + 10);
  assert.equal(JSON.stringify(old.contracts.slice(0, n)), was);
  assert.equal(new Set(old.contracts.map(x => x.no)).size, old.contracts.length);
});
