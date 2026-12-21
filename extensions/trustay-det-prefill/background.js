/* TruStay DET HH 2.0 Assisted Pre-Fill — Manifest V3 Service Worker */

async function getStoredConfig() {
  const local = await chrome.storage.local.get(['apiBaseUrl']);
  const session = await chrome.storage.session.get(['staffToken']);
  return {
    apiBaseUrl: (local.apiBaseUrl || 'http://localhost:3000').replace(/\/$/, ''),
    staffToken: session.staffToken || '',
  };
}

async function fetchTruStayJson(path, options = {}) {
  const { apiBaseUrl, staffToken } = await getStoredConfig();
  if (!staffToken) {
    throw new Error('Enter a valid short-lived Staff Session Token first.');
  }

  const response = await fetch(`${apiBaseUrl}${path}`, {
    method: options.method || 'GET',
    headers: {
      Authorization: `Bearer ${staffToken}`,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });

  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      json?.error?.message || `TruStay API responded with HTTP ${response.status}`
    );
  }
  return json;
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message.type !== 'string') {
    return false;
  }

  if (message.type === 'TRUSTAY_SAVE_SESSION') {
    (async () => {
      await chrome.storage.local.set({ apiBaseUrl: message.apiBaseUrl });
      await chrome.storage.session.set({ staffToken: message.staffToken });
      sendResponse({ ok: true });
    })().catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (message.type === 'TRUSTAY_FETCH_DET_BOOKINGS') {
    fetchTruStayJson('/api/det/bookings')
      .then((data) => sendResponse({ ok: true, data }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (message.type === 'TRUSTAY_FETCH_DET_BOOKING_DETAIL') {
    const id = encodeURIComponent(message.bookingId);
    fetchTruStayJson(`/api/det/bookings/${id}`)
      .then((data) => sendResponse({ ok: true, data }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (message.type === 'TRUSTAY_MARK_DET_REGISTERED') {
    const id = encodeURIComponent(message.bookingId);
    fetchTruStayJson(`/api/bookings/${id}/det-registered`, {
      method: 'POST',
      body: {},
    })
      .then((data) => sendResponse({ ok: true, data }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  return false;
});
