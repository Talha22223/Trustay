# TruStay AI Guest Concierge & Operations Automation System

**Powered by AL Bayan AI** · Production Full-Stack Guest Concierge & Pre-Arrival Automation for TruStay Vacation Home Rentals (Dubai).

## Stack & Architecture

- **Frontend:** Next.js 15 (App Router, React 19, TypeScript strict mode) + Tailwind CSS v4 with full global Arabic RTL (`dir="rtl"`, `lang="ar"`) and logical CSS properties (`ps-`, `pe-`, `ms-`, `me-`, `text-start`, `text-end`).
- **Backend API Layer:** Strict REST API routes (`src/app/api/**`) with Zod validation, sliding-window rate limiting (`auth`, `api`, `upload`, `chat`), explicit `ALLOWED_ORIGINS` CORS allowlist, security headers, and deterministic structured error envelopes (`{ error: { code, message, details?, requestId } }`).
- **Database:** PostgreSQL / Supabase (`units`, `bookings`, `guests`, `messages`, `audit_logs`, `admin_settings`, `uploaded_documents`, `reception_dispatches`, `booking_documents`) with Row Level Security enabled and transactional `SELECT ... FOR UPDATE` state machine & idempotency enforcement.
- **Encrypted Private Storage & Retention:** Strictly private Supabase Storage (`public = false`) OR S3-compatible private bucket (`AES256` / `aws:kms` encryption + Public Access Block verification), binary magic-byte validation (JPG/PNG/PDF, max 10 MB), 15-minute signed URLs only, and configurable post-checkout retention purge (`npm run retention:purge`).
- **AI OCR Gate:** Multi-provider Vision LLM (Gemini / OpenAI) and AWS Textract `AnalyzeID` returning strict PRD JSON with `confidence_score < 0.85`, expiry, glare/blur, and guest-count mismatch rejection + localized EN/AR/FR/HI re-upload guidance.
- **Automated Building Reception Emailer:** Maps `unit_id -> units.reception_email`, renders the exact PRD template with in-memory verified ID attachments, honors `admin_settings.auto_send_reception_email` (auto-send vs pending approval draft), and enforces DB-level idempotency across duplicate webhooks via Resend API or SMTP/TLS (`nodemailer`).
- **Booking Agreement & Tax Invoice PDF Engine:** Server-side Puppeteer (`puppeteer-core`) HTML-to-PDF rendering with TruStay branding, guest/ID details, itemized AED breakdown (nightly rate, cleaning fee, 5% VAT, Dubai Tourism Dirham fee, total AED, refundable security deposit), private vault storage, PostgreSQL metadata, and short-TTL signed download delivery in chat.

## Setup & Commands

1. Copy `.env.example` to `.env` and populate your PostgreSQL, storage (Supabase or S3), security secrets, OCR provider, and email transport credentials.
2. Install dependencies & run migrations + unit seed:
   ```bash
   npm install
   npm run db:migrate
   npm run db:seed
   ```
3. Issue a signed QR magic link, run retention purge, run T-48h/T-24h reminders, or launch the DET assisted Playwright fallback:
   ```bash
   npm run qr:issue -- TS-2215-XXXX
   npm run retention:purge -- --dry-run
   npm run worker:reminders -- --dry-run
   STAFF_SESSION_TOKEN=<30-min-token> npm run det:prefill -- TS-2215-XXXX
   ```
4. **Operations Portal & DET Chrome Extension:**
   - Open `/admin` to view the live bookings pipeline, 1-click Copy Keyless Ops Alert Cards, **Mark Added to Keyless** action, emergency staff takeover flags, and generate 30-minute DET extension tokens.
   - Load `extensions/trustay-det-prefill/` via `chrome://extensions` (Developer Mode -> Load unpacked) for assisted pre-fill on `https://hh.det.gov.ae/Client/Checkin/AddCheckin`.

## Core API Endpoints

| Endpoint | Auth | Purpose |
| --- | --- | --- |
| `GET /api/health` | Public | Database connectivity health check |
| `GET/POST /api/qr/resolve` | Magic token or Phone | Resolves QR link / reservation code, persists `preferred_lang`, sets `HttpOnly` stay cookie |
| `POST /api/bookings` | `X-Admin-Api-Key` | Creates booking and returns signed QR SVG + magic URL |
| `GET /api/bookings/[id]` | Stay session / token | Returns booking, unit, masked guest records, intake status, messages, PDFs, reception dispatch |
| `GET /api/bookings/[id]/qr` | `X-Admin-Api-Key` | Regenerates signed magic URL & QR SVG |
| `PATCH /api/bookings/[id]/language` | Stay session / token | Persists `preferred_lang` (`en`, `ar`, `fr`, `hi`) |
| `PATCH /api/bookings/[id]/intake` | Stay session / token | Validates arrival time, parking boolean + bay/level notes, Keyless personal email |
| `POST /api/bookings/[id]/documents` | Stay session / token | Multipart JPG/PNG/PDF upload (`passport`, `emirates_id`, `flight`, `maintenance`, `chat-attachment`) to private encrypted vault |
| `POST /api/bookings/[id]/documents/ocr` | Stay session / token | Vision LLM / AWS Textract OCR gate with `< 0.85` confidence, expiry, glare/blur, and guest-count mismatch checks + EN/AR/FR/HI re-upload guidance |
| `POST /api/bookings/[id]/guests` | Stay session / token | Registers guest ID matching `num_guests` and `expiryDate > checkOutDate`, advances state machine |
| `GET /api/bookings/[id]/documents/[guestId]/signed-url` | Stay session / token | Mints short-TTL (900s) signed URL for private guest ID or uploaded document |
| `GET/POST /api/bookings/[id]/reception-email` | Stay / Admin | Inspects, triggers, or approves idempotent building reception email with verified ID attachments |
| `GET/POST /api/bookings/[id]/pdfs` | Stay / Admin | Generates TruStay Booking Agreement & Tax Invoice PDF via Puppeteer and delivers signed link in chat |
| `GET /api/bookings/[id]/pdfs/[pdfId]/signed-url` | Stay session / token | Mints fresh 15-minute signed download URL for stored booking PDF |
| `POST /api/bookings/[id]/transition` | Stay / Admin | Enforces `pending_info -> partial_info -> ready_for_reception -> completed` |
| `GET/POST /api/bookings/[id]/messages` | Stay session / token | Persisted multilingual AI Concierge grounded in live PostgreSQL unit & booking records |
| `POST /api/bookings/[id]/messages/stream` | Stay session / token | SSE streaming unit-scoped RAG concierge (< 1.5s TTFB) with emergency/human/low-confidence handoff & Slack/WhatsApp Ops webhooks |
| `GET/POST /api/bookings/[id]/keyless` | Stay / Admin | Returns 1-click copy Keyless Ops Card (`1639087100`); admin marks `keyless_added=true` and notifies guest |
| `POST /api/bookings/[id]/det-registered` | Staff Bearer / Admin | Marks `bookings.det_registered=true` after manual DET portal Save |
| `POST /api/staff/session` | `X-Admin-Api-Key` | Issues short-lived (30-min) HMAC + DB-audited staff Bearer token for DET extension |
| `GET /api/det/bookings` & `[id]` | Staff Bearer | Returns verified booking/guest JSON for `hh.det.gov.ae/Client/Checkin/AddCheckin` pre-fill |
| `GET /api/admin/pipeline` | `X-Admin-Api-Key` | Operations pipeline, Keyless cards, takeover flags, and Ops alert feed |
| `POST /api/admin/workers/pre-arrival-reminders` | `X-Admin-Api-Key` | Idempotent T-48h & T-24h pre-arrival reminder sweep for incomplete bookings |
| `GET/PATCH /api/admin/settings` | `X-Admin-Api-Key` | Manages `auto_send_reception_email` and `retention_days` |
| `POST /api/admin/retention/purge` | `X-Admin-Api-Key` | Runs configurable post-checkout private document purge (`dryRun` supported) with audit logging |

## Verification

```bash
npm run typecheck
npm run lint
npm test
npm run build
```
