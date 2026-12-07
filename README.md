# Casa Alma — Booking Website (Front-end Prototype)

A responsive booking and reservation website for **Casa Alma**, a five-room guesthouse at Malumpati Cold Spring, Brgy. Guia, Pandan, Antique. Built with plain **HTML, CSS and JavaScript**. No framework, no build step, no server.

> **Prototype notice:** payments, confirmation emails and staff logins are **simulated**. Bookings are saved in the browser's `localStorage`, so they stay after a refresh but only on the same browser and device.

## How to run

1. Unzip the folder.
2. Open `index.html` in a browser (double-click works). Chrome, Edge, Firefox and Safari are supported.
3. Optional: serve it locally with `python -m http.server` and open `http://localhost:8000`.

An internet connection is only needed for the Google Fonts and the embedded Google Map. Everything else works offline.

## Pages

| Page | File | What it does |
|---|---|---|
| Home | `index.html` | Logo preloader, hero with the Malumpati aerial photo and quick date search, highlights, "hidden gem" showcase, Activities (Human Drone Pictorial, Monkey Bridge, Blue Lagoon Trekking, Water Tubing; paid on site only, first come first served), preview of the 4 room types |
| Rooms | `rooms.html` | Room cards with photos, amenities, capacity, nightly rate and live availability badges for the chosen dates |
| Booking | `book.html` | 3-step flow: dates & room → guest details → card payment, with a live price summary |
| Receipt | `invoice.html?ref=…` | Official receipt with booking reference, rate × nights, service charge, VAT, PAID stamp; print / save as PDF or download |
| History | `history.html` | Under About Us: how Casa Alma began as a getaway for Chase Grocery Stores workers, a timeline with old photos (early Malumpati, the first house, 2002) and a then-and-now strip |
| Gallery | `gallery.html` | Filterable photo grid (All, Rooms, Exterior, Amenities) with a keyboard and swipe-friendly lightbox |
| My Booking | `manage.html` | Guest looks up their own booking by reference + email, views the receipt, rebooks dates once or requests a cancellation |
| About Us | `about.html` | Story, directions to Malumpati Cold Spring, address, embedded map, how-to-book help, FAQ, credits |
| Staff sign-in | `admin/login.html` | Admin / Staff role tabs, demo credentials shown on screen |
| Dashboard | `admin/dashboard.html` | Stats, today's arrivals / stays / departures, cancellation requests, unit-by-date calendar (week / 2 weeks / month), searchable bookings table, Edit / Rebook (change room or dates with price difference), check-in/out, walk-ins, collect balance, rates & seasonal pricing (admin and staff), team & access (admin), photos & gallery manager (admin), export JSON, clear all bookings, load sample bookings |

### Demo accounts

| Role | Username | Password | Can do |
|---|---|---|---|
| Admin | `admin` | `admin123` | Everything: approve cancellations and refunds, add/remove team accounts, export JSON, clear all bookings |
| Staff | `staff` | `staff123` | Overview and calendar, check guests in/out, add walk-ins, edit/rebook rooms and dates, add extra guests, collect balances, edit rates, approve or decline guests' cancellation requests (refund, or the card-guarantee penalty for a late request; their name is recorded on the booking). Staff can also use **Charge cancellation fee** on card-guarantee late cancellations and no-shows. Only admins can waive a fee or cancel a booking without a guest request. For audit reasons staff can never delete bookings, clear the booking list or load sample bookings (hidden in the dashboard and refused by the data layer). |

Admins manage accounts under **Team & access** on the dashboard: add Admin or Staff accounts, reset passwords, delete any account (one at a time or **Delete all staff accounts**, each with a confirmation) and **Restore demo accounts**. An admin can't delete their own account and the last admin account can't be deleted. Deleted accounts can no longer sign in. Everything is saved in this browser.

### Rates & seasonal pricing (admin and staff)

The **Rates & pricing** panel on the dashboard shows each room type with its default base rate, current base rate and tonight's rate.

- **Quick edit:** type a new nightly rate, or use −10% / +10% / +20%, then Save (or press Enter). **Default** resets to the base rate in `config.js`. The new rate shows at once on the Home page, Rooms cards, booking step 1, the checkout summary and new receipts.
- **Seasons:** add a named date range (first and last night), for all rooms or one room type, as a % change or a fixed nightly rate, with a guest tag (automatic Peak Season / Promo, or Holiday Rate). Each night of a stay is priced on its own, so a stay that crosses into a season shows separate lines with the tag. If seasons overlap, the newest wins.
- **Price lock:** every booking saves its nightly rates when it's made, so rate changes never alter existing bookings or receipts. When staff extend a stay, the nights already booked keep their locked rate and only the new nights use today's rate.
- **Rate change log:** room, old → new, who (name and role) and when. Stored in `localStorage["casaAlma.rates.v1"]`.

### Revenue overview (admin only)

Below the stat cards, admins see a **Revenue overview**: a 12-month column chart (by check-in month), with the last-12-months total, monthly average, best month and this month so far. Hover or tab onto a month for its breakdown; **View as table** lists every month. Active stays count their full total (service charge and VAT included, even if a balance is still due); cancelled stays count only what was kept (fee, forfeited deposit or card charge). With the sample data loaded, the 11 months before this one also show **illustrative sample history** (striped bars, labelled in the legend). Clear all bookings removes it with the bookings; Load sample bookings brings it back. Staff don't see this section.

### Photos & gallery (admin only)

On the dashboard, **Photos & gallery** lets an admin:

- **Gallery:** upload one or more photos with a category (Rooms, Exterior, Amenities) and caption, change a photo's category, delete photos, or restore the original gallery.
- **Room photos:** for each room type, add photos, replace a photo, make one the cover (used on room cards, booking and My Booking) or delete one (each room keeps at least one photo), or restore the originals.

Staff accounts don't see this section and the functions refuse non-admins. Uploads are resized in the browser (1280 px JPEG plus a 560 px thumbnail) and saved in `localStorage["casaAlma.media.v1"]`, so they show only in this browser. A meter shows how much of the ~5 MB storage is used; if it's full, the upload is refused with a message and nothing breaks.

### Payment options

At checkout the guest picks one of three options:

| Option | Due today | Methods | Receipt status | Cancellation terms |
|---|---|---|---|---|
| **Pay in full now** | 100% | Card, GCash, Maya | PAID IN FULL | Refund minus 10% (7+ days), 25% (3–6 days) or 50% (under 3 days) |
| **Pay on site · Card guarantee** | ₱0.00 | Card only (held as a simulated token `tok_guarantee_…`) | CONFIRMED — CARD GUARANTEED (Balance Due on Arrival) | Free until 48 hours before check-in (2:00 PM). Later or no-show: 1 night or 50% of the stay, whichever is lower, charged to the card |
| **Pay on site · 30% deposit** | 30% | Card, GCash, Maya, bank transfer (reference number required) | PARTIALLY PAID — DEPOSIT CONFIRMED | Deposit refunded in full until 48 hours before check-in; forfeited after that or for no-shows |

- Card guarantee and deposit need a ticked policy checkbox before submitting. The full card number is never saved, only the brand, last 4 digits, expiry and a simulated processor token.
- The receipt shows the total stay cost, amount paid online, remaining balance due at check-in, the payment or guarantee method (e.g. *Card on file ending •••• 4242* or *GCash Ref #…*) and the free-cancellation deadline.
- **Dashboard:** payment badges (`PAID IN FULL`, `DEPOSIT PAID (70% DUE)`, `CARD GUARANTEED (100% DUE)`) on the bookings table and calendar. **Collect balance / Mark paid in full** records cash, card terminal, GCash, Maya or bank transfer at the desk and turns the receipt to PAID IN FULL (offered automatically after check-in). **Charge cancellation fee** (admin) charges the card token for late cancellations or no-shows on card-guaranteed bookings.
- Walk-ins added by staff can be paid now or at check-out.
- Change the 48 hours, 30% and penalty in `config.js → policy.payOnSite`. Sample GCash/Maya/bank details are in `config.js → payTo`.
- The payment marks are simplified brand-colour badges drawn in `js/ui.js → payLogo()` so they work offline. Replace them with official logo files if you have permission to use them.

### Test card

`4242 4242 4242 4242`, any future expiry (MM/YY), any 3-digit CVV. The checkout page has a button that fills it in.

## Rooms and business rules

| Room type | Rate / night | Units | Fits (base) | Max with 1 extra mattress |
|---|---|---|---|---|
| Standard Room | ₱2,000 | 2 (Standard 1 · Lavender, Standard 2 · Dandelion) | 2 | 4 |
| Deluxe Room | ₱2,250 | 1 (Deluxe 1 · Rose) | 2 | 4 |
| Family Room | ₱3,500 | 1 (Family 1 · Marigold) | 4 | 6 |
| Barkada Room | ₱3,000 | 1 (Barkada 1 · Magnolia) | 6 | 8 |

- Exactly **5 physical rooms**. A unit can't be booked for any night that overlaps an active booking. Cancelled bookings free the room immediately.
- **No double bookings, ever.** A unit can never hold two active bookings on the same night. Every path re-reads saved bookings and re-checks the unit at the moment of saving: online checkout (at Pay, not just at search, so a room taken in another tab is caught), walk-ins, staff Edit / Rebook (moving rooms or changing dates), guest rebooking, and loading sample data (samples that would clash with a real booking are skipped). Adding extra guests never changes dates. Check-out day can be the next guest's check-in day. Cancelled bookings free the room. As a safety net the dashboard shows a red **Double booking found** notice if saved data ever contains a clash.
- Past check-in dates are rejected; check-out must be after check-in; stays are 1–30 nights, up to 365 days ahead.
- **Occupancy and extra mattress:** each room fits its base number of guests. At most **1 extra mattress per room**, good for up to 2 extra guests, at **₱250 per extra head per night** (`config.js → fees.extraGuestRate`, `occupancy`). Extra guests = guests − base (max 2). Guest pickers stop at the room's max; the booking summary, walk-in total, deposit (30%) / balance (70%) and receipt all include the fee, e.g. "1 Extra Mattress (2 extra heads × ₱250 × 2 nights) — ₱1,000.00". Service charge and VAT apply to it too. The per-head rate is locked on the booking like the room rate.
- **Extra guests after check-in (staff):** for a checked-in stay, the **Add extra guest** button (person-plus icon in the bookings table, or in the booking details) adds 1–2 extra heads from a chosen starting night to check-out. The preview shows the charge, service charge + VAT and the new balance. It goes on the receipt as "Added during stay" and the booking shows **BALANCE DUE**. Check-out is blocked until the balance is collected: pressing Check out opens **Collect balance** directly.
- **Activities** are not bookable online and show no prices: they are paid on site only, first come first served. Edit them in `config.js → activities`.
- Charges: room charges + extra mattress / guests = subtotal, + 5% service charge + 12% VAT (on subtotal + service).
- Status flow: Confirmed → Checked-in → Checked-out, or Confirmed → Cancelled. Check-in is allowed from the arrival date.
- **Privacy:** guests only see availability, never other guests' bookings. A receipt or booking opens only with its reference **and** the booking email (or for signed-in staff).
- **Before payment** the guest can change or remove the room freely. **After payment the booking is locked.** The guest can then:
  - **Rebook** once to new dates (same room type and number of nights, so no price change), at least 3 days before check-in, if a room is free.
  - **Request a cancellation.** The room stays held until an admin approves. The outcome follows the payment option (see the table above). Admins can waive any fee. Change these in `config.js → policy`.
- **Staff Edit / Rebook:** from the bookings table or by clicking a calendar block. Move a guest to another unit (only rooms free for the dates are listed, including upgrades) or change dates. The new total, amount already paid and the difference (balance due or refund) are shown before saving, and the receipt updates with the revised room, dates, charges and a revision note.

## Folder structure

```
casa-alma/
├── index.html, rooms.html, book.html, invoice.html, gallery.html, manage.html, about.html, history.html
├── admin/            login.html, dashboard.html
├── css/styles.css    all styles; palette tokens at the top
├── js/
│   ├── config.js     prices, rooms, photos, fees, demo accounts, theme  ← edit here
│   ├── seed.js       10 sample bookings (dates relative to today)
│   ├── store.js      dates, pricing, availability, localStorage
│   ├── ui.js         header/footer, toasts, modals, form errors
│   ├── components.js room cards, receipt markup
│   └── pages/*.js    one script per page
├── assets/
│   ├── images/rooms, images/place, images/history, images/brand
│   ├── preloader/    logo preloader (CSS + JS)
│   └── vendor/lucide.min.js
├── README.md
└── TESTING.md
```

**To change a price, photo or room name**, edit `js/config.js` only. **To change colours**, edit the variables at the top of `css/styles.css` (set `theme: 'warm'` in `config.js` for the cream-and-brass alternative).

## Data and robustness

- All data stays in the browser (no server or database, by design for this prototype). Bookings live in `localStorage["casaAlma.bookings.v1"]`, added staff accounts in `casaAlma.users.v1`. **On first visit the site loads 10 sample bookings** (fictional guests from the Santos and Estolloso families, dates around today, mixed statuses and payment options). Before presenting, an admin can press **Clear all bookings** on the dashboard to start from scratch in that browser (rooms, rates, photos and accounts stay), and **Load sample bookings** to bring the 10 samples back. Browsers that had the older samples switch to the new set once; bookings people made themselves are kept.
- Damaged or unreadable stored data never crashes a page: bad records are skipped and the user is told, and fully unreadable data is backed up and replaced with the sample set.
- If the browser blocks storage, the site still works for the session and warns that bookings won't persist.
- All user-entered text is escaped before display.

## Dependencies

- [Lucide](https://lucide.dev) icons 0.460.0 (bundled locally in `assets/vendor`, ISC licence)
- Google Fonts: Playfair Display and Inter
- No jQuery or Bootstrap needed

## Known limitations

- No real backend: data is per browser/device, and anyone can open the dashboard code. Logins are for demonstration only.
- No real payment gateway or email delivery.
- The Google Map needs an internet connection.
- Some hosted previews block print, downloads and embedded maps; open the site directly for those.

## Credits

- All photos (rooms, property, Malumpati Cold Spring) and logo: Casa Alma. Facebook: https://www.facebook.com/casaalma.stay/
- Icons: Lucide. Fonts: Google Fonts.
- Guest names and contact details in the sample data are fictional.

## Members
- Marigold Santos BSIS 1-3
