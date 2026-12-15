"""Run: python3 en/town-hall/tests/browser.py [http://127.0.0.1:8882/en/town-hall/] [group ...]
Headless bundled Chromium. Each check names the acceptance criterion it proves."""
import csv, io, re, sys
from playwright.sync_api import sync_playwright

args = sys.argv[1:]
BASE = args.pop(0) if args and args[0].startswith('http') else 'http://127.0.0.1:8882/en/town-hall/'
SIZES = {'desktop': (1440, 900), 'tablet': (820, 1180), 'phone': (390, 844), 'small': (360, 740)}
PAGES = ['index', 'whats-on', 'whats-on.html?view=calendar', 'visit', 'rooms', 'archive', 'volunteer', 'booking', 'accessibility', 'staff', 'staff-event']
passed, failed = 0, []


def ok(name, cond, info=''):
    global passed
    if cond:
        passed += 1
    else:
        failed.append(name)
        print('FAIL', name, str(info)[:600])


def at(p):
    return BASE + (p if '.html' in p else p + '.html')


# Accessibility checks that run in the page. Contrast walks up to the first solid background.
AUDIT = r"""() => {
  const out = [], vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && !e.closest('.vh') && e.checkVisibility(); };
  const tag = e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className : '') + ' "' + (e.textContent || '').trim().slice(0, 30) + '"';
  const rgb = c => { const x = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); x.fillStyle = c; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data]; };
  const lum = c => { const v = c.slice(0, 3).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
  const bg = e => { for (; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c[3] === 255) return c; } return [255, 255, 255, 255]; };
  if (document.documentElement.lang !== 'en-GB') out.push('lang');
  if (document.querySelectorAll('h1').length !== 1) out.push('h1 count ' + document.querySelectorAll('h1').length);
  if (document.querySelectorAll('main').length !== 1) out.push('main');
  const ids = [...document.querySelectorAll('[id]')].map(e => e.id), twice = ids.filter((x, i) => ids.indexOf(x) !== i); if (twice.length) out.push('ids twice ' + twice);
  for (const e of document.querySelectorAll('[aria-describedby],[aria-labelledby],[aria-controls]')) for (const a of ['aria-describedby', 'aria-labelledby', 'aria-controls']) for (const i of (e.getAttribute(a) || '').split(' ').filter(Boolean)) if (!document.getElementById(i)) out.push(a + ' points nowhere: ' + i);
  const words = [...document.querySelectorAll('.logo span, .top nav a, .burger, .demo a, .demo button, .demo strong')].filter(vis).map(e => { const r = document.createRange(); r.selectNodeContents(e); return [e, r.getBoundingClientRect()]; });
  for (const [a, p] of words) for (const [b, q] of words) if (a !== b && p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) out.push('overlap ' + tag(a) + ' and ' + tag(b));
  for (const e of document.querySelectorAll('.when')) if (/[a-z][A-Z]/.test(e.innerText)) out.push('words run together ' + e.innerText);
  let last = 0; for (const h of document.querySelectorAll('h1,h2,h3,h4')) { if (!h.checkVisibility()) continue; const n = +h.tagName[1]; if (n > last + 1) out.push('heading jump at ' + tag(h)); last = n; }
  for (const e of document.querySelectorAll('input,select,textarea')) if (!(e.labels?.length || e.getAttribute('aria-label'))) out.push('no label ' + tag(e));
  for (const e of document.querySelectorAll('a,button')) if (e.checkVisibility() && !(e.textContent.trim() || e.getAttribute('aria-label'))) out.push('no name ' + tag(e));
  for (const e of document.querySelectorAll('svg,img')) if (!e.closest('[aria-hidden=true]') && !(e.getAttribute('role') === 'img' && e.getAttribute('aria-label'))) out.push('picture ' + tag(e));
  for (const e of document.querySelectorAll('a,button,input,select,textarea')) { if (!vis(e) || e.classList.contains('skip')) continue; const r = e.getBoundingClientRect(); const inline = e.tagName === 'A' && getComputedStyle(e).display === 'inline' && e.parentElement.textContent.trim().length > e.textContent.trim().length + 8; if ((r.width < 24 || r.height < 24) && !inline) out.push(`target ${Math.round(r.width)}x${Math.round(r.height)} ` + tag(e)); }
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode());) { const e = n.parentElement; if (!n.data.trim() || /SCRIPT|STYLE|TITLE|NOSCRIPT|OPTION/.test(e.tagName) || e.closest('svg,.poster,.skip') || !vis(e)) continue; const s = getComputedStyle(e), big = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.66 && +s.fontWeight >= 700), r = ratio(rgb(s.color), bg(e)); if (r < (big ? 3 : 4.5)) out.push('contrast ' + r.toFixed(2) + ' ' + tag(e)); }
  for (const e of document.querySelectorAll('input,select,textarea')) if (vis(e) && getComputedStyle(e).opacity > 0) { const r = ratio(rgb(getComputedStyle(e).borderTopColor), bg(e.parentElement)); if (r < 3) out.push('edge ' + r.toFixed(2) + ' ' + tag(e)); }
  return [...new Set(out)]; }"""
def until(g, js, seconds=15):
    """Wait for an expression to be true. The pages' own security policy blocks Playwright's usual way."""
    for _ in range(seconds * 20):
        try:
            if g.evaluate('() => !!(' + js + ')'): return
        except Exception as e:
            if 'navigat' not in str(e) and 'destroyed' not in str(e): raise
        g.wait_for_timeout(50)
    raise TimeoutError(js)


WIDE = "() => document.documentElement.scrollWidth - document.documentElement.clientWidth"


class Run:
    def __init__(self, br):
        self.br, self.errors, self.outside = br, [], []

    def ctx(self, size='desktop', **kw):
        w, h = SIZES.get(size, size)
        c = self.br.new_context(viewport={'width': w, 'height': h}, locale='en-GB', accept_downloads=True, **kw)
        c.on('weberror', lambda e: self.errors.append(str(e.error)))
        c.on('console', lambda m: self.errors.append(m.text) if m.type == 'error' else None)
        c.on('request', lambda r: self.outside.append(r.url) if not r.url.startswith((BASE, 'data:', 'blob:')) else None)
        return c

    def open(self, c, p):
        g = c.new_page()
        self.go(g, p)
        return g

    def go(self, g, p):
        g.goto(at(p))
        self.ready(g)

    def ready(self, g):
        until(g, "document.querySelector('h1') && !document.querySelector('.wait') && !/Loading/.test(document.querySelector('#count')?.textContent || '')")


def find(g, rule):
    """Find a seeded event by a rule, so the tests don't depend on today's date."""
    return g.evaluate("async () => { const db = await Store.read(), n = Date.now(); return db.events.find(e => " + rule + ").id }")


def details(g, name='Robin Test', email='robin@example.com'):
    g.fill('#name', name); g.fill('#email', email); g.click('text=Continue')


def pages(r):
    for size in [*SIZES, (320, 640)]:
        c = r.ctx(size)
        g = r.open(c, 'index')
        ids = {k: find(g, v) for k, v in {'paid': "e.title==='Saturday Night Ceilidh'", 'full': "e.status==='published' && Hall.left(db,e)===0 && !Hall.started(e,n)", 'off': "e.status==='cancelled'", 'free': "e.free && e.status==='published'"}.items()}
        every = PAGES + [f'event.html?id={ids["paid"]}', f'event.html?id={ids["full"]}', f'event.html?id={ids["off"]}', f'book.html?id={ids["paid"]}', f'book.html?id={ids["full"]}', 'booking.html?ref=TH-DEMO42', f'staff-event.html?id={ids["paid"]}', f'staff-door.html?id={ids["full"]}']
        titles = set()
        for p in every:
            r.go(g, p)
            w = g.evaluate(WIDE)
            ok(f'E5 E10 {size} {p} no sideways scroll', w <= 0, w)
            bad = g.evaluate(AUDIT)
            ok(f'E2 E3 E4 E6 {size} {p}', not bad, bad)
            titles.add(g.title())
            if size == 'desktop':
                ok(f'D3 {p} notice', g.locator('.demo').inner_text().startswith('Demo: invented data') and g.locator('#reset').is_visible())
                for a in g.eval_on_selector_all('a[href]', "x => [...new Set(x.map(a => a.href))]"):
                    if a.startswith(BASE):
                        links.add(a.split('#')[0])
                        if '#' in a:
                            anchors.add(a)
        ok(f'E2 {size} titles differ', len(titles) >= len(every) - 3, titles)
        if size == 'desktop':
            for a in sorted(links):
                ok(f'D2 {a}', c.request.get(a).ok)
            for a in sorted(x for x in anchors if 'visit.html#' in x):
                ok(f'D2 {a}', c.request.get(a).ok and f'id="{a.split("#")[1]}"' in c.request.get(a).text())
            for p, words in {'rooms': 'Coming next in this demo', 'archive': 'Coming later in this demo', 'volunteer': 'Coming later in this demo'}.items():
                r.go(g, p); ok(f'D2 {p} says so', words in g.inner_text('main'))
            r.go(g, 'visit'); t = g.inner_text('main')
            ok('D1 all five parts', all(h in t for h in ['Opening times', 'Getting here', 'Access', 'Toilets', 'Quiet times']))
        c.close()


links, anchors = set(), set()


def listing(r):
    c = r.ctx(); g = r.open(c, 'index')
    ok('A1 home', g.locator('#next li').count() == 4 and re.search(r'Open|Closed', g.inner_text('#open')))
    r.go(g, 'whats-on')
    n = int(g.inner_text('#count').split()[0])
    ok('A2 list first', n >= 12 and g.locator('.rows .row').count() == n)
    g.check('#kind-talks')
    g.wait_for_url('**kind=talks**')
    m = int(g.inner_text('#count').split()[0])
    ok('A3 filter', 0 < m < n and g.locator('.row').count() == m)
    until(g, "document.querySelector('#say').textContent.includes('event')")
    ok('A3 announced', g.inner_text('#say') == g.inner_text('#count'))
    g.click('[data-view=calendar]')
    ok('A2 filter kept in calendar', 'kind=talks' in g.url and g.locator('.cal').is_visible())
    g.go_back(); g.go_back(); until(g, f"document.querySelector('#count').textContent.startsWith('{n} ')")
    ok('A4 Back undoes a filter', g.is_checked('#kind-all'))
    r.go(g, 'whats-on.html?free=1&access=bsl')
    ok('A4 address sets filters', g.is_checked('#free') and g.input_value('#access') == 'bsl')
    r.go(g, 'whats-on.html?kind=make&access=bsl')
    ok('A5 nothing matches', 'Nothing matches' in g.inner_text('#results'))
    g.click('#clear'); ok('A5 cleared', g.inner_text('#count').startswith(f'{n} '))
    r.go(g, 'whats-on.html?view=calendar&month=1999-99&kind=<b>')
    ok('A4 silly address is harmless', g.locator('.cal').is_visible() and g.is_checked('#kind-all') and g.inner_text('#count')[0] != '0', g.inner_text('#count'))
    total = 0
    r.go(g, 'whats-on.html?view=calendar')
    for _ in range(6):
        total += g.locator('.cal li').count(); g.click('[data-month] >> nth=1')
    ok('A2 calendar holds the same events as the list', total == n, (total, n))
    d = find(g, "e.status==='draft'")
    r.go(g, f'event.html?id={d}'); ok('A7 draft hidden', 'can’t find' in g.inner_text('h1'))
    r.go(g, f'book.html?id={d}'); ok('A7 draft not bookable', 'can’t find' in g.inner_text('h1'))
    for rule, word in [("e.status==='cancelled'", 'cancelled'), ("Hall.ended(e,n)&&e.date", 'already started')]:
        i = find(g, rule)
        r.go(g, f'event.html?id={i}'); ok(f'A7 {word} event has no booking', g.locator('main a[href^="book.html"]').count() == 0)
        r.go(g, f'book.html?id={i}'); ok(f'A7 {word} booking page', word in g.inner_text('main'))
    c.close()


def booking(r):
    c = r.ctx('phone'); g = r.open(c, 'index')
    paid = find(g, "e.title==='Saturday Night Ceilidh'")
    r.go(g, f'event.html?id={paid}')
    ok('A6 event facts', all(x in g.inner_text('main') for x in ['7pm to 10pm', 'Assembly Room', 'Concession', '£9', 'Access', 'Essential companion']))
    g.click('text=Book tickets'); r.ready(g)
    g.click('text=Continue')
    ok('B6 list takes focus', g.evaluate("document.activeElement.className") == 'problem' and 'at least one ticket' in g.inner_text('.problem'))
    ok('B6 title says error', g.title().startswith('Error: '))
    g.click('.problem a'); ok('B6 link goes to the field', g.evaluate("document.activeElement.id") == 'q-full')
    g.select_option('#q-companion', '1'); g.click('text=Continue')
    ok('B2 companion alone refused', 'needs another ticket' in g.inner_text('.problem'))
    g.select_option('#q-full', '1'); g.select_option('#q-conc', '1')
    ok('B1 running total', g.inner_text('#total') == '£21 for 3 tickets', g.inner_text('#total'))
    g.click('text=Continue'); g.wait_for_selector('#name')
    ok('E1 focus moves to the new step', g.evaluate("document.activeElement.tagName") == 'H1')
    g.click('text=Continue')
    ok('B6 both mistakes listed', g.locator('.problem li').count() == 2 and g.locator('.field .error').count() == 2)
    g.fill('#needs', '<img src=x onerror=alert(1)> front row')
    details(g, '<b>Robin</b> & Co', 'robin@example.com'); g.wait_for_selector('.pretend')
    ok('B5 pretend payment, no card fields', 'takes no money' in g.inner_text('.pretend') and g.locator('main input').count() == 0)
    ok('F1 typed text stays text', '<b>Robin</b> & Co' in g.inner_text('.summary') and g.locator('.summary b, .summary img').count() == 0)
    g.reload(); g.wait_for_selector('.pretend'); ok('B6 refresh keeps everything', 'robin@example.com' in g.inner_text('.summary'))
    g.evaluate("() => { const b = document.querySelector('.button.big'); b.click(); b.click(); }")
    g.wait_for_url('**/booking.html?ref=TH-**'); r.ready(g)
    ok('B7 confirmation', 'You’re booked' in g.inner_text('h1') and re.search(r'TH-[A-Z0-9]{6}', g.inner_text('.ref')))
    ref = g.inner_text('.ref')
    ok('B11 one booking from two presses', g.evaluate("async () => (await Store.read()).bookings.filter(b => b.email === 'robin@example.com').length") == 1)
    r.go(g, 'booking'); g.fill('#ref', ref.lower()); g.fill('#email', 'wrong@example.com'); g.click('text=Find booking')
    g.wait_for_selector('.problem'); ok('B8 wrong email refused', 'can’t find' in g.inner_text('.problem'))
    g.fill('#email', 'ROBIN@example.com'); g.click('text=Find booking'); g.wait_for_selector('#change')
    g.select_option('#q-companion', '0'); g.select_option('#q-full', '0')
    ok('B8 difference shown first', g.inner_text('#diff') == '£12 to refund', g.inner_text('#diff'))
    g.click('text=Change booking'); g.wait_for_selector('#done')
    ok('B8 changed', '1 × concession' in g.inner_text('.summary') and g.evaluate("document.activeElement.id") == 'done')
    g.click('#cancel'); ok('E1 dialog takes focus', g.evaluate("document.activeElement.textContent") == 'Go back')
    g.keyboard.press('Escape'); ok('E1 Escape closes, focus returns', g.evaluate("document.activeElement.id") == 'cancel')
    g.click('#cancel'); g.click('#ask [value=yes]'); until(g, "document.querySelector('h1').textContent.includes('cancelled')")
    ok('B8 cancelled and refunded', '£9' in g.inner_text('.summary') and 'Refunded' in g.inner_text('.summary'))
    free = find(g, "e.free && e.status==='published' && !Hall.started(e,n)")
    r.go(g, f'book.html?id={free}'); g.select_option('#q-free', '2'); g.click('text=Continue'); g.wait_for_selector('#name'); details(g); g.wait_for_selector('.summary')
    ok('B5 free skips payment', g.locator('.pretend').count() == 0); g.click('text=Confirm booking'); g.wait_for_url('**/booking.html?ref=TH-**')
    c.close()


def clash(r):
    """Two windows race for the last places, then a freed place goes down the waiting list."""
    c = r.ctx(); a = r.open(c, 'index')
    # Through the staff form's own rule: leave exactly one place.
    i = a.evaluate("""async () => { const db = await Store.read(), e = db.events.find(e => e.title === 'Who Built Demoford?');
      await Store.write(d => { const x = Hall.toForm(Hall.findEvent(d, e.id)); x.capacity = Hall.sold(d, x) + 1; return Hall.saveEvent(d, x, Date.now()); }); return e.id; }""")
    b = r.open(c, 'index')
    for g, n in [(a, 'Ada One'), (b, 'Bo Two')]:
        r.go(g, f'book.html?id={i}'); g.select_option('#q-full', '1'); g.click('text=Continue'); g.wait_for_selector('#name'); details(g, n, n.split()[0].lower() + '@example.com'); g.wait_for_selector('.pretend')
    press = "() => { document.querySelector('.button.big').click(); }"
    a.evaluate(press); b.evaluate(press)
    won = lost = None
    for g in (a, b):
        until(g, "location.pathname.includes('booking') && document.querySelector('.ref') || document.querySelector('.problem')")
    for g in (a, b):
        if g.locator('.problem').count(): lost = g
        else: won = g
    ok('B4 one wins, one is refused', won and lost)
    ok('B4 the loser keeps what they typed and pays nothing', 'Nothing has been charged' in lost.inner_text('.problem') and re.search('Ada One|Bo Two', lost.inner_text('.summary')))
    ok('B4 never oversold', a.evaluate("async i => { const db = await Store.read(), e = Hall.findEvent(db, i); return Hall.sold(db, e) === e.capacity }", i))
    # Twenty writes at the same moment, ten from each window, for seven places.
    f = a.evaluate("async () => { const db = await Store.read(), e = db.events.find(e => e.title === 'Voices from the Mill'); await Store.write(d => { const x = Hall.toForm(Hall.findEvent(d, e.id)); x.capacity = Hall.sold(d, x) + 7; return Hall.saveEvent(d, x, Date.now()); }); return e.id }")
    b2, b3 = r.open(c, 'index'), r.open(c, 'index')
    many = "i => { window.race = Promise.allSettled(Array.from({ length: 10 }, (_, k) => Store.write(d => Hall.book(d, { eventId: i, qty: { free: 1 }, name: 'Race ' + k, email: 'r@example.com', key: crypto.randomUUID() }, Date.now())))).then(r => r.filter(x => x.status === 'fulfilled').length); }"
    b2.evaluate(many, f); b3.evaluate(many, f)
    n = b2.evaluate("() => window.race") + b3.evaluate("() => window.race")
    ok('B4 twenty at once for seven places', n == 7, n)
    b2.close(); b3.close()
    # Waiting list.
    lost.click('text=join the waiting list'); r.ready(lost)
    ok('B9 details carried over', lost.input_value('#w-name') in ('Ada One', 'Bo Two'))
    lost.click('button:has-text("Join the waiting list")'); lost.wait_for_url('**/booking.html?ref=WL-**'); r.ready(lost)
    ok('B9 on the list', 'first in line' in lost.inner_text('main'), lost.inner_text('main'))
    won.click('#cancel'); won.click('#ask [value=yes]')
    until(lost, "document.querySelector('h1').textContent.includes('come free')")
    ok('B10 the offer appears in the other window', True)
    r.go(won, f'event.html?id={i}'); ok('B10 not on general sale', 'Sold out' in won.inner_text('main'))
    lost.click('text=Book these places'); r.ready(lost)
    lost.select_option('#q-full', '1'); lost.click('text=Continue'); lost.wait_for_selector('#name'); lost.click('text=Continue'); lost.wait_for_selector('.pretend'); lost.click('.button.big')
    lost.wait_for_url('**/booking.html?ref=TH-**'); r.ready(lost); ok('B10 offer taken up', 'You’re booked' in lost.inner_text('h1'))
    c.close()


def staff(r):
    c = r.ctx(); v = r.open(c, 'whats-on'); g = r.open(c, 'staff')
    ok('C1 marked as a demo', 'staff sign in here' in g.inner_text('main') and g.locator('.demo a[aria-current]').inner_text() == 'Staff side')
    with g.expect_download() as d:
        g.click('#file')
    rows = list(csv.reader(io.StringIO(open(d.value.path(), newline='').read())))
    net = sum((1 if x[0] == 'BR' else -1) * (round(float(x[7]) * 100) + round(float(x[9]) * 100)) for x in rows[1:])
    shown = round(float(g.inner_text('#net strong').replace('£', '').replace(',', '')) * 100)
    ok('C10 file total is the screen total', net == shown and len(rows) > 50, (net, shown))
    ok('C10 no names', not re.search('example.com|Sam', str(rows)))
    g.click('main >> text=Add an event'); r.ready(g); g.click('text=Publish'); g.wait_for_selector('.problem')
    ok('C2 empty form explains itself', g.locator('.problem li').count() >= 5 and g.evaluate("document.activeElement.className") == 'problem', g.inner_text('.problem'))
    bad = g.evaluate(AUDIT); ok('E2 E3 E4 form with errors', not bad, bad)
    evil = '"><script>window.hacked=1</script><img src=x onerror="window.hacked=1">'
    day = g.evaluate("() => { let d = Hall.addDays(Hall.uk(Date.now()).date, 9); while (!Hall.hours(d)) d = Hall.addDays(d, 1); return d }")
    for k, t in {'title': 'Owl Night ' + evil, 'strap': evil, 'about': 'Look up.\n\n' + evil, 'age': evil, 'date': day, 'start': '05:10', 'end': '06:20', 'capacity': '2', 'full': '7.50', 'conc': '5'}.items():
        g.fill('#' + k, t)
    g.select_option('#room', 'workshop'); g.check('#a-bsl'); g.select_option('#art', 'lamp'); g.select_option('#inks', 'green')
    ok('C3 preview', 'Owl Night' in g.inner_text('#preview') and '£5 to £7.50' in g.inner_text('#preview') and 'BSL' in g.inner_text('#preview'), g.inner_text('#preview'))
    n = v.locator('.row').count()
    g.click('button:has-text("Save as a draft")'); g.wait_for_selector('#done p'); ok('C4 draft is private', v.locator('.row').count() == n and 'can’t see it' in g.inner_text('#done'))
    g.click('button:has-text("Publish")'); g.wait_for_selector('#done p:has-text("Published")')
    until(v, f"document.querySelectorAll('.row').length === {n + 1}")
    ok('C4 shows at once in the other window', 'Owl Night' in v.inner_text('#results'))
    g.click('#done a'); r.ready(g); new = g.url.split('id=')[1]
    ok('F1 nothing typed by staff runs', 'window.hacked' in g.inner_text('main') and g.evaluate('window.hacked') is None and v.evaluate('window.hacked') is None)
    g.evaluate("i => Store.write(d => Hall.book(d, { eventId: i, qty: { full: 2 }, name: '=cmd()', email: 'a@example.com', key: 'z' }, Date.now()))", new)
    r.go(g, f'staff-event.html?id={new}'); g.fill('#capacity', '1'); g.click('text=Save changes'); g.wait_for_selector('.problem'); ok('C5 not below sold', '2 places are already sold' in g.inner_text('.problem'))
    g.fill('#capacity', '3'); g.click('text=Save changes'); g.wait_for_selector('#done p'); ok('C5 more places', 'Changes saved' in g.inner_text('#done'))
    r.go(g, f'staff-door.html?id={new}'); g.click('[data-ref]'); until(g, "document.querySelector('#here').textContent === '2'")
    ok('C9 arrivals, focus kept', g.evaluate("document.activeElement.dataset.ref?.startsWith('TH-')") and '=cmd()' in g.inner_text('.door'))
    r.go(g, f'staff-event.html?id={new}'); g.click('#cancel'); g.wait_for_selector('#ask[open]'); ok('C7 says what it costs', '£15' in g.inner_text('#ask')); g.click('#ask [value=yes]'); g.wait_for_selector('#done p'); ok('C7 cancelled', 'refunds made' in g.inner_text('#done'))
    until(v, "[...document.querySelectorAll('.row')].some(r => /Owl Night/.test(r.textContent) && /Cancelled/.test(r.textContent))")
    r.go(g, f'staff-event.html?copy={new}'); ok('C2 copy', g.input_value('#title').startswith('Owl Night') and g.input_value('#date') == '')
    g.evaluate("window.onbeforeunload = null"); g.click('#reset'); g.click('#ask [value=yes]'); g.wait_for_url('**/staff.html'); r.ready(g)
    ok('D3 reset', 'Owl Night' not in g.inner_text('main'))
    c.close()


def keyboard(r):
    """Book with the keyboard alone, at phone size, and look at focus on every stop."""
    c = r.ctx('small', reduced_motion='reduce'); g = r.open(c, 'index')
    g.keyboard.press('Tab'); ok('E2 skip link first', g.evaluate("document.activeElement.textContent") == 'Skip to main content' and g.evaluate("document.activeElement.getBoundingClientRect().top") >= 0)
    g.keyboard.press('Enter'); ok('E2 skip link works', g.evaluate("document.activeElement.id") == 'main')
    for p in ['index', 'whats-on', 'booking.html?ref=TH-DEMO42', 'staff-event']:
        r.go(g, p); seen, bad = 0, []
        for _ in range(90):
            g.keyboard.press('Tab')
            s = g.evaluate("""() => { const e = document.activeElement; if (e === document.body) return null; const t = e.matches('#kinds input') ? e.nextElementSibling : e, s = getComputedStyle(t), r = e.getBoundingClientRect(), x = Math.min(innerWidth - 1, Math.max(0, r.x + Math.min(r.width / 2, 20))), y = (Math.max(0, r.top) + Math.min(innerHeight, r.bottom)) / 2, top = document.elementFromPoint(x, y);
              return { n: e.id || e.textContent.trim().slice(0, 30), ring: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2, inView: r.bottom > 0 && r.top < innerHeight, clear: !!top && (e.contains(top) || top.contains(e) || top.matches('label') || e.parentElement.contains(top)) } }""")
            if not s: break
            seen += 1
            if not (s['ring'] and s['inView'] and s['clear']): bad.append(s)
        ok(f'E1 {p} focus seen at {seen} stops', seen > 5 and not bad, bad)
    r.go(g, 'index'); g.focus('.burger'); g.keyboard.press('Enter'); ok('E1 menu opens', g.get_attribute('.burger', 'aria-expanded') == 'true' and g.locator('#menu').is_visible())
    i = find(g, "e.title==='Saturday Night Ceilidh'"); r.go(g, f'book.html?id={i}')
    g.focus('#q-full'); g.keyboard.type('1'); g.keyboard.press('Tab')
    for _ in range(3): g.keyboard.press('Tab')
    g.keyboard.press('Enter'); g.wait_for_selector('#name')
    for t in ['Key Board', 'key@example.com', '', '']:
        g.keyboard.press('Tab'); g.keyboard.type(t)
    g.keyboard.press('Tab'); g.keyboard.press('Enter'); g.wait_for_selector('.pretend')
    for _ in range(3): g.keyboard.press('Tab')
    g.keyboard.press('Enter'); g.wait_for_url('**/booking.html?ref=TH-**'); ok('E1 booked by keyboard', True)
    ok('E7 no movement', g.evaluate("getComputedStyle(document.querySelector('a')).transitionDuration") in ('0s', ''))
    r.go(g, f'event.html?id={i}')
    g.add_style_tag(content='*{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p{margin-bottom:2em!important}')
    ok('E5 wider text spacing still fits', g.evaluate(WIDE) <= 0, g.evaluate(WIDE))
    c.close()


def opening(r):
    """The opening line on the real pages at fixed times, on a computer set to New York time."""
    for at_time, text in [
        ('2026-12-15T09:59:00Z', 'Opens today at 10am'),
        ('2026-12-15T10:00:00Z', 'Open now until 5pm'),
        ('2026-12-15T22:44:00Z', 'Closed now. Open tomorrow from 10am'),
        ('2026-12-14T12:00:00Z', 'Closed today. Open tomorrow from 10am'),
        ('2026-12-20T16:30:00Z', 'Closed now. Open again on Tuesday 22 December from 10am'),
        ('2027-03-28T09:30:00Z', 'Opens today at 11am'),
        ('2027-03-28T10:30:00Z', 'Open now until 4pm'),
        ('2027-03-30T09:30:00Z', 'Open now until 5pm'),
        ('2027-03-30T16:30:00Z', 'Closed now. Open tomorrow from 10am'),
        ('2027-10-31T10:30:00Z', 'Opens today at 11am'),
    ]:
        c = r.ctx(timezone_id='America/New_York'); g = c.new_page(); g.clock.set_fixed_time(at_time)
        for p in ['index', 'visit']:
            r.go(g, p); ok(f'A1 {p} at {at_time}', g.inner_text('#open') == text, g.inner_text('#open'))
        c.close()
    c = r.ctx(); g = c.new_page(); g.clock.install(time='2026-12-15T16:59:50Z'); r.go(g, 'index')
    ok('A1 open just before five', g.inner_text('#open') == 'Open now until 5pm')
    g.clock.run_for(30000); ok('A1 turns to closed while the page is open', g.inner_text('#open').startswith('Closed now'), g.inner_text('#open'))
    c.close()


GROUPS = {'opening': opening, 'pages': pages, 'listing': listing, 'booking': booking, 'clash': clash, 'staff': staff, 'keyboard': keyboard}
with sync_playwright() as p:
    br = p.chromium.launch()
    r = Run(br)
    for name in args or GROUPS:
        try:
            GROUPS[name](r)
        except Exception as e:
            ok(f'{name} ran to the end', False, str(e))
    ok('F2 nothing from any other site', not r.outside, r.outside[:5])
    ok('no page errors', not r.errors, r.errors[:8])
    br.close()
print(f'{passed} passed, {len(failed)} failed')
sys.exit(bool(failed))
