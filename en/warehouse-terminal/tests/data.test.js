// node --test en/warehouse-terminal/tests/*.test.js   Fails when one of the office lists is nearly empty.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const code = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]).find(s => s.includes('  pastCounts(db){'));
const Component = new Function('DCLogic', 'window', 'localStorage', 'React', code + ';return Component')(class { }, {}, { getItem: () => null, setItem() { } }, {});
const app = new Component(), db = app.gen();

test('every office list has something to look at', () => {
  assert.ok(db.skus.length >= 30 && db.receipts.length >= 30 && db.orders.length >= 50 && db.log.length >= 100);
  assert.ok(db.acts.length >= 10, 'stock counts: ' + db.acts.length);
  assert.ok(db.orders.filter(o => o.st === 'NEW').length >= 3 && db.receipts.some(r => r.st === 'NEW'));
  const used = new Set(db.stock.filter(s => s.q > 0).map(s => s.c));
  assert.ok(used.size >= db.cells.length * 0.4, 'locations in use: ' + used.size + ' of ' + db.cells.length);
});
test('stock counts sit in the right zone, each has its line in the history, newest last', () => {
  const zone = Object.fromEntries(db.skus.map(s => [s.id, s.z])), cells = Object.fromEntries(db.cells.map(c => [c.id, c.z]));
  db.acts.forEach((a, i) => {
    const l = a.lines[0], line = db.log.find(e => e.doc === a.no);
    assert.equal(cells[a.cell], zone[l.s], a.no);
    assert.equal(line.q, l.fact - l.book, a.no);
    assert.ok(!i || db.acts[i - 1].date < a.date, a.no);
  });
  const iso = ts => ts.slice(6, 10) + ts.slice(3, 5) + ts.slice(0, 2) + ts.slice(10);
  assert.ok(db.log.every((e, i) => !i || iso(db.log[i - 1].ts) >= iso(e.ts)), 'history runs newest first');
});
test('no product is left with less than nothing', () => assert.ok(db.stock.every(s => s.q >= 0)));
test('data saved before the older counts existed gets them, and keeps what the visitor did', () => {
  const old = JSON.parse(JSON.stringify(db)), mine = { id: 'ACT-02', no: 'SC-9002', date: '2026-12-16', cell: 'A-01-1-01', who: 'Me', st: 'APPLIED', lines: [{ s: db.skus[0].id, b: null, book: 5, fact: 4 }] };
  old.acts = old.acts.filter(a => a.no === 'SC-9001').concat(mine); old.log = old.log.filter(e => !/^SC-(89|9000)/.test(e.doc)); old.stock[0].q = 7;
  app.pastCounts(old); app.pastCounts(old);
  assert.equal(old.acts.length, 13);
  assert.deepEqual(old.acts.at(-1), mine);
  assert.equal(old.stock[0].q, 7);
  assert.equal(old.log.length, db.log.length);
});
