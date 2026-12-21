/* TruStay DET HH 2.0 Content Script
 * Scoped strictly to: https://hh.det.gov.ae/Client/Checkin/AddCheckin*
 *
 * SECURITY & COMPLIANCE GUARANTEE:
 * - Only populates Unit Code, Guest Name, Document Type/Number, Nationality,
 *   DOB, Expiry Date, and Check-in/Check-out Dates when staff clicks Auto-Fill.
 * - NEVER touches OTP, CAPTCHA, or Save/Submit buttons — human review required.
 */

(function initTruStayDetContentScript() {
  const BANNER_ID = 'trustay-det-prefill-banner';

  function normalizeText(value) {
    return String(value || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  function findFieldByHeuristics(selectors, labelKeywords) {
    for (const selector of selectors) {
      const el = document.querySelector(selector);
      if (el && !el.disabled && el.type !== 'hidden') {
        return el;
      }
    }

    const labels = Array.from(document.querySelectorAll('label'));
    for (const label of labels) {
      const text = normalizeText(label.textContent);
      if (!labelKeywords.some((kw) => text.includes(kw))) {
        continue;
      }
      const targetId = label.getAttribute('for');
      if (targetId) {
        const byId = document.getElementById(targetId);
        if (byId && !byId.disabled) return byId;
      }
      const nested = label.querySelector('input, select, textarea');
      if (nested && !nested.disabled) return nested;

      const siblingInput = label.parentElement?.querySelector('input, select, textarea');
      if (siblingInput && !siblingInput.disabled) return siblingInput;
    }

    return null;
  }

  function setInputValue(element, rawValue) {
    if (!element || rawValue === undefined || rawValue === null || rawValue === '') {
      return false;
    }

    const value = String(rawValue);

    if (element.tagName === 'SELECT') {
      const targetNorm = normalizeText(value);
      const options = Array.from(element.options);
      const match =
        options.find((opt) => normalizeText(opt.value) === targetNorm) ||
        options.find((opt) => normalizeText(opt.textContent).includes(targetNorm));
      if (!match) return false;
      element.value = match.value;
    } else {
      const proto = Object.getPrototypeOf(element);
      const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
      if (descriptor && descriptor.set) {
        descriptor.set.call(element, value);
      } else {
        element.value = value;
      }
    }

    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
    element.dispatchEvent(new Event('blur', { bubbles: true }));
    return true;
  }

  function renderStatusBanner(filledFields, skippedFields, reservationCode) {
    let banner = document.getElementById(BANNER_ID);
    if (!banner) {
      banner = document.createElement('div');
      banner.id = BANNER_ID;
      banner.style.cssText = [
        'position:fixed',
        'top:14px',
        'right:14px',
        'z-index:2147483647',
        'max-width:380px',
        'background:#FBF8F3',
        'color:#1F1A14',
        'border:2px solid #B8860B',
        'border-radius:14px',
        'padding:12px 14px',
        'font-family:system-ui,-apple-system,sans-serif',
        'font-size:12px',
        'line-height:1.45',
        'box-shadow:0 12px 32px rgba(31,26,20,0.2)',
      ].join(';');
      document.body.appendChild(banner);
    }

    banner.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <strong style="color:#B8860B;">TruStay DET Pre-Fill (${reservationCode})</strong>
        <button id="${BANNER_ID}-close" style="background:none;border:none;cursor:pointer;font-weight:700;color:#665B4C;">✕</button>
      </div>
      <div><strong>Populated (${filledFields.length}):</strong> ${filledFields.join(', ') || 'None matched on current form'}</div>
      ${
        skippedFields.length > 0
          ? `<div style="margin-top:4px;color:#7A5907;"><strong>Check manually:</strong> ${skippedFields.join(', ')}</div>`
          : ''
      }
      <div style="margin-top:6px;padding:6px 8px;background:#F6ECCE;border-radius:8px;font-weight:600;color:#1F1A14;">
        Review every field, complete any OTP / CAPTCHA, and click Save manually.
      </div>
    `;

    const closeBtn = document.getElementById(`${BANNER_ID}-close`);
    if (closeBtn) {
      closeBtn.addEventListener('click', () => banner.remove());
    }
  }

  function applyDetPrefill(payload) {
    const guest = payload.guest;
    const docTypeLabel =
      guest.documentType === 'emirates_id' ? 'Emirates ID' : 'Passport';

    const fieldSpecs = [
      {
        label: 'Unit Code',
        value: payload.detUnitCode,
        selectors: [
          'input[name*="UnitCode" i]',
          'input[id*="UnitCode" i]',
          'select[name*="Unit" i]',
          'input[name*="Permit" i]',
        ],
        keywords: ['unit code', 'unit number', 'permit', 'property'],
      },
      {
        label: 'Full Name',
        value: guest.fullName,
        selectors: ['input[name*="FullName" i]', 'input[id*="FullName" i]'],
        keywords: ['full name', 'guest name'],
      },
      {
        label: 'First Name',
        value: guest.firstName,
        selectors: ['input[name*="FirstName" i]', 'input[id*="FirstName" i]'],
        keywords: ['first name', 'given name'],
      },
      {
        label: 'Last Name',
        value: guest.lastName,
        selectors: ['input[name*="LastName" i]', 'input[id*="LastName" i]'],
        keywords: ['last name', 'surname', 'family name'],
      },
      {
        label: 'Document Type',
        value: docTypeLabel,
        selectors: [
          'select[name*="DocumentType" i]',
          'select[id*="DocumentType" i]',
          'select[name*="IdType" i]',
        ],
        keywords: ['document type', 'id type', 'identification type'],
      },
      {
        label: 'Document Number',
        value: guest.documentNumber,
        selectors: [
          'input[name*="DocumentNo" i]',
          'input[name*="DocumentNumber" i]',
          'input[id*="Passport" i]',
          'input[name*="IdNumber" i]',
        ],
        keywords: ['document number', 'passport number', 'emirates id', 'id number'],
      },
      {
        label: 'Nationality',
        value: guest.nationality,
        selectors: [
          'select[name*="Nationality" i]',
          'input[name*="Nationality" i]',
          'select[id*="Nationality" i]',
        ],
        keywords: ['nationality', 'country'],
      },
      {
        label: 'Date of Birth',
        value: guest.dateOfBirth,
        selectors: [
          'input[name*="DateOfBirth" i]',
          'input[name*="DOB" i]',
          'input[id*="BirthDate" i]',
        ],
        keywords: ['date of birth', 'birth date', 'dob'],
      },
      {
        label: 'Expiry Date',
        value: guest.expiryDate,
        selectors: [
          'input[name*="Expiry" i]',
          'input[id*="Expiry" i]',
          'input[name*="Expiration" i]',
        ],
        keywords: ['expiry date', 'expiration date', 'valid until'],
      },
      {
        label: 'Check-in Date',
        value: payload.checkInDate,
        selectors: [
          'input[name*="CheckIn" i]',
          'input[id*="CheckIn" i]',
          'input[name*="ArrivalDate" i]',
        ],
        keywords: ['check in', 'checkin date', 'arrival date'],
      },
      {
        label: 'Check-out Date',
        value: payload.checkOutDate,
        selectors: [
          'input[name*="CheckOut" i]',
          'input[id*="CheckOut" i]',
          'input[name*="DepartureDate" i]',
        ],
        keywords: ['check out', 'checkout date', 'departure date'],
      },
    ];

    const filledFields = [];
    const skippedFields = [];

    for (const spec of fieldSpecs) {
      const element = findFieldByHeuristics(spec.selectors, spec.keywords);
      if (element && setInputValue(element, spec.value)) {
        filledFields.push(spec.label);
      } else {
        skippedFields.push(spec.label);
      }
    }

    renderStatusBanner(filledFields, skippedFields, payload.reservationCode);
    return { filledFields, skippedFields };
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === 'TRUSTAY_DET_PREFILL' && message.payload) {
      const result = applyDetPrefill(message.payload);
      sendResponse({ ok: true, ...result });
      return true;
    }
    return false;
  });
})();
