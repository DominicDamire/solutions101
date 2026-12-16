# Demoford Town Hall: acceptance criteria

A demo of a website for an invented town hall. Demoford does not exist. Every event, person, price and phone number is made up.

These pages are part of the Demoford Council website and share its header, menu, footer, type, colours and forms (`../council/style.css` and `../council/site.js`). `style.css` here holds only the Town Hall's own parts.

| Part | State |
|---|---|
| Events and tickets | Built |
| Staff pages for events, sales and the door | Built |
| Rooms | `rooms.html` shows the five rooms and says that booking one isn't built |

Tests carry the same letters as the criteria: `tests/logic.test.js` for the rules, `tests/browser.py` for the pages.

## A. Finding something to do

- A1. The council's home page shows what's on next. Plan a visit says whether the hall is open now. What's on, the visit page, the rooms and a visitor's booking are one step apart.
- A2. What's on can be read as a list or as a month calendar. The list is the default and is always one step away.
- A3. Filters for the kind of event, the date, free events and access apply to both views. The number of results is shown and announced.
- A4. Filters are kept in the address, so a filtered page can be linked to, and the Back button works.
- A5. If nothing matches, the page says so and offers to clear the filters.
- A6. An event page shows the date, time, room, prices, places left, access and age guidance, a picture of the room it is in, and one clear action.
- A7. A draft never appears on the visitor side, not even by typing its address. A cancelled event says so and can't be booked. A past event can't be booked.

## B. Booking

- B1. A visitor can book free places and paid tickets, with concession and under-16 prices.
- B2. A free companion ticket must come with at least one other ticket.
- B3. There is a limit on tickets per booking and a limit on places. Both are checked again at the moment of confirming.
- B4. Two people can't take the last place. The check and the booking happen in one database transaction, so a second window is refused, loses nothing it typed, and is told that nothing was charged.
- B5. Payment is plainly pretend. There are no card fields anywhere. Free bookings skip payment.
- B6. Mistakes are listed at the top, linked to the field, repeated beside the field, and focus moves to the list. Nothing typed is lost.
- B7. The confirmation gives a reference, what was booked, and how to change or cancel.
- B8. A visitor can find a booking with its reference and email address, change the number of tickets, or cancel it. The page shows the difference to pay or refund before anything changes.
- B9. When an event is full, or too full for the party, the visitor can join a waiting list.
- B10. Freed places are offered to the first person on the list whose party fits. Those places are kept for them for 24 hours and are not on general sale. If they say no, or time runs out, the next person is offered them.
- B11. Pressing the button twice makes one booking.

## C. Staff

- C1. The footer leads to the staff side, and the staff header leads back. The page says that a real site would ask staff to sign in.
- C2. Staff can add an event, edit one, or copy one for another date, in one form.
- C3. The form shows a preview using the same parts as the visitor side. The picture follows the room.
- C4. Staff can save a draft or publish. A published event appears at once, including in another open window.
- C5. Staff can't set fewer places than are already sold. They are told how many are sold. More places go to the waiting list first.
- C6. Once tickets are sold, changing a price affects new bookings only.
- C7. Staff can cancel an event. Every booking is refunded (pretend) and the waiting list is closed.
- C8. Staff can see tickets sold, places left, money taken and refunds for each event.
- C9. The door list shows names, tickets, access needs and arrivals. It prints.
- C10. The accounts file is a CSV with one line for each payment or refund. Net plus VAT always equals the total. The file's total matches the screen. It holds no names or email addresses.
- C11. Text that a spreadsheet could run as a formula is made safe.

## D. Pages and visit information

- D1. Plan a visit covers opening times, getting here, access, toilets and quiet times, in full.
- D2. The rooms page says plainly that booking a room isn't built. There are no dead links.
- D3. "Demo website. Demoford is not a real place." is the first line of every page. Staff can put the whole demo back to the start, the council's reports included. It asks first.
- D4. "Today" follows the real clock in the UK. Seeded events always fall on sensible days in the coming weeks.
- D5. Every page has the council's menu. Staff pages have Reports and Events.

## E. Access (WCAG 2.2 AA)

- E1. Everything works with a keyboard alone. Focus is always visible and never hidden behind something.
- E2. Every page has one main heading, landmarks, a skip link, a title of its own, and `lang="en-GB"`.
- E3. Every control has a name that matches its visible text. Every picture is either described or hidden.
- E4. Text contrast is at least 4.5 to 1, or 3 to 1 for large text and for the edges of controls.
- E5. At 320 pixels wide, which is 400% zoom on a 1280-pixel screen, nothing scrolls sideways and nothing is lost. The calendar becomes a list of days.
- E6. Links, buttons and fields are at least 44 pixels tall to press, or sit inside a sentence. Tick boxes are at least 28, and their words can be pressed too. Body text is at least 18 pixels.
- E7. Movement stops when the visitor asks for reduced motion.
- E8. Colour is never the only signal.
- E9. There is no time limit on booking.
- E10. Pages don't scroll sideways at 1440x900, 820x1180, 390x844 or 360x740.

## F. Safety

- F1. Anything a person types is shown as plain text everywhere, on both sides.
- F2. Pages ask for nothing from any other site.
- F3. All data stays in this browser.
