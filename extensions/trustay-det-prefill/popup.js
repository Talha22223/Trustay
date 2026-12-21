/* TruStay DET HH 2.0 Popup Controller */

let loadedBookings = [];

const apiBaseUrlInput = document.getElementById('apiBaseUrl');
const staffTokenInput = document.getElementById('staffToken');
const connectBtn = document.getElementById('connectBtn');
const statusBox = document.getElementById('statusBox');
const bookingsSection = document.getElementById('bookingsSection');
const bookingSelect = document.getElementById('bookingSelect');
const guestSelect = document.getElementById('guestSelect');
const previewBox = document.getElementById('previewBox');
const prefillBtn = document.getElementById('prefillBtn');
const markRegisteredBtn = document.getElementById('markRegisteredBtn');

function setStatus(message, isError = false) {
  statusBox.textContent = message;
  statusBox.className = `status ${isError ? 'err' : 'ok'}`;
}

function sendBgMessage(message) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(message, (response) => {
      if (chrome.runtime.lastError) {
        resolve({ ok: false, error: chrome.runtime.lastError.message });
      } else {
        resolve(response || { ok: false, error: 'No response from service worker.' });
      }
    });
  });
}

function renderGuestSelect() {
  const booking = loadedBookings.find((b) => b.bookingId === bookingSelect.value);
  guestSelect.innerHTML = '';
  if (!booking) {
    previewBox.textContent = '';
    return;
  }

  for (const guest of booking.guests) {
    const opt = document.createElement('option');
    opt.value = guest.id;
    opt.textContent = `${guest.fullName} (${guest.documentType})`;
    guestSelect.appendChild(opt);
  }
  renderPreview();
}

function renderPreview() {
  const booking = loadedBookings.find((b) => b.bookingId === bookingSelect.value);
  const guest = booking?.guests.find((g) => g.id === guestSelect.value);
  if (!booking || !guest) {
    previewBox.textContent = 'No verified guests found on this booking.';
    return;
  }

  previewBox.textContent = [
    `Unit Code: ${booking.detUnitCode || 'N/A'}`,
    `Unit: ${booking.unitName}`,
    `Dates: ${booking.checkInDate} → ${booking.checkOutDate}`,
    `Guest: ${guest.fullName}`,
    `Document: ${guest.documentType.toUpperCase()} · ${guest.documentNumber}`,
    `Nationality: ${guest.nationality} · DOB: ${guest.dateOfBirth}`,
    `Expiry: ${guest.expiryDate}`,
  ].join('\n');
}

async function init() {
  const local = await chrome.storage.local.get(['apiBaseUrl']);
  const session = await chrome.storage.session.get(['staffToken']);
  apiBaseUrlInput.value = local.apiBaseUrl || 'http://localhost:3000';
  if (session.staffToken) {
    staffTokenInput.value = session.staffToken;
  }
}

connectBtn.addEventListener('click', async () => {
  const apiBaseUrl = apiBaseUrlInput.value.trim() || 'http://localhost:3000';
  const staffToken = staffTokenInput.value.trim();

  if (!staffToken) {
    setStatus('Please paste your short-lived Staff Session Token.', true);
    return;
  }

  const saved = await sendBgMessage({
    type: 'TRUSTAY_SAVE_SESSION',
    apiBaseUrl,
    staffToken,
  });
  if (!saved.ok) {
    setStatus(saved.error || 'Failed to save session.', true);
    return;
  }

  setStatus('Fetching verified DET bookings from TruStay...');
  const res = await sendBgMessage({ type: 'TRUSTAY_FETCH_DET_BOOKINGS' });
  if (!res.ok) {
    setStatus(res.error || 'Authentication failed.', true);
    return;
  }

  loadedBookings = res.data.bookings || [];
  bookingSelect.innerHTML = '';

  if (loadedBookings.length === 0) {
    bookingsSection.classList.add('hidden');
    setStatus(`Authenticated as ${res.data.staffEmail}. No bookings awaiting DET registration.`);
    return;
  }

  for (const b of loadedBookings) {
    const opt = document.createElement('option');
    opt.value = b.bookingId;
    opt.textContent = `${b.reservationCode} · ${b.detUnitCode} (${b.guests.length} guest${
      b.guests.length === 1 ? '' : 's'
    })`;
    bookingSelect.appendChild(opt);
  }

  bookingsSection.classList.remove('hidden');
  renderGuestSelect();
  setStatus(
    `Authenticated as ${res.data.staffEmail}. Loaded ${loadedBookings.length} booking(s).`
  );
});

bookingSelect.addEventListener('change', renderGuestSelect);
guestSelect.addEventListener('change', renderPreview);

prefillBtn.addEventListener('click', async () => {
  const booking = loadedBookings.find((b) => b.bookingId === bookingSelect.value);
  const guest = booking?.guests.find((g) => g.id === guestSelect.value);
  if (!booking || !guest) {
    setStatus('Select a booking and verified guest first.', true);
    return;
  }

  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (
    !activeTab?.id ||
    !activeTab.url ||
    !activeTab.url.startsWith('https://hh.det.gov.ae/Client/Checkin/AddCheckin')
  ) {
    setStatus(
      'Open https://hh.det.gov.ae/Client/Checkin/AddCheckin in the active tab before clicking Auto-Fill.',
      true
    );
    return;
  }

  chrome.tabs.sendMessage(
    activeTab.id,
    {
      type: 'TRUSTAY_DET_PREFILL',
      payload: {
        reservationCode: booking.reservationCode,
        detUnitCode: booking.detUnitCode,
        checkInDate: booking.checkInDate,
        checkOutDate: booking.checkOutDate,
        guest,
      },
    },
    (response) => {
      if (chrome.runtime.lastError || !response?.ok) {
        setStatus(
          chrome.runtime.lastError?.message ||
            'Could not reach DET content script. Reload the DET page and retry.',
          true
        );
        return;
      }
      setStatus(
        `Populated ${response.filledFields.length} field(s). Complete OTP/CAPTCHA and click Save manually.`
      );
    }
  );
});

markRegisteredBtn.addEventListener('click', async () => {
  const bookingId = bookingSelect.value;
  if (!bookingId) return;

  const res = await sendBgMessage({
    type: 'TRUSTAY_MARK_DET_REGISTERED',
    bookingId,
  });
  if (!res.ok) {
    setStatus(res.error || 'Failed to mark DET registered.', true);
    return;
  }
  setStatus('Marked DET Registered in TruStay! Refreshing queue...');
  connectBtn.click();
});

void init();
