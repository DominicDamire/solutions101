// node --test en/auto-parts/tests/*.test.js   Fails when a visitor would find a bare shelf, or a photo that isn't there.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..'), lines = fs.readFileSync(path.join(dir, 'index.html'), 'utf8').split('\n');
const from = lines.findIndex(l => l.startsWith('window.CATS =')), to = lines.findIndex((l, i) => i > from && l.startsWith('</script'));
const w = {}; new Function('window', lines.slice(from, to).join('\n'))(w);
const PARTS = w.RAW.map(r => ({ id: r[0], cat: r[1], brand: r[2], name: r[3], no: r[4], price: r[5], old: r[6], qty: r[7], days: r[8], kind: w.kindOf(r[4]), fits: w.FITS[r[0]] }));
const cats = w.CATS.map(c => c[0]), inCat = (list, c) => list.filter(p => p.cat === c).length;

test('every category has at least 8 parts', () => {
  for (const c of cats) assert.ok(inCat(PARTS, c) >= 8, c + ': ' + inCat(PARTS, c));
});
test('every car, year and engine in the list has parts in every category, and at least 12 of its own', () => {
  for (const brand in w.CARS) for (const model in w.CARS[brand]) for (const year of w.yearsOf(brand, model)) for (const engine of w.enginesOf(brand, model, year)) {
    const own = PARTS.filter(p => p.fits.some(r => w.fitsRow(r, { brand, model, year, engine })));
    const any = PARTS.filter(p => p.fits[0][0] === 'Universal'), car = [brand, model, year, engine].join(' ');
    assert.ok(own.length >= 12, car + ': ' + own.length);
    for (const c of cats) assert.ok(inCat(own, c) + inCat(any, c) >= 3, car + ' ' + c + ': ' + (inCat(own, c) + inCat(any, c)));
  }
});
test('part numbers are unique, prices and stock make sense', () => {
  assert.equal(new Set(PARTS.map(p => p.no)).size, PARTS.length);
  for (const p of PARTS) assert.ok(p.price > 0 && (!p.old || p.old > p.price) && (p.qty > 0 ? p.days === 0 : p.days > 0), p.no);
  const inStock = PARTS.filter(p => p.qty > 0).length / PARTS.length;
  assert.ok(inStock > 0.7 && inStock < 1, 'in stock: ' + inStock);
});
test('every photo in the list is really there, and belongs to a part', () => {
  for (const k of w.PHOTOS) {
    assert.ok(fs.existsSync(path.join(dir, 'photos', k + '.webp')), k);
    assert.ok(PARTS.some(p => p.kind === k), k + ' is nobody’s photo');
  }
});
test('a shelf opens with parts that have a photo, and never two of a kind side by side while there is a choice', () => {
  const pop = new Map(w.RAW.map(r => [r[0], r[13]])), items = PARTS.map(p => ({ ...p, oem: p.no, pop: pop.get(p.id) })), photo = p => w.PHOTOS.includes(p.kind);
  for (const c of ['all', ...cats]) {
    const shelf = w.shopOrder(items.filter(p => c === 'all' || p.cat === c)), shown = shelf.filter(photo), first = shelf.slice(0, 12);
    assert.deepEqual(shelf.slice(0, shown.length).filter(p => !photo(p)), [], c + ': a part without a photo is ahead of one with');
    const kinds = new Set(shown.map(p => p.kind)).size;
    shown.forEach((p, i) => { if (i && shown[i - 1].kind === p.kind) assert.equal(new Set(shown.slice(i).map(x => x.kind)).size, 1, c + ': two of ' + p.kind + ' side by side at ' + i); });
    if (kinds) assert.equal(new Set(first.map(p => p.kind)).size >= Math.min(12, kinds), true, c + ': the first page repeats a kind too early');
  }
});
if (process.env.KINDS) for (const k of new Set(PARTS.map(p => p.kind))) if (!w.PHOTOS.includes(k)) {
  const of = PARTS.filter(p => p.kind === k); console.log('| `' + k + '.webp` | ' + of[0].name.split(' for ')[0] + ' | ' + of.length + ' | ' + of.slice(0, 3).map(p => p.no).join(', ') + ' |');
}
