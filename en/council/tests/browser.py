"""Run: python3 en/council/tests/browser.py [http://localhost:8899/en/council/] [group ...]
Headless bundled Chromium. Each check names the acceptance criterion it proves."""
import pathlib, re, sys
from playwright.sync_api import sync_playwright
HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / 'town-hall' / 'tests'))
from checks import AUDIT, WIDE, until

args = sys.argv[1:]
BASE = args.pop(0) if args and args[0].startswith('http') else 'http://localhost:8899/en/council/'
ROOT = BASE.split('/council/')[0] + '/'
SIZES = {'desktop': (1440, 900), 'phone': (390, 844)}
DAY = '2026-12-16T12:00:00Z'
PAGES = ['index', 'report', 'report.html?kind=bin', 'bins', 'search', 'search.html?q=bin', 'search.html?q=zxqv', 'service.html?p=pay-your-council-tax-bill', 'service.html?p=polski', 'service.html?p=nope', 'problem', 'staff', 'about']
IMG = HERE.parent / 'img'
passed, failed = 0, []


def ok(name, cond, info=''):
    global passed
    if cond: passed += 1
    else: failed.append(name); print('FAIL', name, '|', str(info)[:700], flush=True)


def at(p): return BASE + (p if '.html' in p else p + '.html')


# On top of the shared checks: text of 18px or more, and something at least 44px tall to press. Links inside a sentence are let off.
MORE = r"""() => { const out = [], vis = e => e.checkVisibility() && e.getBoundingClientRect().width > 1 && !e.closest('.vh'), tag = e => e.tagName + ' "' + e.textContent.trim().slice(0, 30) + '"';
  const px = parseFloat(getComputedStyle(document.body).fontSize); if (px < 18) out.push('body text ' + px);
  if (document.querySelector('.demo').textContent !== 'Demo website. Demoford is not a real place.' || document.querySelector('.demo').getBoundingClientRect().top + scrollY > 1) out.push('demo line');
  for (const e of document.querySelectorAll('a,button,summary,.input,label.other,label.kind')) { if (!vis(e) || e.classList.contains('skip')) continue;
    const r = e.getBoundingClientRect(), after = getComputedStyle(e, '::after'), grow = after.position === 'absolute' && after.content !== 'none' ? -parseFloat(after.top) * 2 : 0;
    const sentence = getComputedStyle(e).display === 'inline' && e.parentElement.textContent.trim().length > e.textContent.trim().length + 8;
    if (!sentence && r.height + grow < 43.5) out.push(`press ${Math.round(r.height + grow)} ` + tag(e)); }
  for (const e of document.querySelectorAll('[href="#"],a:not([href])')) out.push('dead ' + tag(e));
  const w = document.documentElement.clientWidth; for (const e of document.querySelectorAll('main *, header *, footer *')) { const r = e.getBoundingClientRect(); if (vis(e) && !e.closest('.map') && e.children.length === 0 && e.textContent.trim() && (r.right > w + 1 || r.left < -1)) out.push('off the side ' + tag(e)); }
  for (const e of document.querySelectorAll('.plate')) if (vis(e) && e.scrollWidth > e.clientWidth + 1) out.push('sign too narrow ' + tag(e));
  return [...new Set(out)]; }"""
READY = """document.querySelector('h1') && document.querySelector('footer') && !/Looking/.test(document.querySelector('.answers')?.textContent || '')
  && !(['home', 'staff'].includes(document.body.dataset.page) && !document.querySelector('.listing li')) && !(document.body.dataset.page === 'report' && !document.querySelector('#near p'))"""


class Run:
    def __init__(self, br): self.br, self.errors, self.outside = br, [], []

    def ctx(self, size='desktop', day=DAY, **kw):
        w, h = SIZES.get(size, size)
        c = self.br.new_context(viewport={'width': w, 'height': h}, locale='en-GB', **kw)
        c.on('weberror', lambda e: self.errors.append(str(e.error)))
        c.on('console', lambda m: self.errors.append(m.text) if m.type == 'error' else None)
        c.on('request', lambda r: self.outside.append(r.url) if not r.url.startswith((ROOT, 'data:', 'blob:')) else None)
        c.day = day
        return c

    def open(self, c, p):
        g = c.new_page()
        if c.day: g.clock.set_fixed_time(c.day)
        self.go(g, p)
        return g

    def go(self, g, p): g.goto(at(p)); self.ready(g)

    def ready(self, g): until(g, READY)


def text(g, s='main'): return re.sub(r'\s+', ' ', g.locator(s).first.inner_text().replace('\xa0', ' ')).strip()


def street(g, code): g.fill('#pc', code); g.click('#street-form .join button')


def pages(r):
    """E5 F2 to F6 on every page and size."""
    links = {}
    for size in [(1440, 900), (390, 844), (320, 640), (820, 1180), (1920, 1080), (2194, 1246), (720, 450)]:
        c = r.ctx(size)
        g = r.open(c, 'index')
        ref = g.evaluate("async () => (await Store.read()).reports[1].ref")
        titles = set()
        for p in PAGES + [f'problem.html?ref={ref}', f'staff-report.html?ref={ref}', 'staff.html?show=fixed']:
            r.go(g, p)
            ok(f'F6 {size} {p} no sideways scroll', g.evaluate(WIDE) <= 0, g.evaluate(WIDE))
            bad = g.evaluate(AUDIT) + g.evaluate(MORE)
            ok(f'F {size} {p} page checks', not bad, bad)
            titles.add(g.title())
            if size[0] == 1440:
                for h in g.eval_on_selector_all('a[href]', 'a => a.map(x => x.href)'): links.setdefault(h, p)
        ok(f'F2 {size} own titles', len(titles) >= len(PAGES) - 1, titles)
        c.close()
    c = r.ctx(); g = r.open(c, 'index')
    for h, p in links.items():
        if h.startswith('tel:'): continue
        address, _, frag = h.partition('#')
        res = c.request.get(address)
        ok(f'E5 {h} from {p}', res.status == 200, res.status)
        if frag and frag != 'main':
            g.goto('about:blank'); g.goto(h); r.ready(g)
            ok(f'E5 {h} place exists', g.evaluate('i => !!document.getElementById(i)', frag))
    c.close()


def home(r):
    for size in SIZES:
        c = r.ctx(size); g = r.open(c, 'index')
        t = text(g, '.answers')
        for want in ['Friday 18 December', 'Recycling: paper, card, tins and glass. Put it out by 7am.', 'Sunday 27 December, not Friday 25', 'Rubbish and food waste.', 'Market Place end closed to cars until 22 December', 'Street light out by Ropewalk', 'Repair booked for Friday 18 December', 'Ruth Pascoe and Imran Hale', 'Harbour ward']:
            ok(f'A1 {size} Mill Lane says {want}', want in t, t)
        ok(f'B4 {size} notice', 'from Friday 25 December' in text(g, '.notice'))
        ok(f'B3 {size} table', text(g, '.dates tbody').startswith('Fri 25 December Mill Lane’s day Sun 27 December Mon 28 December Tue 29 December'), text(g, '.dates'))
        before = g.get_attribute('.mini .you', 'style')
        for code, kind, words in [('', 'empty', 'Enter a postcode'), ('ZZ99', 'half', 'Enter a full postcode'), ('zz99 9zz', 'unknown', 'We can’t find ZZ99 9ZZ in Demoford')]:
            street(g, code)
            ok(f'A4 {size} {kind} postcode has its message', words in text(g, '#pc-error'), text(g, '#street-form'))
            ok(f'A4 {size} {kind} postcode keeps what was typed, focus and the old street', g.evaluate("document.activeElement.id") == 'pc' and g.input_value('#pc') == code and 'MILL LANE' in text(g, '#street-h').upper())
        ok(f'A4 {size} streets that work are offered', g.locator('#pc-error [data-street]').count() == 3)
        g.click('#pc-error [data-street="Station Road"]')
        ok(f'A4 {size} an offered street works and clears the mistake', 'STATION ROAD' in text(g, '#street-h').upper() and not g.locator('#pc-error').count())
        street(g, 'zz994ad')
        until(g, "/Orchard/.test(document.querySelector('#street-h').textContent) && !/Looking/.test(document.querySelector('.answers').textContent)")
        ok(f'A1 {size} the new sign is on the screen', g.evaluate("(() => { const r = document.querySelector('#street-h').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })()"))
        t = text(g, '.answers')
        for want in ['Thursday 17 December', 'Rubbish and food waste', 'One lane closed by Upper Orchard', 'Fly-tipping by Upper Orchard', 'Moira Kettle and Ben Osei', 'Orchard ward']:
            ok(f'A2 {size} Orchard Road says {want}', want in t, t)
        ok(f'A2 {size} nothing of Mill Lane is left', not re.search('Ruth|Market Place end|Ropewalk|Harbour ward', t), t)
        ok(f'A2 {size} map, table and councillors follow', g.get_attribute('.mini .you', 'style') != before and 'Orchard Road’s day' in text(g, '.dates') and 'Moira Kettle' in text(g, '#who'))
        until(g, "/Now showing Orchard Road/.test(document.querySelector('#say').textContent)"); ok(f'F8 {size} change is announced', True)
        g.fill('#pc2', 'ZZ99 3AT'); g.click('#who-form button')
        ok(f'A6 {size} councillors for another postcode', 'Joyce Fenn' in text(g, '#found') and 'ORCHARD ROAD' in text(g, '#street-h').upper(), text(g, '#found'))
        g.reload(); r.ready(g); ok(f'A5 {size} remembered after a reload', 'ORCHARD ROAD' in text(g, '#street-h').upper())
        r.go(g, 'bins'); ok(f'A5 {size} bins page uses it', 'ORCHARD ROAD' in text(g, '#street-h').upper() and 'Thu 17 Dec Rubbish' in text(g, '#days'), text(g, '#days'))
        r.go(g, 'report'); ok(f'A5 {size} report page uses it', g.input_value('#where') == 'Orchard Road, ZZ99 4AD' and 'ORCHARD ROAD' in text(g, '.spot').upper())
        c.close()
    c = r.ctx((320, 640)); g = r.open(c, 'index')
    for name in g.evaluate('Council.STREETS.map(s => s.name)'):
        g.evaluate('n => localStorage.setItem(My.key, n)', name); g.reload(); r.ready(g)
        box = g.locator('.street .plate').bounding_box()
        ok(f'A3 {name} fits at 320', g.evaluate(WIDE) <= 0 and box['x'] + box['width'] <= 310 and box['height'] < 190, box)
    c.close()


def days(r):
    """B1 B4: the page is right on any day, and in UK time."""
    for day, next_bin, xmas in [('2026-11-30T09:00:00Z', 'Friday 4 December', False), ('2026-12-01T09:00:00Z', 'Friday 4 December', True), ('2026-12-18T09:00:00Z', 'Friday 18 December That’s today.', True), ('2026-12-26T09:00:00Z', 'Sunday 27 December, not Friday 25 That’s tomorrow.', True), ('2027-01-03T23:30:00Z', 'Sunday 3 January, not Friday 1 That’s today.', True), ('2027-01-04T00:30:00Z', 'Friday 8 January', False), ('2027-06-16T23:30:00Z', 'Friday 18 June That’s tomorrow.', False), ('2027-12-27T12:00:00Z', 'Tuesday 4 January, not Friday 31', True), ('2028-02-29T12:00:00Z', 'Friday 3 March', False)]:
        c = r.ctx(day=day, timezone_id='America/New_York'); g = r.open(c, 'index'); t = text(g, '.answers')
        ok(f'B1 {day} next bin day', f'Next bin day {next_bin}' in t, t[:200])
        ok(f'B4 {day} Christmas notice', bool(g.locator('.notice').count()) == xmas)
        ok(f'B4 {day} green part', ('Christmas' in text(g, '#bins')) == xmas and g.locator('.dates tbody tr').count() >= 4, text(g, '#bins')[:200])
        ok(f'F6 {day} no sideways scroll', g.evaluate(WIDE) <= 0)
        ok(f'B1 {day} events and meetings are there', g.locator('.listing li').count() == 4 and g.locator('.meet li').count() == 3)
        r.go(g, 'bins'); ok(f'B1 {day} bins page has eight', g.locator('#days li').count() == 8 and bool(g.locator('#bins').count()) == xmas)
        c.close()


def journey(r):
    """C and D: a resident reports, staff change it, the resident sees it."""
    for size in SIZES:
        c = r.ctx(size, has_touch=size == 'phone'); g = r.open(c, 'index')
        g.fill('#q', 'missed bin'); g.press('#q', 'Enter'); g.wait_for_url('**/search.html*'); r.ready(g); until(g, "document.querySelector('.results li')")
        ok(f'E1 {size} search from the home page', text(g, '.results li').startswith('Missed bin'), text(g))
        g.click('.results a >> nth=0'); g.wait_for_url('**/bins.html*'); r.ready(g); ok(f'E1 {size} opens the bins page at the right place', g.url.endswith('bins.html#missed') and 'Friday 11 December' in text(g, '#last'), g.url)
        g.click('text=Report a missed bin'); g.wait_for_url('**/report.html*'); r.ready(g); ok(f'C1 {size} kind is already chosen', g.evaluate("document.querySelector('.report').kind.value") == 'bin')
        r.go(g, 'index'); street(g, 'ZZ99 2DL'); until(g, "/Flickers|Reported/.test(document.querySelector('.answers').textContent) && !/Looking/.test(document.querySelector('.answers').textContent)")
        g.click('.answers a:has-text("Report another")'); g.wait_for_url('**/report.html'); r.ready(g)
        g.fill('#where', ''); g.fill('#mail', 'robin@'); g.fill('#more', 'Deep one <img src=x onerror=alert(1)>'); g.click('.send')
        until(g, "document.querySelector('.problem')")
        ok(f'C4 {size} three mistakes at the top, with focus', g.locator('.problem li').count() == 3 and g.evaluate("document.activeElement.classList.contains('problem')") and g.title().startswith('Error: '), text(g, '.problem'))
        ok(f'C4 {size} beside the fields too', g.locator('.error').count() == 3 and g.get_attribute('#mail', 'aria-invalid') == 'true')
        for link, field in [('Choose what', 'kind'), ('Say where', 'where'), ('Enter an email', 'mail')]:
            g.click(f'.problem a:has-text("{link}")'); ok(f'C4 {size} link goes to {field}', g.evaluate('document.activeElement.id') == field, g.evaluate('document.activeElement.id'))
        ok(f'C4 {size} nothing typed is lost', g.input_value('#more').startswith('Deep one') and g.input_value('#mail') == 'robin@')
        bad = g.evaluate(AUDIT) + g.evaluate(MORE); ok(f'F {size} page with mistakes passes the checks', not bad, bad)
        g.fill('#where', 'Baker Street'); g.press('#where', 'Tab'); ok(f'C2 {size} unknown street', 'We can’t find “Baker Street”' in text(g, '#where-said') and not g.is_visible('.spot'))
        g.click('.send'); until(g, "/Baker/.test(document.querySelector('.problem')?.textContent)"); ok(f'C3 {size} an unknown street is not sent', 'report.html' in g.url)
        g.fill('#where', 'harbour st'); g.press('#where', 'Enter'); ok(f'C2 {size} typing a street moves the pin', g.input_value('#where') == 'Harbour Street, ZZ99 2DL' and 'HARBOUR STREET' in text(g, '.spot').upper())
        g.click('.kind:has-text("Pothole")'); g.fill('#mail', 'robin@example.com')
        g.set_input_files('#photo', [{'name': 'notes.jpg', 'mimeType': 'image/jpeg', 'buffer': b'not a picture'}]); until(g, "/can’t open notes.jpg/.test(document.querySelector('#photo-said').textContent)")
        ok(f'C5 {size} a file that is not a picture', g.locator('.added').count() == 0)
        g.set_input_files('#photo', [str(IMG / 'snap.webp')]); until(g, "document.querySelectorAll('.added').length === 1")
        ok(f'C5 {size} photo added and button changes', 'Add another photo' in text(g, '#photo-pick'))
        ok(f'C5 {size} photo is redrawn as a small picture', g.evaluate("document.querySelector('.added img').src.startsWith('data:image/jpeg')"))
        g.set_input_files('#photo', [str(IMG / 'lamp.webp'), str(IMG / 'spray.webp')]); until(g, "document.querySelectorAll('.added').length === 3"); ok(f'C5 {size} three at most', g.is_hidden('#photo-pick'))
        g.click('.added button >> nth=2'); g.click('.added button >> nth=1'); ok(f'C5 {size} photos can be taken off', g.locator('.added').count() == 1 and g.evaluate('document.activeElement.id') == 'photo')
        g.evaluate("() => { const b = document.querySelector('.send'); b.click(); b.click(); }")
        g.wait_for_url('**/problem.html*'); r.ready(g); until(g, "document.querySelector('.ref') && document.querySelector('.answers dd')")
        ref = text(g, '.ref'); ok(f'C6 {size} thank you with a reference', re.fullmatch(r'DR-[A-Z0-9]{6}', ref) and g.evaluate("document.activeElement.tagName") == 'H1', ref)
        ok(f'C6 {size} pressing twice makes one report', g.evaluate("async () => (await Store.read()).reports.filter(r => !r.invented).length") == 1)
        t = text(g); ok(f'C8 {size} no email address on the public page', 'robin@' not in g.content() and 'no email will be sent' in t, t)
        ok(f'G2 {size} typed code is only words', '<img src=x onerror=alert(1)>' in t and not g.locator('main img[src=x]').count())
        ok(f'C8 {size} photo shown', g.locator('.shots img').count() == 1)
        bad = g.evaluate(AUDIT) + g.evaluate(MORE); ok(f'F {size} sent page passes the checks', not bad, bad)

        s = r.open(c, 'staff'); ok(f'D1 {size} newest first', 'Pothole Harbour Street' in text(s, '.listing li') and ref in text(s, '.listing li'), text(s, '.listing li'))
        ok(f'D1 {size} counts', 'To do (5)' in text(s, '#views') and 'All (13)' in text(s, '#views'), text(s, '#views'))
        s.click('#views a:has-text("Booked")'); s.wait_for_url('**/staff.html?show=booked'); r.ready(s); ok(f'D1 {size} only booked', s.locator('.listing li').count() == 5 and ref not in text(s, '.listing'), text(s, '.listing'))
        s.click('#views a:has-text("All")'); s.wait_for_url('**/staff.html'); r.ready(s); s.click('.listing a >> nth=0'); until(s, "document.querySelector('.change') && document.querySelector('.answers dd')")
        ok(f'D2 {size} staff see it all', all(x in text(s) for x in ['robin@example.com', 'Deep one', ref]) and s.locator('.shots img').count() == 1)
        s.click('.other:has-text("Booked")'); s.click('.change .send'); until(s, "document.querySelector('.problem')")
        ok(f'D3 {size} booked needs a day', 'Enter the day' in text(s, '.problem'))
        s.fill('#on', '2026-12-10'); s.click('.change .send'); until(s, "/today or a later/.test(document.querySelector('.problem')?.textContent)"); ok(f'D3 {size} not a day in the past', True)
        bad = s.evaluate(AUDIT) + s.evaluate(MORE); ok(f'F {size} staff page with a mistake passes the checks', not bad, bad)
        s.fill('#on', '2026-12-21'); s.click('.change .send'); until(s, "document.querySelector('.saved')")
        ok(f'D3 {size} saved, and says what residents see', 'Residents now see “Repair booked for Monday 21 December”' in text(s, '.saved') and not s.locator('.problem').count(), text(s, '.saved'))
        until(g, "/Repair booked for Monday/.test(document.querySelector('.answers').innerText.replace(/\\u00a0/g, ' '))"); ok(f'D4 {size} the resident’s open page changes by itself', True)
        r.go(g, 'index'); ok(f'C7 D4 {size} on the street’s home page, first', 'Reported Pothole Repair booked for Monday 21 December.' in text(g, '.answers'), text(g, '.answers'))
        r.go(g, 'report'); ok(f'C7 D4 {size} on the list near the pin', 'Pothole Harbour Street Reported 16 December Repair booked for Monday 21 December' in text(g, '#near'), text(g, '#near'))
        s.click('.other:has-text("Fixed")'); s.click('.change .send'); until(s, "/Fixed today/.test(document.querySelector('.saved')?.textContent)")
        until(g, "/Fixed today/.test(document.querySelector('#near').textContent)"); ok(f'D4 {size} fixed shows on the open report page', True)
        r.go(g, 'problem'); g.click('.one button'); ok(f'C8 {size} check needs a reference', 'Enter your reference' in text(g, '.error'))
        g.fill('#ref', 'DR-NOPE00'); g.press('#ref', 'Enter'); until(g, "/can’t find DR-NOPE00/.test(document.querySelector('.error').textContent)")
        g.fill('#ref', ref.lower()); g.press('#ref', 'Enter'); g.wait_for_url('**/problem.html?ref=DR*'); r.ready(g); until(g, "/Fixed today/.test(document.querySelector('.answers')?.textContent)"); ok(f'C8 {size} found by its reference', True)
        r.go(s, 'staff'); s.click('#restart'); ok(f'D5 {size} asks first', s.is_visible('dialog')); s.click('dialog >> text=Go back'); ok(f'D5 {size} nothing lost', ref in text(s, '.listing'))
        s.click('#restart'); s.click('dialog >> text=Put it back'); until(s, f"!document.querySelector('.listing').textContent.includes('{ref}')"); ok(f'D5 {size} back to the start', 'All (12)' in text(s, '#views'))
        c.close()


def mapping(r):
    """C2 C3: dragging, tapping, keys and the pretend location."""
    for size in SIZES:
        c = r.ctx(size); g = r.open(c, 'report')
        ok(f'C3 {size} no pin before a place is set', g.locator('.you').count() == 0 and g.input_value('#where') == '')
        g.click('.kind >> nth=0'); g.click('.send'); until(g, "document.querySelector('.problem')"); ok(f'C3 {size} no place, not sent', 'Say where it is' in text(g, '.problem'))
        g.evaluate("document.querySelector('.map').scrollIntoView({ block: 'center' })"); b = g.locator('.map').bounding_box()
        g.mouse.click(b['x'] + b['width'] * .5, b['y'] + b['height'] * .5); ok(f'C2 {size} a tap sets the pin', g.locator('.you').count() == 1 and g.input_value('#where') != '')
        g.fill('#where', 'Mill Lane'); g.press('#where', 'Enter'); g.evaluate("document.querySelector('.map').scrollIntoView({ block: 'center' })"); g.wait_for_timeout(350)
        b = g.locator('.map').bounding_box(); cx, cy = b['x'] + b['width'] / 2, b['y'] + b['height'] / 2
        p0 = g.locator('.you').bounding_box(); g.mouse.move(cx, cy); g.mouse.down(); g.mouse.move(cx + 60, cy - 20, steps=6); p1 = g.locator('.you').bounding_box()
        ok(f'C2 {size} the map moves under a still pin', abs(p0['x'] - p1['x']) < 2 and abs(p0['y'] - p1['y']) < 2, (p0, p1))
        g.mouse.move(cx + 190, cy - 60, steps=6); g.mouse.up(); ok(f'C2 {size} dragging changes the street', 'Mill Lane' not in g.input_value('#where') and g.input_value('#where') in g.evaluate("Council.STREETS.map(s => s.name + ', ' + s.postcode)"), g.input_value('#where'))
        ok(f'C2 {size} sign and field agree', text(g, '.spot').upper() == g.input_value('#where').split(',')[0].upper())
        g.fill('#where', 'Quarry Road'); g.press('#where', 'Enter'); g.wait_for_timeout(350)
        ok(f'C2 {size} the sign is never cut off at the top', g.evaluate("document.querySelector('.spot').getBoundingClientRect().top >= document.querySelector('.map').getBoundingClientRect().top"))
        g.click('#here'); ok(f'C2 {size} pretend location says so', 'Ropewalk' in g.input_value('#where') and 'This demo has put you' in text(g, '#where-said'))
        g.focus('.map'); style = g.get_attribute('.you', 'style'); g.keyboard.press('ArrowLeft'); g.keyboard.press('ArrowUp'); ok(f'C2 {size} arrow keys', g.get_attribute('.you', 'style') != style)
        for _ in range(8): g.keyboard.press('Shift+ArrowLeft')
        ok(f'C2 {size} keys reach another street', 'Ropewalk' not in g.input_value('#where'), g.input_value('#where'))
        w = g.evaluate("document.querySelector('.map-in').offsetWidth"); g.click('[aria-label="Zoom in"]'); ok(f'C2 {size} zoom', g.evaluate("document.querySelector('.map-in').offsetWidth") > w * 1.3)
        for _ in range(8): g.click('[aria-label="Zoom out"]')
        g.focus('.map')
        for _ in range(20): g.keyboard.press('Shift+ArrowDown')
        g.wait_for_timeout(350)
        cover = g.evaluate("(() => { const a = document.querySelector('.map').getBoundingClientRect(), b = document.querySelector('.map-in').getBoundingClientRect(), p = document.querySelector('.you').getBoundingClientRect(); return [b.left - a.left, a.right - b.right, b.top - a.top, a.bottom - b.bottom, p.bottom - a.bottom]; })()")
        ok(f'C2 {size} the drawing always fills the frame and the pin stays on it', all(x <= 1 for x in cover), cover)
        g.click('.send'); until(g, "/too far/.test(document.querySelector('.problem').textContent)"); ok(f'C3 {size} out at sea is refused', 'too far from a street' in text(g, '.problem'), text(g, '.problem'))
        c.close()


def access(r):
    """F1 F7 F8 and the phone menu."""
    for size in [(390, 844), (320, 640), (820, 1180)]:
        c = r.ctx(size); g = r.open(c, 'index')
        ok(f'F1 {size} wide menu hidden', not g.is_visible('.menu')); g.click('.phone-menu summary')
        ok(f'F1 {size} phone menu opens', all(g.is_visible(f'.phone-menu a:has-text("{t}")') for t in ['Services', 'What’s on', 'News', 'Your council', 'My account']))
        bad = g.evaluate(AUDIT) + g.evaluate(MORE); ok(f'F {size} open menu passes the checks', not bad and g.evaluate(WIDE) <= 0, bad)
        g.keyboard.press('Escape'); ok(f'F1 {size} Escape closes it and keeps focus', not g.is_visible('.phone-menu a >> nth=0') and g.evaluate("document.activeElement.tagName") == 'SUMMARY')
        g.click('.phone-menu summary'); g.click('.phone-menu a:has-text("News")'); g.wait_for_timeout(300)
        ok(f'F1 {size} menu closes and goes there', not g.is_visible('.phone-menu a >> nth=0') and g.evaluate("Math.abs(document.querySelector('#news').getBoundingClientRect().top) < 60"), g.evaluate("document.querySelector('#news').getBoundingClientRect().top"))
        c.close()
    c = r.ctx(); g = r.open(c, 'report'); seen = []
    g.keyboard.press('Tab'); ok('F1 skip link first', g.evaluate("document.activeElement.className") == 'skip' and g.evaluate("document.activeElement.getBoundingClientRect().top") >= 0)
    for _ in range(80):
        g.keyboard.press('Tab')
        d = g.evaluate("(() => { const e = document.activeElement, l = e.id === 'photo' ? e.nextElementSibling : e, s = getComputedStyle(l), r = l.getBoundingClientRect(); return [e.tagName + '#' + (e.id || e.value || e.className || e.textContent.trim().slice(0, 20)), s.outlineStyle, parseFloat(s.outlineWidth), r.bottom > 0 && r.top < innerHeight]; })()")
        if d[0].startswith('BODY'): break
        seen.append(d)
    ok('F1 every stop shows its focus and is on screen', all(d[1] == 'solid' and d[2] >= 4 and d[3] for d in seen), [d for d in seen if not (d[1] == 'solid' and d[2] >= 4 and d[3])])
    names = ' '.join(d[0] for d in seen); ok('F1 all of the form can be reached', all(x in names for x in ['#kind', '#where', '#here', 'DIV#map', '#photo', '#more', '#mail', 'button send']), names)
    c.close()
    c = r.ctx(); g = r.open(c, 'report'); g.focus('#kind'); g.keyboard.press('Space'); g.keyboard.press('ArrowRight'); g.focus('#where'); g.keyboard.type('Ropewalk'); g.keyboard.press('Enter'); g.focus('.send'); g.keyboard.press('Enter')
    g.wait_for_url('**/problem.html*'); r.ready(g); until(g, "document.querySelector('.ref') && document.querySelector('.answers dd')"); ok('F1 a report by keyboard alone', 'Street light out' in text(g) and 'Ropewalk' in text(g), text(g))
    c.close()
    c = r.ctx(reduced_motion='reduce'); g = r.open(c, 'report'); ok('F7 no movement when asked', g.evaluate("getComputedStyle(document.querySelector('.map-in')).transitionDuration") == '0s')
    c.close()
    c = r.ctx(java_script_enabled=False); g = c.new_page(); g.goto(at('index')); ok('G1 without scripts the page still says it is a demo', 'Demoford is not a real place' in text(g, 'body')); c.close()
    c = r.ctx(); c.add_init_script("Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } })"); g = r.open(c, 'index'); street(g, 'ZZ99 2DL'); ok('A5 blocked storage does not break the street', 'HARBOUR' in text(g, '#street-h').upper()); c.close()


GROUPS = {'home': home, 'days': days, 'journey': journey, 'mapping': mapping, 'access': access, 'pages': pages}
with sync_playwright() as p:
    br = p.chromium.launch(); r = Run(br)
    for name in args or GROUPS:
        try: GROUPS[name](r)
        except Exception as e: ok(f'{name} ran to the end', False, str(e))
        print(name, 'done', flush=True)
    ok('G3 nothing from any other site', not r.outside, r.outside[:5])
    ok('no page errors', not r.errors, r.errors[:8])
    br.close()
print(f'{passed} passed, {len(failed)} failed')
sys.exit(bool(failed))
