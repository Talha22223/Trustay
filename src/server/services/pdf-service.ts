import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
import { getEnv } from '@/server/config/env';
import type { TruStayRepository } from '@/server/db/repository';
import { AppError, ERROR_CODES } from '@/server/errors/app-error';
import { calculateStayNights } from '@/server/services/reception-email-service';
import type { PrivateIdStorage } from '@/server/storage/private-id-storage';
import type {
  BookingDocumentRecord,
  BookingDocumentType,
  BookingRecord,
  FinancialBreakdown,
  GuestRecord,
  Language,
  MessageRecord,
  PublicBookingDocumentView,
  UnitRecord,
} from '@/types/domain';

export interface PdfRenderer {
  renderHtmlToPdfBuffer(html: string): Promise<Buffer>;
}

const DEFAULT_BROWSER_CANDIDATES = [
  // Windows Chrome & Edge
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  // Linux / Docker Chromium
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  // macOS Chrome
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
];

export function resolveChromiumExecutablePath(): string | null {
  const configured = getEnv().PUPPETEER_EXECUTABLE_PATH?.trim();
  if (configured && fs.existsSync(configured)) {
    return configured;
  }
  for (const candidate of DEFAULT_BROWSER_CANDIDATES) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

const SPARTICUZ_CHROMIUM_VERSION = '158.0.1';

function getDefaultServerlessChromiumPackUrl(): string {
  const arch = process.arch === 'arm64' ? 'arm64' : 'x64';
  return `https://github.com/Sparticuz/chromium/releases/download/v${SPARTICUZ_CHROMIUM_VERSION}/chromium-v${SPARTICUZ_CHROMIUM_VERSION}-pack.${arch}.tar`;
}

export class PuppeteerPdfRenderer implements PdfRenderer {
  async renderHtmlToPdfBuffer(html: string): Promise<Buffer> {
    const localExecutablePath = resolveChromiumExecutablePath();
    let launchOptions: Parameters<typeof puppeteer.launch>[0];

    if (localExecutablePath) {
      launchOptions = {
        executablePath: localExecutablePath,
        headless: true,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-gpu',
        ],
      };
    } else if (process.platform === 'linux') {
      try {
        const chromiumModule = await import('@sparticuz/chromium-min');
        const chromium = chromiumModule.default;
        chromium.setGraphicsMode = false;
        const packUrl =
          getEnv().CHROMIUM_PACK_URL ?? getDefaultServerlessChromiumPackUrl();
        const serverlessExecutablePath = await chromium.executablePath(packUrl);

        launchOptions = {
          executablePath: serverlessExecutablePath,
          headless: 'shell',
          args: chromium.args,
        };
      } catch (error) {
        throw new AppError(
          ERROR_CODES.PDF_RENDER_FAILED,
          'Failed to initialize serverless Chromium for PDF rendering on Linux/Vercel.',
          503,
          { cause: error instanceof Error ? error.message : 'unknown' }
        );
      }
    } else {
      throw new AppError(
        ERROR_CODES.PDF_RENDER_FAILED,
        'No Chromium/Chrome executable found for Puppeteer PDF rendering. Set PUPPETEER_EXECUTABLE_PATH.',
        503
      );
    }

    const browser = await puppeteer.launch(launchOptions);

    try {
      const page = await browser.newPage();
      await page.setContent(html, { waitUntil: 'load' });
      const pdfBytes = await page.pdf({
        format: 'A4',
        printBackground: true,
        margin: { top: '14mm', right: '14mm', bottom: '16mm', left: '14mm' },
      });
      return Buffer.from(pdfBytes);
    } catch (error) {
      throw new AppError(
        ERROR_CODES.PDF_RENDER_FAILED,
        'Puppeteer failed to render TruStay PDF document.',
        500,
        { cause: error instanceof Error ? error.message : 'unknown' }
      );
    } finally {
      await browser.close();
    }
  }
}

export function computeFinancialBreakdown(
  booking: BookingRecord,
  unit: UnitRecord
): FinancialBreakdown {
  const nights = calculateStayNights(booking.checkInDate, booking.checkOutDate);
  const nightlyRateAed = Number((unit.nightlyRateAed ?? 750).toFixed(2));
  const accommodationSubtotalAed = Number((nightlyRateAed * nights).toFixed(2));
  const cleaningFeeAed = Number((unit.cleaningFeeAed ?? 250).toFixed(2));
  const tourismDirhamPerNightAed = Number((unit.tourismDirhamPerNightAed ?? 10).toFixed(2));
  const tourismDirhamTotalAed = Number((tourismDirhamPerNightAed * nights).toFixed(2));
  const vatRate = 0.05;
  const taxableBase = accommodationSubtotalAed + cleaningFeeAed;
  const vatAmountAed = Number((taxableBase * vatRate).toFixed(2));
  const computedTotal = Number(
    (taxableBase + vatAmountAed + tourismDirhamTotalAed).toFixed(2)
  );
  const totalAed =
    booking.totalAmountAed !== null
      ? Number(booking.totalAmountAed.toFixed(2))
      : computedTotal;
  const securityDepositAed = Number((unit.securityDepositAed ?? 1500).toFixed(2));

  return {
    nights,
    nightlyRateAed,
    accommodationSubtotalAed,
    cleaningFeeAed,
    tourismDirhamPerNightAed,
    tourismDirhamTotalAed,
    vatRate,
    vatAmountAed,
    totalAed,
    securityDepositAed,
  };
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function buildTruStayPdfHtml(params: {
  booking: BookingRecord;
  unit: UnitRecord;
  guests: GuestRecord[];
  financial: FinancialBreakdown;
  docType: BookingDocumentType;
  invoiceNumber: string;
  issuedDateIso: string;
  trn: string;
}): string {
  const {
    booking,
    unit,
    guests,
    financial,
    docType,
    invoiceNumber,
    issuedDateIso,
    trn,
  } = params;

  const primaryGuest = guests.find((g) => g.isPrimary) ?? guests[0];
  const primaryGuestName = primaryGuest?.fullName ?? 'Registered Guest';
  const primaryDocNumber = primaryGuest?.documentNumber ?? 'Pending Verification';
  const primaryDocType =
    primaryGuest?.documentType === 'emirates_id' ? 'Emirates ID' : 'Passport';
  const primaryNationality = primaryGuest?.nationality ?? '—';

  const documentTitle =
    docType === 'booking_agreement'
      ? 'Holiday Home Booking Agreement'
      : docType === 'tax_invoice'
        ? 'Tax Invoice'
        : 'Booking Agreement & Tax Invoice';

  const guestRowsHtml =
    guests.length > 0
      ? guests
          .map(
            (g, idx) => `
          <tr>
            <td>${idx + 1}</td>
            <td><strong>${escapeHtml(g.fullName)}</strong></td>
            <td>${g.documentType === 'emirates_id' ? 'Emirates ID' : 'Passport'}</td>
            <td style="font-family: monospace;">${escapeHtml(g.documentNumber)}</td>
            <td>${escapeHtml(g.nationality)}</td>
            <td>${escapeHtml(g.expiryDate)}</td>
          </tr>`
          )
          .join('')
      : `<tr><td colspan="6">Primary guest details pending ID verification.</td></tr>`;

  const showInvoiceSection =
    docType === 'tax_invoice' || docType === 'agreement_and_invoice';
  const showAgreementSection =
    docType === 'booking_agreement' || docType === 'agreement_and_invoice';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>TruStay — ${escapeHtml(documentTitle)} (${escapeHtml(invoiceNumber)})</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      background: #FBF8F3;
      color: #1F1A14;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      font-size: 11.5px;
      line-height: 1.5;
    }
    .sheet {
      background: #FFFFFF;
      border: 1px solid #E9DEC9;
      border-radius: 14px;
      padding: 26px 28px;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #B8860B;
      padding-bottom: 14px;
      margin-bottom: 18px;
    }
    .brand-title {
      font-family: Georgia, "Times New Roman", serif;
      font-size: 28px;
      font-weight: 700;
      color: #1F1A14;
      margin: 0;
      letter-spacing: -0.02em;
    }
    .brand-sub {
      font-size: 9px;
      letter-spacing: 0.24em;
      text-transform: uppercase;
      color: #8C6D1F;
      font-weight: 700;
      margin-top: 2px;
    }
    .meta-box {
      text-align: right;
    }
    .doc-badge {
      display: inline-block;
      background: #F6ECCE;
      color: #7A5907;
      border: 1px solid #DFC98E;
      border-radius: 999px;
      padding: 4px 12px;
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }
    .meta-line {
      margin-top: 4px;
      font-size: 10.5px;
      color: #4E4438;
    }
    .grid-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
      margin-bottom: 16px;
    }
    .card {
      background: #FBF8F3;
      border: 1px solid #E9DEC9;
      border-radius: 10px;
      padding: 12px 14px;
    }
    .card h3 {
      margin: 0 0 6px 0;
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: #8C6D1F;
    }
    .kv {
      margin: 2px 0;
    }
    .section-title {
      margin: 18px 0 8px 0;
      font-size: 12.5px;
      font-weight: 700;
      color: #1F1A14;
      border-left: 3px solid #B8860B;
      padding-left: 8px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 6px;
      font-size: 11px;
    }
    th {
      background: #F6ECCE;
      color: #1F1A14;
      text-align: left;
      padding: 7px 9px;
      border: 1px solid #E5D4A3;
      font-weight: 700;
    }
    td {
      padding: 7px 9px;
      border: 1px solid #EFE6D6;
      vertical-align: top;
    }
    .num {
      text-align: right;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .total-row td {
      background: #1F1A14;
      color: #FFFFFF;
      font-weight: 700;
      font-size: 12px;
      border-color: #1F1A14;
    }
    .deposit-box {
      margin-top: 14px;
      background: #FEF9EC;
      border: 1px solid #DFC06C;
      border-radius: 10px;
      padding: 11px 14px;
    }
    .rules {
      white-space: pre-line;
      font-size: 10.5px;
      color: #3E352A;
      margin-top: 6px;
    }
    .signatures {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 24px;
      margin-top: 22px;
      padding-top: 12px;
    }
    .sig-line {
      border-top: 1px solid #8E816F;
      padding-top: 5px;
      font-size: 10px;
      color: #5A4D3F;
    }
    .footer {
      margin-top: 18px;
      padding-top: 10px;
      border-top: 1px solid #E9DEC9;
      display: flex;
      justify-content: space-between;
      font-size: 9.5px;
      color: #786C5C;
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div>
        <p class="brand-title">TruStay</p>
        <div class="brand-sub">Vacation Home Rentals · Dubai, UAE</div>
        <div class="meta-line">UAE Tax Registration No. (TRN): <strong>${escapeHtml(trn)}</strong></div>
      </div>
      <div class="meta-box">
        <span class="doc-badge">${escapeHtml(documentTitle)}</span>
        <div class="meta-line">Invoice / Ref: <strong>${escapeHtml(invoiceNumber)}</strong></div>
        <div class="meta-line">Reservation Code: <strong>${escapeHtml(booking.reservationCode)}</strong></div>
        <div class="meta-line">Issued Date: ${escapeHtml(issuedDateIso)}</div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <h3>Primary Guest &amp; Identification</h3>
        <div class="kv"><strong>Name:</strong> ${escapeHtml(primaryGuestName)}</div>
        <div class="kv"><strong>${escapeHtml(primaryDocType)} No.:</strong> <span style="font-family: monospace;">${escapeHtml(primaryDocNumber)}</span></div>
        <div class="kv"><strong>Nationality:</strong> ${escapeHtml(primaryNationality)}</div>
        <div class="kv"><strong>Email (Keyless):</strong> ${escapeHtml(booking.guestEmail ?? '—')}</div>
        <div class="kv"><strong>Phone:</strong> ${escapeHtml(booking.guestPhone ?? '—')}</div>
      </div>
      <div class="card">
        <h3>Licensed Holiday Home &amp; Stay Details</h3>
        <div class="kv"><strong>Unit:</strong> ${escapeHtml(unit.name)}</div>
        <div class="kv"><strong>Address:</strong> ${escapeHtml(unit.address)}</div>
        <div class="kv"><strong>Dubai DET Unit Code:</strong> <span style="font-family: monospace;">${escapeHtml(unit.detUnitCode ?? 'N/A')}</span></div>
        <div class="kv"><strong>Check-in:</strong> ${escapeHtml(booking.checkInDate)} (from ${escapeHtml(unit.checkInTime)})</div>
        <div class="kv"><strong>Check-out:</strong> ${escapeHtml(booking.checkOutDate)} (by ${escapeHtml(unit.checkOutTime)})</div>
        <div class="kv"><strong>Duration:</strong> ${financial.nights} night(s) · ${booking.numGuests} guest(s)</div>
      </div>
    </div>

    <div class="section-title">Registered Occupants (Dubai DET Compliance)</div>
    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>Full Name</th>
          <th>Document Type</th>
          <th>Document Number</th>
          <th>Nationality</th>
          <th>Expiry Date</th>
        </tr>
      </thead>
      <tbody>
        ${guestRowsHtml}
      </tbody>
    </table>

    ${
      showInvoiceSection
        ? `
    <div class="section-title">Tax Invoice &amp; Fee Breakdown (AED)</div>
    <table>
      <thead>
        <tr>
          <th>Description</th>
          <th class="num">Qty / Rate</th>
          <th class="num">Amount (AED)</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>Holiday Home Accommodation — ${escapeHtml(unit.name)}</td>
          <td class="num">${financial.nights} night(s) × AED ${financial.nightlyRateAed.toFixed(2)}</td>
          <td class="num">${financial.accommodationSubtotalAed.toFixed(2)}</td>
        </tr>
        <tr>
          <td>Professional Turnover &amp; Linen Cleaning Fee</td>
          <td class="num">1 stay</td>
          <td class="num">${financial.cleaningFeeAed.toFixed(2)}</td>
        </tr>
        <tr>
          <td>UAE Value Added Tax (VAT @ ${(financial.vatRate * 100).toFixed(0)}%)</td>
          <td class="num">5% of AED ${(financial.accommodationSubtotalAed + financial.cleaningFeeAed).toFixed(2)}</td>
          <td class="num">${financial.vatAmountAed.toFixed(2)}</td>
        </tr>
        <tr>
          <td>Dubai Tourism Dirham Fee (DET Statutory Levy)</td>
          <td class="num">${financial.nights} night(s) × AED ${financial.tourismDirhamPerNightAed.toFixed(2)}</td>
          <td class="num">${financial.tourismDirhamTotalAed.toFixed(2)}</td>
        </tr>
        <tr class="total-row">
          <td colspan="2">TOTAL PAYABLE (AED)</td>
          <td class="num">AED ${financial.totalAed.toFixed(2)}</td>
        </tr>
      </tbody>
    </table>`
        : ''
    }

    <div class="deposit-box">
      <strong>Refundable Security Deposit Terms — AED ${financial.securityDepositAed.toFixed(2)}</strong><br />
      A refundable security deposit of <strong>AED ${financial.securityDepositAed.toFixed(2)}</strong> applies to cover property damages, missing access cards/keys, unauthorized indoor smoking penalties (AED 1,000), or breaches of building regulations. The deposit is released in full following post-checkout inspection provided no deductions apply.
    </div>

    ${
      showAgreementSection
        ? `
    <div class="section-title">Short-Term Rental Agreement &amp; House Rules</div>
    <div class="rules">${escapeHtml(
      unit.houseRules ??
        'All staying guests agree to comply with Dubai Department of Economy & Tourism (DET) Holiday Homes regulations, building quiet hours, and non-smoking policies.'
    )}</div>
    <div class="signatures">
      <div class="sig-line"><strong>Guest Acknowledgement:</strong> ${escapeHtml(primaryGuestName)} · Date: ${escapeHtml(issuedDateIso)}</div>
      <div class="sig-line"><strong>Operator:</strong> TruStay Vacation Home Rentals (Dubai, UAE)</div>
    </div>`
        : ''
    }

    <div class="footer">
      <span>TruStay Vacation Home Rentals · Dubai Holiday Homes Operator</span>
      <span>Powered by AL Bayan AI · Private Encrypted Document</span>
    </div>
  </div>
</body>
</html>`;
}

function buildPdfChatDeliveryMessage(params: {
  language: Language;
  invoiceNumber: string;
  unitName: string;
  totalAed: number;
  nights: number;
}): string {
  const { language, invoiceNumber, unitName, totalAed, nights } = params;
  if (language === 'ar') {
    return `تم إصدار اتفاقية الحجز والفاتورة الضريبية (${invoiceNumber}) لإقامتك في ${unitName} (${nights} ليلة — الإجمالي AED ${totalAed.toFixed(
      2
    )}). يمكنك تحميل نسخة PDF عبر الرابط المؤمّن أدناه (صالح لمدة 15 دقيقة).`;
  }
  if (language === 'fr') {
    return `Votre contrat de séjour et facture fiscale (${invoiceNumber}) pour ${unitName} (${nights} nuit(s) — Total AED ${totalAed.toFixed(
      2
    )}) est prêt. Utilisez le bouton sécurisé ci-dessous pour télécharger votre PDF (lien signé valable 15 minutes).`;
  }
  if (language === 'hi') {
    return `${unitName} (${nights} रातें — कुल AED ${totalAed.toFixed(
      2
    )}) के लिए आपका बुकिंग अनुबंध और टैक्स इनवॉइस (${invoiceNumber}) तैयार है। नीचे दिए सुरक्षित बटन से PDF डाउनलोड करें (15-मिनट वैध साइन लिंक)।`;
  }
  return `Your TruStay Booking Agreement & Tax Invoice (${invoiceNumber}) for ${unitName} (${nights} night(s) — Total AED ${totalAed.toFixed(
    2
  )}) is ready. Tap the secure button below to download your PDF via a 15-minute encrypted link.`;
}

export function sanitizeBookingDocumentForClient(
  doc: BookingDocumentRecord
): PublicBookingDocumentView {
  return {
    id: doc.id,
    bookingId: doc.bookingId,
    docType: doc.docType,
    invoiceNumber: doc.invoiceNumber,
    mimeType: doc.mimeType,
    sizeBytes: doc.sizeBytes,
    sha256: doc.sha256,
    financialBreakdown: doc.financialBreakdown,
    deliveredMessageId: doc.deliveredMessageId,
    isPurged: Boolean(doc.purgedAt),
    createdAt: doc.createdAt,
  };
}

export class BookingPdfService {
  constructor(
    private readonly repo: TruStayRepository,
    private readonly storage: PrivateIdStorage,
    private readonly renderer: PdfRenderer
  ) {}

  async generateAndDeliverPdf(params: {
    bookingId: string;
    docType: BookingDocumentType;
    deliverInChat: boolean;
    language?: Language;
    actorType: 'guest' | 'staff' | 'system';
    actorId?: string | null;
    requestId?: string | null;
    ipAddress?: string | null;
    userAgent?: string | null;
  }): Promise<{
    document: PublicBookingDocumentView;
    signedUrl: string;
    signedUrlExpiresInSeconds: number;
    chatMessage: MessageRecord | null;
  }> {
    const booking = await this.repo.findBookingById(params.bookingId);
    if (!booking) {
      throw new AppError(ERROR_CODES.BOOKING_NOT_FOUND, 'Booking not found.', 404);
    }

    const unit = await this.repo.findUnitById(booking.unitId);
    if (!unit) {
      throw new AppError(ERROR_CODES.UNIT_NOT_FOUND, 'Associated unit not found.', 404);
    }

    const guests = await this.repo.listGuestsByBookingId(booking.id);
    const financial = computeFinancialBreakdown(booking, unit);
    const issuedDateIso = new Date().toISOString().slice(0, 10);
    const suffix = Date.now().toString(36).toUpperCase().slice(-5);
    const invoiceNumber = `TS-INV-${booking.reservationCode.replace(/[^A-Z0-9]/g, '').slice(-8)}-${suffix}`;

    const html = buildTruStayPdfHtml({
      booking,
      unit,
      guests,
      financial,
      docType: params.docType,
      invoiceNumber,
      issuedDateIso,
      trn: getEnv().TRUSTAY_TRN,
    });

    const pdfBuffer = await this.renderer.renderHtmlToPdfBuffer(html);
    if (
      pdfBuffer.length < 5 ||
      pdfBuffer.subarray(0, 5).toString('ascii') !== '%PDF-'
    ) {
      throw new AppError(
        ERROR_CODES.PDF_RENDER_FAILED,
        'Rendered document failed PDF header verification.',
        500
      );
    }

    const uploaded = await this.storage.uploadDocument({
      bookingId: booking.id,
      category: 'pdf-document',
      originalFileName: `${invoiceNumber}.pdf`,
      mimeType: 'application/pdf',
      buffer: pdfBuffer,
    });

    const activeLang = params.language ?? booking.preferredLang;
    const { savedDoc, chatMessage } = await this.repo.withTransaction(async (tx) => {
      let createdDoc = await tx.createBookingDocument({
        bookingId: booking.id,
        docType: params.docType,
        invoiceNumber,
        storageBucket: uploaded.bucket,
        storagePath: uploaded.storagePath,
        privateUri: uploaded.privateUri,
        sizeBytes: uploaded.sizeBytes,
        sha256: uploaded.sha256,
        financialBreakdown: financial,
      });

      let deliveredMsg: MessageRecord | null = null;
      if (params.deliverInChat) {
        deliveredMsg = await tx.createMessage({
          bookingId: booking.id,
          sender: 'bot',
          content: buildPdfChatDeliveryMessage({
            language: activeLang,
            invoiceNumber,
            unitName: unit.name,
            totalAed: financial.totalAed,
            nights: financial.nights,
          }),
          language: activeLang,
          attachments: [
            {
              storageBucket: uploaded.bucket,
              storagePath: uploaded.storagePath,
              fileName: `${invoiceNumber}.pdf`,
              mimeType: 'application/pdf',
              sizeBytes: uploaded.sizeBytes,
              sha256: uploaded.sha256,
              documentId: createdDoc.id,
            },
          ],
          metadata: {
            kind: 'booking_pdf_delivery',
            bookingDocumentId: createdDoc.id,
            docType: params.docType,
            invoiceNumber,
            totalAed: financial.totalAed,
            signedUrlEndpoint: `/api/bookings/${encodeURIComponent(
              booking.reservationCode
            )}/pdfs/${createdDoc.id}/signed-url`,
          },
        });

        createdDoc = await tx.updateBookingDocumentDeliveredMessage(
          createdDoc.id,
          deliveredMsg.id
        );
      }

      await tx.createAuditLog({
        bookingId: booking.id,
        unitId: unit.id,
        actorType: params.actorType,
        actorId: params.actorId ?? null,
        action: 'pdf.generated',
        newState: {
          bookingDocumentId: createdDoc.id,
          docType: createdDoc.docType,
          invoiceNumber: createdDoc.invoiceNumber,
          sizeBytes: createdDoc.sizeBytes,
          sha256: createdDoc.sha256,
          deliveredInChat: params.deliverInChat,
        },
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
        requestId: params.requestId,
      });

      return { savedDoc: createdDoc, chatMessage: deliveredMsg };
    });

    return {
      document: sanitizeBookingDocumentForClient(savedDoc),
      signedUrl: uploaded.signedUrl,
      signedUrlExpiresInSeconds: uploaded.signedUrlExpiresInSeconds,
      chatMessage,
    };
  }
}
