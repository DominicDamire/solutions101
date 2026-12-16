"""Page checks shared by the Town Hall and council browser tests."""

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
  const words = [...document.querySelectorAll('.logo span, .top nav a, .top .find span, .top .account, .phone-menu summary')].filter(vis).map(e => { const r = document.createRange(); r.selectNodeContents(e); return [e, r.getBoundingClientRect()]; });
  for (const [a, p] of words) for (const [b, q] of words) if (a !== b && p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) out.push('overlap ' + tag(a) + ' and ' + tag(b));
  let last = 0; for (const h of document.querySelectorAll('h1,h2,h3,h4')) { if (!h.checkVisibility()) continue; const n = +h.tagName[1]; if (n > last + 1) out.push('heading jump at ' + tag(h)); last = n; }
  for (const e of document.querySelectorAll('input,select,textarea')) if (!(e.labels?.length || e.getAttribute('aria-label'))) out.push('no label ' + tag(e));
  for (const e of document.querySelectorAll('a,button')) if (e.checkVisibility() && !(e.textContent.trim() || e.getAttribute('aria-label'))) out.push('no name ' + tag(e));
  for (const e of document.querySelectorAll('svg,img')) if (!e.closest('[aria-hidden=true]') && !e.hasAttribute('alt') && !(e.getAttribute('role') === 'img' && e.getAttribute('aria-label'))) out.push('picture ' + tag(e));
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
