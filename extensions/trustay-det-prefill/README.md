# TruStay DET HH 2.0 Assisted Pre-Fill Chrome Extension (Manifest V3)

Scoped strictly to `https://hh.det.gov.ae/Client/Checkin/AddCheckin`.

## Security & Human-in-the-Loop Design
- Uses a **short-lived (30-minute TTL) Staff Session Token** issued from TruStay Ops (`/admin` or `POST /api/staff/session`) stored only in `chrome.storage.session` (wiped automatically when Chrome closes).
- Fetches verified booking and guest JSON from `GET /api/det/bookings`.
- Populates **Unit Code, Guest Name, Document Type/Number, Nationality, Date of Birth, Expiry Date, and Check-in/Check-out Dates** on explicit staff click.
- **Never** automates OTP, CAPTCHA, or final Save submission — staff always reviews and clicks Save manually.

## Installation (Chrome Developer Mode)
1. Open `chrome://extensions` in Google Chrome.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select `extensions/trustay-det-prefill/`.
4. Open `/admin` in TruStay, generate a 30-minute **DET Extension Token**, paste it into the extension popup, open `https://hh.det.gov.ae/Client/Checkin/AddCheckin`, and click **Auto-Fill from TruStay**.
