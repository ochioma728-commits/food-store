# Saffron & Hearth — Wood-Fired Mediterranean Bistro

A responsive, full-stack restaurant website built with Node.js, REST APIs, JSON file persistence, and vanilla HTML5/CSS3/ES6+.

## Features

- **Responsive Design**: Adaptive layout across desktop, tablet, and mobile viewports with a slide-down mobile navigation drawer.
- **Interactive Menu**: Course categories, dietary filters (`V`, `VG`, `GF`, `Spicy`), live search, sorting, custom dish add-ons, and special kitchen notes.
- **Two-Step Checkout & Payment Gate**:
  - Slide-over cart drawer with pickup/delivery toggle, promo codes (`HEARTH10`, `WELCOME15`, `DATE5`), tax calculation, and tip selection.
  - Mandatory payment authorization step (`POST /api/payments/authorize`) supporting Credit/Debit Card (with Luhn validation and demo card fill) or Digital Wallet before order creation.
- **Live Order Tracker**: Track orders by ID (or numeric shorthand, e.g. `1001`) with live polling and a 5-stage kitchen progress view.
- **Real-Time Table Reservations**: Date, party size, and dining-zone capacity checks (`Main Dining Room`, `Chef's Counter`, `Olive Garden Patio`, `Velvet Corner Booth`), instant confirmation codes, and reservation lookup/cancellation.
- **Kitchen & Host Portal**: Staff view to advance live order statuses, seat/cancel reservations, and toggle dish availability (`86` / restore).
- **Guest Reviews & Newsletter**: Persistent guest reviews with aggregate ratings and seasonal supper club email signups.

## Running Locally

```bash
npm start
```

Then open [http://localhost:3000](http://localhost:3000).

## Running Tests

```bash
npm test
```
