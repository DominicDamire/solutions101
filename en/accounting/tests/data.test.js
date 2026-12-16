// node --test en/accounting/tests/*.test.js   Fails when a list is nearly empty or a name or number is used twice.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const part = (a, b) => { const i = html.indexOf(a); return html.slice(i, html.indexOf(b, i)); };
const round2 = n => Math.round(n * 100) / 100;
const { CUSTOMERS, SUPPLIERS, LEDGER, TODAY, RATES } = new Function('round2',
  part('const TODAY=', '\n') + '\n' + part('function todayISO', '\nfunction nowStamp') + '\n' + part('const CUSTOMERS=', 'function balances(') +
  ';return {CUSTOMERS,SUPPLIERS,LEDGER,TODAY,RATES}')(round2);

test('both lists are long enough to scroll, with no repeats', () => {
  assert.ok(CUSTOMERS.length >= 40 && SUPPLIERS.length >= 20);
  const all = CUSTOMERS.concat(SUPPLIERS);
  for (const k of ['name', 'bin']) assert.equal(new Set(all.map(x => x[k])).size, all.length, k);
  for (const s of SUPPLIERS) assert.ok(s.acc_2100_kt || s.acc_1103_dt, s.name);
  for (const s of SUPPLIERS) assert.ok(!s.cur || RATES[s.cur], s.name);
});
test('open documents add up to each balance, and none is dated after today', () => {
  for (const cp of CUSTOMERS.concat(SUPPLIERS)) {
    const docs = LEDGER.filter(r => r.counterparty.bin === cp.bin).flatMap(r => r.documents);
    const want = ['acc_1100_dt', 'acc_2100_kt', 'acc_2110_kt', 'acc_1103_dt'].reduce((s, k) => s + (cp[k] || 0), 0);
    assert.ok(Math.abs(docs.filter(d => !d.cleared).reduce((s, d) => s + d.amount, 0) - want) < 0.01, cp.name);
    assert.ok(docs.every(d => d.date <= TODAY), cp.name);
  }
});
test('the dashboard opens on a healthy figure: owed to us is more than we owe', () => {
  const net = CUSTOMERS.concat(SUPPLIERS).reduce((s, c) => s + (c.acc_1100_dt || 0) + (c.acc_1103_dt || 0) - (c.acc_2100_kt || 0) - (c.acc_2110_kt || 0), 0);
  assert.ok(net > 40000, 'net position ' + net.toFixed(2));
  if (process.env.SHOW) console.log('net position', net.toFixed(2));
});
