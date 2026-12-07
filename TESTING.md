# Casa Alma — Testing Report

Tested on 1 December 2026 with automated browser runs (Chromium via Playwright) plus manual review of screenshots. Re-run the manual checks in a second browser (e.g. Firefox or Safari) before submitting, as the guidelines ask for two browsers.

Screen sizes: desktop 1366×900, tablet (iPad Mini 768×1024), mobile (iPhone 13, 390×844).

## Test cases

| # | Area | Test | Expected | Actual | Result |
|---|---|---|---|---|---|
| 1 | Core workflow | Book Family Room 30–32 days ahead, 3 guests, valid details, test card | Redirect to receipt with new reference, PAID stamp, total ₱8,232.00 (₱7,000 + 5% + 12% VAT) | As expected | Pass |
| 2 | Input validation | Submit guest details empty | "Please enter the guest's full name / an email address / a mobile number" | As expected | Pass |
| 3 | Input validation | Email `bad-email`, phone `12345` | Specific format errors for email and PH mobile number | As expected | Pass |
| 4 | Input validation | House rules unchecked | Toast asks to accept the house rules; stays on step 2 | As expected | Pass |
| 5 | Input validation | Card `4242424242424241`, expiry `01/20`, CVV `12` | "card number isn't valid", "card has expired", "CVV is 3 digits" | As expected | Pass |
| 6 | Business rules | Check-in date in the past | "Check-in can't be in the past." | As expected | Pass |
| 7 | Business rules | Rooms page for days when both Standard units are booked | Standard shows "Fully booked"; summary counts available types | As expected | Pass |
| 8 | Business rules | Try to book Family Room overlapping test 1 | Family option disabled; continuing shows "Please choose an available room." | As expected | Pass |
| 9 | Business rules | 3+ guests selected | Standard/Deluxe show "Sleeps up to 2" and can't be selected | As expected | Pass |
| 10 | Records | Look up booking from test 1 by reference + email on My Booking | Booking card with details and actions | As expected | Pass |
| 11 | Records | Guest requests cancellation (reason required) | Booking shows "Cancellation pending"; room stays held; appears in admin's requests panel | As expected | Pass |
| 11b | Records | Admin approves (10% fee) | Status Cancelled, refund ₱4,762.80 of ₱5,292.00, PARTIALLY REFUNDED, room freed | As expected | Pass |
| 11c | Records | Guest rebooks dates once | New dates saved, same price, Rebook button disappears | As expected | Pass |
| 12 | Records | Wrong email for a valid reference | "No booking found" message | As expected | Pass |
| 13 | Roles | Admin credentials on Staff tab | Warning to switch to the admin tab | As expected | Pass |
| 14 | Roles | Staff login | No cancel buttons, no Reset/Export | As expected | Pass |
| 15 | Records | Staff adds a walk-in for Barkada today | Toast with new reference, table count +1, bar on calendar | As expected | Pass |
| 16 | Records | Walk-in for a unit already occupied today | Unit shown as "(booked)", save blocked with message | As expected | Pass |
| 16b | Edit / Rebook | Open Edit on a confirmed booking | Room list only shows units free for its dates | As expected | Pass |
| 16c | Edit / Rebook | Extend a 3-night Deluxe stay by 1 night | Difference "Balance due ₱2,646.00"; receipt shows BALANCE DUE and revision note | As expected | Pass |
| 16d | Privacy | Open someone's receipt link in a fresh browser | Email check required; wrong email rejected | As expected | Pass |
| 16e | Before payment | Remove room from the summary | Selection cleared, back to step 1 | As expected | Pass |
| 16f | Team | Admin adds user with short password, then valid one | "Use at least 8 characters"; then account created and can sign in as staff | As expected | Pass |
| 17 | Records | Search "walk in" / "zzzz" in bookings table | 1 result / "No bookings match your search" | As expected | Pass |
| 18 | Records | Check in a guest arriving in the future | Blocked: "Too early: … arrives on …" | As expected | Pass |
| 19 | Records | Check out a current guest (confirm) | Status Checked-out saved | As expected | Pass |
| 20 | Persistence | Refresh after booking and after cancelling | Records and statuses still there | As expected | Pass |
| 21 | Persistence | Corrupt `casaAlma.bookings.v1` in DevTools and reload | Page loads with an empty bookings list, toast explains; a copy of the bad data is kept | As expected | Pass |
| 22 | Responsive | All pages at mobile and tablet sizes | No horizontal page scroll, menu collapses, forms stack | No overflow measured on any page | Pass |
| 23 | Debugging | Console on every page | No JavaScript errors | None | Pass |
| 24 | Gallery | Filter chips and lightbox (arrow keys, Esc) | Rooms filter shows 8 photos; lightbox moves 1/8 → 2/8 and closes | As expected (swipe not tested on a real phone) | Pass |
| 26 | Payment | Pay in full by card | Receipt PAID IN FULL, paid online = total, balance ₱0.00 | As expected | Pass |
| 27 | Payment | Card guarantee without ticking the policy box, then with it | Blocked with a message; then receipt "CONFIRMED — CARD GUARANTEED (Balance Due on Arrival)", ₱0.00 today, token `tok_guarantee_…`, deadline 48 h before check-in; full card number not in storage | As expected | Pass |
| 28 | Payment | 30% deposit by GCash without a reference, then with "Simulate payment" | Reference error; then receipt "PARTIALLY PAID — DEPOSIT CONFIRMED", deposit ₱2,116.80 of ₱7,056.00, balance ₱4,939.20 | As expected | Pass |
| 29 | Payment | Staff collects the deposit balance by GCash with a reference | Receipt PAID IN FULL with an "Collected on site" line | As expected | Pass |
| 29b | Payment | Admin charges the cancellation fee on a card guarantee arriving tomorrow | Booking cancelled, ₱4,116.00 (1 night) charged to card •••• 4242, badge FEE CHARGED | As expected | Pass |
| 29c | Payment | Dashboard badges | Table and calendar show PAID IN FULL / DEPOSIT PAID (70% DUE) / CARD GUARANTEED (100% DUE) | As expected | Pass |
| 29d | Team | Admin deletes demo staff, adds and bulk-deletes staff, tries to delete self, restores demo accounts | Each delete confirmed; deleted staff can't sign in; no delete button on own account or last admin; demo accounts come back | As expected | Pass |
| 30 | Activities | Home page Activities section | 4 activity cards with photos, "Pay on site" tags and the on-site / first-come note; About FAQ explains the same | As expected | Pass |
| 31 | History | Open History from About Us tabs, footer and home story link | Timeline with 3 old photos plus today, then-and-now strip; About Us stays highlighted in the menu | As expected | Pass |
| 32 | Photos | Admin uploads 2 photos + a .txt file to the gallery (Exterior) | Text file rejected with a message; 2 photos added, shown first on the public gallery | As expected | Pass |
| 33 | Photos | Admin adds, makes cover, replaces and deletes Deluxe photos | Cover on Rooms page is the new upload; last photo can't be deleted | As expected | Pass |
| 34 | Photos | Staff opens dashboard / calls the photo functions | Section hidden; "Only admins can change photos." | As expected | Pass |
| 35 | Photos | Upload larger than the browser storage | "Browser storage is full…" message, existing data untouched | As expected | Pass |
| 36 | Rates | Admin raises Deluxe +10% and saves | ₱2,250 → ₱2,475 on Home and Rooms; log entry with Admin name | As expected | Pass |
| 37 | Rates | Add "Peak Holiday Season" +20% for 3 nights; book Deluxe for 4 nights starting the night before | Summary and receipt show 1 × ₱2,475 + 3 × ₱2,970 with "Peak Season Rate" tag | As expected | Pass |
| 38 | Rates | Season form left empty | Errors for name, dates and change | As expected | Pass |
| 39 | Rates | Price lock: existing booking after rate change; staff extends it by 1 night | Original total unchanged; extension = 2 locked nights at ₱2,250 + 1 new night at ₱2,475 | As expected | Pass |
| 40 | Rates | Staff signs in | Rates panel visible and editable (log shows Staff); photo manager hidden | As expected | Pass |
| 41 | Occupancy | Book Standard for 4 guests, 2 nights | Summary: ₱4,000 + "1 Extra Mattress (2 extra heads × ₱250 × 2 nights)" ₱1,000, total ₱5,880; deposit 30% includes the fee | As expected | Pass |
| 42 | Occupancy | Guest picker / Rooms for 5 guests | Book picker stops at 8; Standard and Deluxe show "Max 4 guests" and can't be chosen | As expected | Pass |
| 43 | Occupancy | Walk-in Standard | Guest list stops at 4; total updates with the mattress line when guests change | As expected | Pass |
| 44 | Occupancy | Staff adds 2 extra guests to a paid, checked-in Standard stay for the last night | +₱588 (₱500 + service + VAT); "Added during stay" line on receipt; BALANCE DUE; add button hidden at max | As expected | Pass |
| 45 | Occupancy | Check out that guest before paying, then collect | Check-out blocked, Collect balance opens; after collecting, check-out works | As expected | Pass |
| 46 | Sample data | New browser opens the site; old browser with old samples + 1 real booking reloads | New: 10 sample bookings (Santos/Estolloso names); old: old samples replaced by the 10, real booking kept | As expected | Pass |
| 47 | Sample data | Admin presses Clear all bookings, reloads, then Load sample bookings | 0 bookings and "No bookings yet" survive reload; Load brings back the 10 | As expected | Pass |
| 48 | Audit | Staff signs in; also calls clear, load samples, cancel and charge fee from the console | No Clear / Load samples / Export / Cancel buttons; every call refused ("Only admins can…"), all 10 bookings kept | As expected | Pass |
| 49 | Revenue | Admin opens dashboard with samples | 12 columns (11 striped sample months + current), KPIs, hover tooltip, table view; Clear all bookings empties it; staff can't see it | As expected | Pass |
| 50 | Double booking | Online (type full), walk-in on busy unit, other tab saved first, staff move/extend into a booked unit, guest rebook into a booked room | All refused with a clear message; same-day turnover and rooms freed by cancellation allowed; conflicts() = [] after every step and after loading samples | As expected | Pass |
| 51 | Double booking | Old browser with a real booking on a sample's room and dates switches to new samples | Clashing sample skipped, real booking kept, no conflicts | As expected | Pass |
| 52 | Policy tables | My Booking cancellation terms, desktop and 390px phone | All three tables share one layout; card-guarantee charge "1 night or 50% of the stay, whichever is lower" visible and wrapped | As expected | Pass |
| 53 | Cancellations | Staff approves Kristine's request, declines Sid's | Refund ₱6,350.40, room freed, "Marigold Santos (staff)" recorded as decider; decline keeps booking; staff can't waive or cancel without a request | As expected | Pass |
| 54 | Cancellations | Staff presses Charge cancellation fee on Ace's card-guarantee booking (arrives tomorrow) | ₱2,646 charged (1 night), booking cancelled, "Marigold Santos (staff)" recorded | As expected | Pass |
| 25 | Links | Facebook link in footer and About page | Opens https://www.facebook.com/casaalma.stay/ | As expected | Pass |

## Issues found and fixed

| Issue | Fix |
|---|---|
| Role-mismatch message read "a admin account" | Article now matches the role ("an admin") |
| Booking page jumped on first load due to step scroll | Initial step no longer scrolls |
| "Open printable copy" used a pop-up, blocked in some previews | Now navigates in the same tab |
| Embedded Google Map is blocked inside hosted previews | Shows a photo card with an "Open in Google Maps" link when framed |
| Hero text was hard to read over the bright aerial photo | Added a left-to-right navy gradient behind the text |
| Guests could see a "Booked on this device" list and open any receipt by link | Removed the list; receipts need the booking email |
