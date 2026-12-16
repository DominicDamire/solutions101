# Demoford Council: acceptance criteria

A demo of a council website for an invented town. Demoford does not exist. Every street, person, phone number and report is made up.

The look was approved by the owner. This file says what has to work. The Town Hall's pages are part of the same website and have their own list in `../town-hall/ACCEPTANCE.md`. Tests carry the same letters: `tests/rules.test.js` for the rules, `tests/browser.py` for the pages.

## A. My street

- A1. The home page opens on a street. Its nameplate, next bin day, the one after, roadworks, reported problems and councillors all belong to that street.
- A2. Typing a postcode and pressing Show changes all of them at once, and the map. Spaces and capital letters don't matter.
- A3. Every street on the drawn map has a postcode. There are 18.
- A4. An empty box, half a postcode and a postcode that isn't in Demoford each get their own plain message. The last one offers streets that do work. What was typed stays in the box and the old street stays on the page.
- A5. The choice is remembered on this device and used on the bins and report pages.
- A6. Another postcode can be used to look up councillors without changing the street.

## B. Bin days

- B1. Bin days are worked out from today's date in the UK, so they are right whenever the page is opened.
- B2. Each street has a day, Monday to Friday. Recycling one week, rubbish and food waste the next.
- B3. Crews don't work on any bank holiday in England, or on 25 December, 26 December and 1 January whatever day those fall on. The days are worked out, Easter included, and were checked against gov.uk for 2021 to 2029. Each collection moves to the next day with a free crew, weekends included. For Christmas 2026 this gives exactly the table in the approved design.
- B4. The Christmas notice and table show from 1 December until days are back to normal. For the rest of the year the same place on the page shows the street's next dates.
- B5. A moved day says which day it replaces. The dates can be printed. The bins page says that a one-off holiday, such as a coronation, would be added by hand.

## C. Report a problem

- C1. A resident picks the kind of problem, sets the place, and can add up to three photos, a description and an email address.
- C2. The place can be set by typing a street or postcode, dragging the map, tapping the map, or with the arrow keys. The nameplate on the map always says the nearest street.
- C3. Nothing is guessed. With no remembered street and no place set, sending is refused.
- C4. Mistakes are listed at the top with links to each field, repeated beside the field, and focus moves to the list. Nothing typed is lost.
- C5. Photos are made smaller in the browser, which also removes the location stored inside them. They are never sent anywhere. A file that isn't a picture gets a plain message.
- C6. Sending gives a reference. The same report can't be sent twice by pressing twice.
- C7. The new report shows in "Already reported near here", and on the home page of its street.
- C8. Anyone with the reference can see the report and its state. The email address is never shown on the public side.

## D. Staff

- D1. The reports page lists every report, newest first, and can show only those to do, booked or fixed.
- D2. A report opens on its own page with everything the resident sent.
- D3. Staff can change the state to reported, booked or fixed. Booked needs a date that isn't in the past.
- D4. The resident's page, the home page and the report page show the new state, at once if they are open in another window.
- D5. The page says that a real site would ask staff to sign in. The demo can be put back to the start, events and bookings included, and asks first.

## E. Search and links

- E1. Search finds every service and every page. Whole words, parts of words and plurals all work.
- E2. Results say which parts aren't built.
- E3. Nothing found: the page says so and shows all services.
- E4. A service without a page opens one plain page: "This part isn't built in the demo." It links to the parts that work.
- E5. There are no dead links. "What's on" and "Book tickets" open the town hall pages that already exist, with the town hall's own events.
- E6. The header, the menu and the footer are the same on every page of the website. Staff have one menu: Reports, Events.

## F. Access (WCAG 2.2 AA)

- F1. Everything works with a keyboard alone, and focus is always visible.
- F2. Every page has one main heading, landmarks, a skip link and its own title.
- F3. Text contrast is at least 4.5 to 1, or 3 to 1 for large text and edges of controls.
- F4. Targets are at least 44 by 44 pixels, or are links in a sentence or list with room around them (24 pixels or more).
- F5. Body text is at least 18 pixels. Wide screens get bigger text, not wider gaps.
- F6. Nothing scrolls sideways at 320, 390, 820, 1440, 1920 or 2194 pixels, or at 200% zoom.
- F7. Movement stops when the visitor asks for reduced motion.
- F8. Changes on the page are announced. State is always said in words.
- F9. On a phone 390 pixels wide the home page is under 7,000 pixels tall. The jobs under each service open with one button.

## G. Safety and honesty

- G1. "Demo website. Demoford is not a real place." is the first line of every page.
- G2. Anything a person types is shown as plain text.
- G3. Pages ask for nothing from any other site. All data stays in this browser.
- G4. Phone numbers come from 01632 960 000 to 960 999 only.

Text that says "send", "email" or "where I am now" says plainly what the demo does instead.
