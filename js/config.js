/* ==================================================================
   Casa Alma — SITE CONFIG
   The one file to edit for prices, rooms, photos, fees, theme and
   demo accounts. Every page reads from window.CA.config.
   ================================================================== */
window.CA = window.CA || {};

(function () {
  'use strict';

  // Pages inside /admin need "../" to reach shared assets.
  var BASE = document.documentElement.getAttribute('data-base') || '';
  var IMG = BASE + 'assets/images/rooms/';
  function photo(name) {
    return { full: IMG + name + '.jpg', thumb: IMG + name + '-sm.jpg' };
  }
  function place(name) {
    var dir = BASE + 'assets/images/place/';
    return { full: dir + name + '.jpg', thumb: dir + name + '-sm.jpg' };
  }

  CA.config = {
    /** 'default' = logo navy + aqua, 'warm' = cream + brass alternative (see css/styles.css). */
    theme: 'default',

    property: {
      name: 'Casa Alma',
      tagline: 'A quiet stay by Malumpati Cold Spring',
      location: 'Brgy. Guia, Malumpati Cold Spring, Pandan, Antique, Philippines 5712',
      mapQuery: 'Malumpati Cold Spring, Brgy. Guia, Pandan, Antique, Philippines',
      mapUrl: 'https://maps.app.goo.gl/55HGJ5VSyhAVWK736', // Casa Alma pin shared by the owner
      phone: '0952 470 4780',
      email: 'stay@casaalma.example', // fictional demo address
      facebook: 'https://www.facebook.com/casaalma.stay/',
      facebookName: 'Casa Alma Malumpati',
      checkInTime: '2:00 PM',
      checkOutTime: '12:00 NN',
      logo: BASE + 'assets/images/brand/logo.jpg'
    },

    currency: { symbol: '₱', code: 'PHP', locale: 'en-PH' },

    /** Charges added on top of the room subtotal. */
    fees: {
      serviceChargeRate: 0.05, // 5% service charge on the room subtotal
      vatRate: 0.12,           // 12% VAT on subtotal + service charge
      extraGuestRate: 250      // per extra guest (above the room's base capacity) per night
    },

    /** Occupancy: each room takes at most 1 extra mattress, good for up to 2 extra guests. */
    occupancy: { maxExtraMattresses: 1, guestsPerMattress: 2 },

    rules: {
      maxNights: 30,
      maxAdvanceDays: 365
    },

    /**
     * After payment a booking is locked. Guests can then only:
     *  - rebook to new dates (same room type, same number of nights), or
     *  - request a cancellation, which an admin approves; the refund is the
     *    amount paid minus a penalty based on how early they cancel.
     */
    policy: {
      // Penalty by days before check-in (checked from the top; first match wins).
      cancellationTiers: [
        { minDaysBefore: 7, rate: 0.10, label: '7 or more days before check-in' },
        { minDaysBefore: 3, rate: 0.25, label: '3 to 6 days before check-in' },
        { minDaysBefore: 0, rate: 0.50, label: 'Less than 3 days before check-in' }
      ],
      // Pay-on-site plans (card guarantee or 30% deposit) use a 48-hour cut-off instead of the tiers above.
      payOnSite: {
        lateCancelHours: 48,    // free cancellation until this many hours before check-in time
        depositRate: 0.30,      // share of the total paid online for the deposit plan
        guaranteeFeeNights: 1,  // card-guarantee penalty: 1 night's charges...
        guaranteeFeeMaxRate: 0.50 // ...or 50% of the stay, whichever is lower
      },
      rebook: {
        allowed: true,
        minDaysBefore: 3, // must ask at least this many days before the original check-in
        maxTimes: 1       // how many times a booking can be moved
      }
    },

    /**
     * Room types. `units` are the physical rooms (5 in total).
     * Unit nicknames are the property's own room names.
     */
    roomTypes: [
      {
        id: 'standard',
        name: 'Standard Room',
        price: 2000,
        capacity: 2,
        bed: '1 double bed',
        size: '18 m²',
        blurb: 'A calm, light-filled room with a double bed, a pair of armchairs and a marble-tiled ensuite.',
        amenities: ['Air-conditioning', 'Hot & cold shower', 'Free Wi-Fi', 'Sitting area', 'Fresh towels'],
        units: [
          { id: 'STD-1', label: 'Standard 1', nickname: 'Lavender' },
          { id: 'STD-2', label: 'Standard 2', nickname: 'Dandelion' }
        ],
        photos: [photo('lavender-1'), photo('dandelion-1'), photo('lavender-2'), photo('dandelion-2')]
      },
      {
        id: 'deluxe',
        name: 'Deluxe Room',
        price: 2250,
        capacity: 2,
        bed: '1 queen bed',
        size: '20 m²',
        blurb: 'Bright and airy with a work desk, a garden-side window and a private bath steps from the bed.',
        amenities: ['Air-conditioning', 'Hot & cold shower', 'Free Wi-Fi', 'Work desk', 'Garden view'],
        units: [{ id: 'DLX-1', label: 'Deluxe 1', nickname: 'Rose' }],
        photos: [photo('rose-1'), photo('rose-2')]
      },
      {
        id: 'family',
        name: 'Family Room',
        price: 3500,
        capacity: 4,
        bed: '2 double beds',
        size: '26 m²',
        blurb: 'Two double beds, a window lounge with armchairs and space for the whole family to unwind.',
        amenities: ['Air-conditioning', 'Hot & cold shower', 'Free Wi-Fi', 'Window lounge', 'Smart TV'],
        units: [{ id: 'FAM-1', label: 'Family 1', nickname: 'Marigold' }],
        photos: [photo('marigold-1-1'), photo('marigold-1'), photo('marigold-2'), photo('marigold-3'), photo('marigold-4')]
      },
      {
        id: 'barkada',
        name: 'Barkada Room',
        price: 3000,
        capacity: 6,
        bed: 'Loft bunk beds',
        size: '28 m²',
        blurb: 'Made for groups of friends: sturdy loft bunks, extra floor space and room for everyone’s gear.',
        amenities: ['Air-conditioning', 'Hot & cold shower', 'Free Wi-Fi', 'Loft bunks', 'Group-friendly'],
        units: [{ id: 'BKD-1', label: 'Barkada 1', nickname: 'Magnolia' }],
        photos: [photo('magnolia-1'), photo('magnolia-2')]
      }
    ],

    /** Activities around the spring. Paid on site only, first come first served (no online booking, no prices shown). */
    activities: [
      { id: 'drone', name: 'Human Drone Pictorial', icon: 'camera', img: place('drone-pictorial'), pos: '50% 45%',
        text: 'Form a circle on the lawn with your group while a drone captures the shot from above. A favourite keepsake for barkadas and families.' },
      { id: 'monkey', name: 'Monkey Bridge', icon: 'cable', img: place('malumpati-aerial'), pos: '50% 60%',
        text: 'Cross the river on a rope bridge with harness and guides. A fun test of balance over the clear spring water.' },
      { id: 'trek', name: 'Blue Lagoon Trekking', icon: 'footprints', img: place('blue-lagoon'), pos: '50% 50%',
        text: 'A guided walk upriver through the forest to the Blue Lagoon, with stops to swim in its deep turquoise pool.' },
      { id: 'tubing', name: 'Water Tubing', icon: 'life-buoy', img: place('trekking'), pos: '50% 50%',
        text: 'Float down the river on an inner tube with a helmet, life vest and local guides. Gentle current, lots of laughs.' }
    ],

    /** Gallery: all photos are Casa Alma's own (Exterior, Amenities, Rooms). */
    gallery: [
      { img: place('casa-alma-front'), category: 'Exterior', caption: 'Casa Alma, front view' },
      { img: place('aerial-main-pool'), category: 'Exterior', caption: 'Malumpati main pool from above' },
      { img: place('aerial-view-main-pool'), category: 'Exterior', caption: 'Aerial view of the main pool' },
      { img: place('blue-lagoon'), category: 'Exterior', caption: 'The Blue Lagoon' },
      { img: place('main-pool'), category: 'Exterior', caption: 'Swimming at the main pool' },
      { img: place('trekking'), category: 'Exterior', caption: 'River trekking adventure' },
      { img: place('drone-pictorial'), category: 'Exterior', caption: 'Human drone pictorial' },
      { img: place('shared-living-room'), category: 'Amenities', caption: 'Shared living and dining area' },
      { img: place('kitchen-dining'), category: 'Amenities', caption: 'Dining table and lounge' },
      { img: place('kitchen-entrance'), category: 'Amenities', caption: 'Kitchen entrance' },
      { img: place('standard-rooms-hall'), category: 'Rooms', caption: 'Standard Rooms hallway' },
      { img: photo('lavender-1'), category: 'Rooms', caption: 'Standard Room \u00B7 Lavender' },
      { img: photo('dandelion-1'), category: 'Rooms', caption: 'Standard Room \u00B7 Dandelion' },
      { img: photo('rose-1'), category: 'Rooms', caption: 'Deluxe Room \u00B7 Rose' },
      { img: photo('marigold-1-1'), category: 'Rooms', caption: 'Family Room \u00B7 Marigold' },
      { img: photo('magnolia-1'), category: 'Rooms', caption: 'Barkada Room \u00B7 Magnolia' }
    ],

    heroImage: { full: BASE + 'assets/images/place/malumpati-aerial.jpg' },

    /**
     * Ways to pay on arrival or at check-out (all simulated). Logos are drawn in
     * js/ui.js (payLogo). `staffOnly` methods appear only in the staff portal.
     */
    /** Where guests send e-wallet or bank payments (sample details for the prototype). */
    payTo: {
      gcash: 'GCash 0952 470 4780 · Casa Alma',
      maya: 'Maya 0952 470 4780 · Casa Alma',
      bank: 'Sample Bank · Casa Alma Guesthouse · 0000-1234-5678 (sample account)'
    },

    paymentMethods: [
      { id: 'gcash', label: 'GCash', hint: 'Scan our QR at the front desk' },
      { id: 'maya', label: 'Maya', hint: 'Scan our QR at the front desk' },
      { id: 'bank', label: 'Bank transfer', hint: 'Transfer before or on arrival' },
      { id: 'cash', label: 'Cash', hint: 'Pay in pesos at the front desk' },
      { id: 'card', label: 'Card terminal', hint: 'Credit or debit card at the desk', staffOnly: true }
    ],

    /** Demo accounts shown on the login screen. Front-end only; not secure. */
    demoAccounts: [
      { role: 'admin', username: 'admin', password: 'admin123', name: 'Alma Chan', title: 'Administrator' },
      { role: 'staff', username: 'staff', password: 'staff123', name: 'Marigold Santos', title: 'Front Desk' }
    ],

    /** What each role may do in the portal. */
    permissions: {
      admin: { cancel: true, approveCancel: true, walkIn: true, updateStatus: true, resetData: true, manageMedia: true, manageRates: true, viewRevenue: true, chargeFee: true },
      staff: { cancel: false, approveCancel: true, walkIn: true, updateStatus: true, resetData: false, manageMedia: false, manageRates: true, viewRevenue: false, chargeFee: true }
    }
  };

  /** Maximum occupancy = base capacity + guests on the extra mattress. */
  CA.config.roomTypes.forEach(function (t) {
    t.maxGuests = t.capacity + CA.config.occupancy.maxExtraMattresses * CA.config.occupancy.guestsPerMattress;
  });

  /** All physical units in display order (calendar rows). */
  CA.config.units = [];
  CA.config.roomTypes.forEach(function (t) {
    t.units.forEach(function (u) {
      CA.config.units.push({ id: u.id, label: u.label, nickname: u.nickname, typeId: t.id });
    });
  });

  if (CA.config.theme !== 'default') {
    document.documentElement.setAttribute('data-theme', CA.config.theme);
  }
})();
