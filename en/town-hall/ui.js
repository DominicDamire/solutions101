/* Town Hall page parts: pictures of the rooms, and one event in a list. The header and footer are the council's (../council/site.js). */
'use strict';

// An event is shown by the room it is in, so a new event has a picture too. Rooms without a photograph show the Town Hall itself.
const PHOTOS = {
  assembly: ['tea-dance', 1300, 975, 'The Assembly Room during a tea dance, with tables round the floor and a stage at the far end'],
  chamber: ['chamber', 1248, 832, 'The Old Council Chamber, with curved oak benches and green leather chairs'],
  garden: ['garden-room', 1152, 864, 'The Garden Room, with a long table and glass doors to the courtyard'],
};
const OUTSIDE = ['town-hall', 1200, 675, 'The Town Hall on Market Place, in red brick and pale stone, with its green doors open'];
const photo = (room, alt) => { const [name, w, h, text] = PHOTOS[room] || OUTSIDE; return html`<img src="../council/img/${name}.webp" width="${w}" height="${h}" alt="${alt ?? text}">`; };
// The room's nameplate sits on the bottom edge of its picture, as the street's does on the home page.
const roomPicture = room => html`<figure class="room">${photo(room)}<figcaption>${plate(PHOTOS[room] ? Hall.ROOMS[room].name : 'Town Hall')}</figcaption></figure>`;

const tag = s => html`<span class="state ${s.id}">${s.text}</span>`;
const priceFrom = ev => {
  if (ev.free) return 'Free';
  const p = Hall.prices(ev).filter(x => x.id !== 'companion').map(x => x.pence);
  if (!p.length) return 'Price to come';
  return Math.min(...p) === Math.max(...p) ? Hall.money(p[0]) : `${Hall.money(Math.min(...p))} to ${Hall.money(Math.max(...p))}`;
};
// The council's list of dates, as on the home page. Staff see the same one as a preview.
const eventRow = (db, ev, now, level = 'h3', link = true) => {
  const s = Hall.state(db, ev, now), known = ev.date && Hall.isDate(ev.date), H = new Safe(level), hidden = html`<span class="vh"> for ${ev.title}${known ? `, ${C.short(ev.date)}` : ''}</span>`;
  const button = !link ? '' : ['open', 'few'].includes(s.id) ? html`<a class="button small" href="${url('book', { id: ev.id })}">${ev.free ? 'Book a place' : 'Book tickets'}${hidden}</a>` : s.id === 'full' ? html`<a class="button small line" href="${url('book', { id: ev.id, list: 1 })}">Waiting list${hidden}</a>` : '';
  return html`<li class="row">${known ? dayBlock(ev.date) : html`<p class="day">Date to come</p>`}
    <div><${H}>${link ? html`<a href="${url('event', { id: ev.id })}">${ev.title}</a>` : ev.title || 'Your title'}</${H}><p>${ev.strap}</p>
    <p class="soft">${ev.start ? Hall.time(ev.start) : 'Time to come'}, ${Hall.ROOMS[ev.room]?.name}${ev.access.length ? html`. ${ev.access.map(a => Hall.ACCESS[a]).join(', ')}` : ''}</p>${s.id === 'open' ? '' : html`<p>${tag(s)}</p>`}</div>
    <p class="act"><b>${priceFrom(ev)}</b>${button}</p></li>`;
};
