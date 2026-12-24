import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { chromium, type Browser } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { verifyTruStayWebhookSignature } from '@/server/security/csrf-webhook';
import { resolveChromiumExecutablePath } from '@/server/services/pdf-service';

const E2E_PORT = 3109;
const E2E_BASE_URL = `http://127.0.0.1:${E2E_PORT}`;
const E2E_ADMIN_KEY = 'trustay-e2e-qa-admin-key-2026-secure';
const E2E_MAGIC_SECRET = 'trustay-e2e-qa-magic-hmac-secret-at-least-32-chars';
const E2E_WEBHOOK_SECRET = 'trustay-e2e-qa-webhook-hmac-secret-2026';

// Genuine minimal 1x1 valid JPEG binary
const VALID_JPEG_BUFFER = Buffer.from(
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==',
  'base64'
);

interface CapturedWebhook {
  path: string;
  headers: http.IncomingHttpHeaders;
  rawBody: string;
}

function findPostgresBinDir(): string | null {
  const candidates = [
    'C:\\Program Files\\PostgreSQL\\18\\bin',
    'C:\\Program Files\\PostgreSQL\\17\\bin',
    'C:\\Program Files\\PostgreSQL\\16\\bin',
    '/usr/lib/postgresql/16/bin',
    '/usr/bin',
  ];
  for (const dir of candidates) {
    const exe = process.platform === 'win32' ? 'pg_ctl.exe' : 'pg_ctl';
    if (fs.existsSync(path.join(dir, exe))) {
      return dir;
    }
  }
  return null;
}

async function allocateFreePort(): Promise<number> {
  const srv = net.createServer();
  await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', () => resolve()));
  const addr = srv.address();
  const port = typeof addr === 'object' && addr ? addr.port : 5441;
  await new Promise<void>((resolve) => srv.close(() => resolve()));
  return port;
}

async function listenHttp(
  server: http.Server
): Promise<{ port: number; close: () => Promise<void> }> {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  return {
    port,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

async function startLoopbackS3Server() {
  const objects = new Map<string, { contentType: string; body: Buffer }>();
  const server = http.createServer((req, res) => {
    const urlObj = new URL(req.url ?? '/', 'http://127.0.0.1');
    const key = decodeURIComponent(urlObj.pathname.replace(/^\/+/, ''));
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      const body = Buffer.concat(chunks);
      if (req.method === 'PUT') {
        objects.set(key, {
          contentType: req.headers['content-type'] ?? 'application/octet-stream',
          body,
        });
        res.writeHead(200, { ETag: '"e2e-etag"' });
        res.end();
        return;
      }
      if (req.method === 'GET') {
        const stored = objects.get(key);
        if (!stored) {
          res.writeHead(404);
          res.end();
          return;
        }
        res.writeHead(200, {
          'Content-Type': stored.contentType,
          'Content-Length': String(stored.body.length),
        });
        res.end(stored.body);
        return;
      }
      if (req.method === 'DELETE') {
        objects.delete(key);
        res.writeHead(204);
        res.end();
        return;
      }
      res.writeHead(200);
      res.end();
    });
  });

  const info = await listenHttp(server);
  return { ...info, objects };
}

async function startLoopbackSmtpServer() {
  const capturedEmails: string[] = [];
  const server = net.createServer((socket) => {
    let inData = false;
    let currentData = '';
    socket.write('220 trustay-e2e.local ESMTP Ready\r\n');

    socket.on('data', (chunk) => {
      const text = chunk.toString('utf8');
      if (inData) {
        currentData += text;
        if (currentData.includes('\r\n.\r\n')) {
          inData = false;
          capturedEmails.push(currentData);
          currentData = '';
          socket.write('250 2.0.0 Ok: queued\r\n');
        }
        return;
      }

      const lines = text.split('\r\n').filter(Boolean);
      for (const line of lines) {
        const upper = line.toUpperCase();
        if (upper.startsWith('EHLO') || upper.startsWith('HELO')) {
          socket.write('250-trustay-e2e.local\r\n250 OK\r\n');
        } else if (upper.startsWith('MAIL FROM') || upper.startsWith('RCPT TO')) {
          socket.write('250 2.1.0 Ok\r\n');
        } else if (upper.startsWith('DATA')) {
          inData = true;
          currentData = '';
          socket.write('354 End data with <CR><LF>.<CR><LF>\r\n');
        } else if (upper.startsWith('QUIT')) {
          socket.write('221 2.0.0 Bye\r\n');
          socket.end();
        } else {
          socket.write('250 Ok\r\n');
        }
      }
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  return {
    port,
    capturedEmails,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

async function startLoopbackWebhookAndOcrServer() {
  const webhooks: CapturedWebhook[] = [];
  const state = {
    ocrMode: 'blurry_expired' as 'blurry_expired' | 'valid_passport',
  };

  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      const rawBody = Buffer.concat(chunks).toString('utf8');
      const reqPath = req.url ?? '/';

      if (reqPath.startsWith('/v1/chat/completions')) {
        const ocrJson =
          state.ocrMode === 'blurry_expired'
            ? {
                full_name: 'Ahmed Zaki Alawi',
                first_name: 'Ahmed',
                last_name: 'Zaki Alawi',
                document_type: 'passport',
                document_number: 'A12345678',
                nationality: 'UAE',
                date_of_birth: '1990-05-14',
                expiry_date: '2025-01-10',
                confidence_score: 0.68,
                quality_flags: ['glare', 'blur'],
                detected_document_count: 1,
              }
            : {
                full_name: 'Ahmed Zaki Alawi',
                first_name: 'Ahmed',
                last_name: 'Zaki Alawi',
                document_type: 'passport',
                document_number: 'A12345678',
                nationality: 'UAE',
                date_of_birth: '1990-05-14',
                expiry_date: '2030-05-14',
                confidence_score: 0.98,
                quality_flags: [],
                detected_document_count: 1,
              };

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify(ocrJson) } }],
          })
        );
        return;
      }

      webhooks.push({ path: reqPath, headers: req.headers, rawBody });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    });
  });

  const info = await listenHttp(server);
  return { ...info, webhooks, state };
}

async function waitForHealth(url: string, timeoutMs = 45_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Server still booting
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Timed out waiting for Next.js server health at ${url}`);
}

describe('Real-World Full-Stack Playwright + PostgreSQL 18 QA Acceptance Harness', () => {
  let pgBinDir: string | null = null;
  let pgDataDir: string | null = null;
  let pgPort = 5439;
  let databaseUrl = '';

  let s3Server: Awaited<ReturnType<typeof startLoopbackS3Server>>;
  let smtpServer: Awaited<ReturnType<typeof startLoopbackSmtpServer>>;
  let hookOcrServer: Awaited<ReturnType<typeof startLoopbackWebhookAndOcrServer>>;
  let nextProc: ChildProcess | null = null;
  let nextLogs = '';
  let browser: Browser | null = null;

  beforeAll(async () => {
    const chromePath = resolveChromiumExecutablePath();
    if (!chromePath) {
      throw new Error('Chrome/Chromium binary required for Playwright E2E QA.');
    }

    // 1. Start ephemeral real PostgreSQL 18 cluster unless E2E_DATABASE_URL is supplied
    if (process.env.E2E_DATABASE_URL) {
      databaseUrl = process.env.E2E_DATABASE_URL;
    } else {
      pgBinDir = findPostgresBinDir();
      if (!pgBinDir) {
        throw new Error(
          'PostgreSQL CLI binaries (initdb/pg_ctl) not found and E2E_DATABASE_URL not set.'
        );
      }
      pgPort = await allocateFreePort();
      pgDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'trustay-e2e-pg-'));
      const ext = process.platform === 'win32' ? '.exe' : '';

      const initRes = spawnSync(
        path.join(pgBinDir, `initdb${ext}`),
        ['-D', pgDataDir, '-U', 'postgres', '-A', 'trust', '--encoding=UTF8', '--no-locale'],
        { encoding: 'utf8' }
      );
      if (initRes.status !== 0) {
        throw new Error(`initdb failed: ${initRes.stderr || initRes.stdout}`);
      }

      const startRes = spawnSync(
        path.join(pgBinDir, `pg_ctl${ext}`),
        [
          '-D',
          pgDataDir,
          '-l',
          path.join(pgDataDir, 'pg.log'),
          '-w',
          '-o',
          `-p ${pgPort}`,
          'start',
        ],
        { stdio: 'ignore' }
      );
      if (startRes.status !== 0) {
        const pgLog = fs.existsSync(path.join(pgDataDir, 'pg.log'))
          ? fs.readFileSync(path.join(pgDataDir, 'pg.log'), 'utf8')
          : '';
        throw new Error(`pg_ctl start failed (exit ${startRes.status}): ${pgLog}`);
      }

      databaseUrl = `postgresql://postgres@127.0.0.1:${pgPort}/postgres`;
    }

    // 2. Start loopback S3, SMTP, Webhook, and Vision OCR protocol servers
    s3Server = await startLoopbackS3Server();
    smtpServer = await startLoopbackSmtpServer();
    hookOcrServer = await startLoopbackWebhookAndOcrServer();

    const sharedEnv: NodeJS.ProcessEnv = {
      ...process.env,
      NODE_ENV: 'production',
      NEXT_PUBLIC_APP_URL: E2E_BASE_URL,
      ALLOWED_ORIGINS: E2E_BASE_URL,
      DATABASE_URL: databaseUrl,
      DATABASE_SSL: 'false',
      STORAGE_PROVIDER: 's3',
      S3_BUCKET: 'trustay-e2e-private',
      S3_REGION: 'me-central-1',
      S3_ENDPOINT: `http://127.0.0.1:${s3Server.port}`,
      S3_ACCESS_KEY_ID: 'e2e-access',
      S3_SECRET_ACCESS_KEY: 'e2e-secret',
      S3_FORCE_PATH_STYLE: 'true',
      SIGNED_URL_TTL_SECONDS: '900',
      MAGIC_LINK_SECRET: E2E_MAGIC_SECRET,
      ADMIN_API_KEY: E2E_ADMIN_KEY,
      WEBHOOK_SIGNING_SECRET: E2E_WEBHOOK_SECRET,
      SLACK_OPS_WEBHOOK_URL: `http://127.0.0.1:${hookOcrServer.port}/slack`,
      OPS_WHATSAPP_WEBHOOK_URL: `http://127.0.0.1:${hookOcrServer.port}/whatsapp`,
      SMTP_HOST: '127.0.0.1',
      SMTP_PORT: String(smtpServer.port),
      SMTP_SECURE: 'false',
      OCR_PROVIDER: 'openai',
      OPENAI_API_KEY: 'e2e-vision-key',
      OPENAI_BASE_URL: `http://127.0.0.1:${hookOcrServer.port}/v1`,
      GEMINI_API_KEY: '',
    };

    // 3. Apply ALL real SQL migrations (0001..0004) and seed Unit 2215 Damac Maison Prive B
    const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const migrateRes = spawnSync(npmCmd, ['run', 'db:migrate'], {
      cwd: process.cwd(),
      env: sharedEnv,
      encoding: 'utf8',
      shell: true,
    });
    if (migrateRes.status !== 0) {
      throw new Error(`db:migrate failed: ${migrateRes.stderr || migrateRes.stdout}`);
    }

    const seedRes = spawnSync(npmCmd, ['run', 'db:seed'], {
      cwd: process.cwd(),
      env: sharedEnv,
      encoding: 'utf8',
      shell: true,
    });
    if (seedRes.status !== 0) {
      throw new Error(`db:seed failed: ${seedRes.stderr || seedRes.stdout}`);
    }

    // 4. Boot real compiled Next.js production server
    const nextCli = path.resolve(
      process.cwd(),
      'node_modules',
      'next',
      'dist',
      'bin',
      'next'
    );
    nextProc = spawn(
      process.execPath,
      [nextCli, 'start', '-p', String(E2E_PORT), '-H', '127.0.0.1'],
      {
        cwd: process.cwd(),
        env: sharedEnv,
        stdio: ['ignore', 'pipe', 'pipe'],
      }
    );
    nextProc.stdout?.on('data', (chunk: Buffer) => {
      nextLogs = (nextLogs + chunk.toString('utf8')).slice(-4000);
    });
    nextProc.stderr?.on('data', (chunk: Buffer) => {
      nextLogs = (nextLogs + chunk.toString('utf8')).slice(-4000);
    });

    await waitForHealth(`${E2E_BASE_URL}/api/health`);

    // 5. Launch real headless Chrome via Playwright
    browser = await chromium.launch({
      executablePath: chromePath,
      headless: true,
    });
  });

  afterAll(async () => {
    if (browser) await browser.close().catch(() => undefined);
    if (nextProc && !nextProc.killed) {
      nextProc.kill('SIGTERM');
    }
    if (s3Server) await s3Server.close().catch(() => undefined);
    if (smtpServer) await smtpServer.close().catch(() => undefined);
    if (hookOcrServer) await hookOcrServer.close().catch(() => undefined);

    if (pgBinDir && pgDataDir) {
      const ext = process.platform === 'win32' ? '.exe' : '';
      spawnSync(
        path.join(pgBinDir, `pg_ctl${ext}`),
        ['-D', pgDataDir, '-m', 'immediate', 'stop'],
        { stdio: 'ignore' }
      );
      fs.rmSync(pgDataDir, { recursive: true, force: true });
    }
  });

  it('executes full client acceptance journey: QR -> AR RTL -> 3x3 Grid -> Blurry/Expired OCR Reject -> Valid OCR -> Reception Email -> Puppeteer PDF -> Keyless Mark-Done -> Emergency Escalation', async () => {
    const adminHeaders = {
      'Content-Type': 'application/json',
      'X-Admin-Api-Key': E2E_ADMIN_KEY,
    };

    // Step 1: Create real booking in PostgreSQL 18 on seeded Unit 2215 Damac Maison Prive B
    const createRes = await fetch(`${E2E_BASE_URL}/api/bookings`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        detUnitCode: 'BUS-PRI-4XHKY',
        reservationCode: 'TS-QA-2215',
        source: 'airbnb',
        checkInDate: '2026-12-22',
        checkOutDate: '2026-12-26',
        numGuests: 1,
        guestPhone: '+971501234567',
        preferredLang: 'en',
        totalAmountAed: 3566,
      }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      booking: { id: string; reservationCode: string };
      magicToken: string;
      stayUrl: string;
    };
    const stayAuth = { 'X-Stay-Token': created.magicToken };

    // Step 2: QR Magic-Link Entry in real Chrome
    const page = await browser!.newPage({ viewport: { width: 412, height: 915 } });
    try {
      await page.goto(created.stayUrl, { waitUntil: 'domcontentloaded' });
    } catch (err) {
      throw new Error(
        `Failed navigating to ${created.stayUrl}: ${
          err instanceof Error ? err.message : String(err)
        }\nNext.js logs:\n${nextLogs}`
      );
    }

    await page.getByText('Hello and welcome to TruStay!').waitFor({ state: 'visible' });
    await page.getByText('Powered by AL Bayan AI').waitFor({ state: 'visible' });
    expect(await page.evaluate(() => document.documentElement.dir)).toBe('ltr');

    // Wait briefly for silent QR token -> HttpOnly cookie exchange
    await page.waitForFunction(() => !window.location.search.includes('token='));

    // Step 3: AR RTL Toggle + Persistence across full reload
    await page.getByRole('button', { name: 'Select language' }).click();
    await page.getByRole('option', { name: /Arabic/i }).click();

    await page.waitForFunction(() => document.documentElement.dir === 'rtl');
    expect(await page.evaluate(() => document.documentElement.lang)).toBe('ar');
    await page.getByText('مرحباً بك في TruStay!').waitFor({ state: 'visible' });

    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.documentElement.dir === 'rtl');
    expect(await page.evaluate(() => document.documentElement.lang)).toBe('ar');

    // Step 4: Quick Actions Grid — ID Registration is Step 1 (#1 card), 9 square cards + Maintenance Request = 10 buttons, and Wi-Fi / apartment details are LOCKED before ID is received
    const gridButtons = page.locator('section[aria-label="Quick Actions"] button');
    expect(await gridButtons.count()).toBe(10);
    expect(await gridButtons.first().textContent()).toContain('تسجيل الهوية');

    await page.getByRole('button', { name: 'الواي فاي والاتصال' }).click();
    await page
      .getByText('تفاصيل الشقة مقفلة حتى استلام الهوية')
      .waitFor({ state: 'visible' });
    expect(await page.getByText('TruStay-PriveB-2215').count()).toBe(0);
    expect(await page.getByText('PriveBay2215!Stay').count()).toBe(0);
    await page.getByRole('button', { name: 'إغلاق' }).click();

    // Step 5: Blurry & Expired ID OCR Rejection (returns 422 + Arabic re-upload guidance)
    hookOcrServer.state.ocrMode = 'blurry_expired';
    const badForm = new FormData();
    badForm.append(
      'file',
      new File([VALID_JPEG_BUFFER], 'blurry-expired.jpg', { type: 'image/jpeg' })
    );
    const badOcrRes = await fetch(
      `${E2E_BASE_URL}/api/bookings/${created.booking.id}/documents/ocr`,
      {
        method: 'POST',
        headers: stayAuth,
        body: badForm,
      }
    );
    expect(badOcrRes.status).toBe(422);
    const badOcrJson = (await badOcrRes.json()) as {
      flags: string[];
      reuploadGuidance: string;
    };
    expect(badOcrJson.flags).toEqual(
      expect.arrayContaining(['low_confidence', 'glare', 'blur', 'document_expired'])
    );
    expect(badOcrJson.reuploadGuidance).toContain('85٪');

    // Step 6: Complete Intake + Valid Passport OCR -> ready_for_reception + pending reception draft
    const intakeRes = await fetch(
      `${E2E_BASE_URL}/api/bookings/${created.booking.id}/intake`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...stayAuth },
        body: JSON.stringify({
          estimatedArrivalTime: '16:00',
          parkingRequired: true,
          parkingNotes: 'Podium Level P3, Bay B-215',
          guestEmail: 'ahmed.qa@example.com',
        }),
      }
    );
    expect(intakeRes.status).toBe(200);

    hookOcrServer.state.ocrMode = 'valid_passport';
    const goodForm = new FormData();
    goodForm.append(
      'file',
      new File([VALID_JPEG_BUFFER], 'valid-passport.jpg', { type: 'image/jpeg' })
    );
    const goodOcrRes = await fetch(
      `${E2E_BASE_URL}/api/bookings/${created.booking.id}/documents/ocr`,
      {
        method: 'POST',
        headers: stayAuth,
        body: goodForm,
      }
    );
    expect(goodOcrRes.status).toBe(200);
    const goodOcrJson = (await goodOcrRes.json()) as {
      accepted: boolean;
      booking: { status: string };
      receptionDispatch: { action: string };
    };
    expect(goodOcrJson.accepted).toBe(true);
    expect(goodOcrJson.booking.status).toBe('ready_for_reception');
    expect(goodOcrJson.receptionDispatch.action).toBe('draft_created');

    // Step 6b: Immediately after ID is received, reload guest portal and verify apartment details, Wi-Fi, and Maintenance Request unlock!
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'الواي فاي والاتصال' }).click();
    await page.getByText('TruStay-PriveB-2215').waitFor({ state: 'visible' });
    await page.getByText('PriveBay2215!Stay').waitFor({ state: 'visible' });
    await page.getByRole('button', { name: 'إغلاق' }).click();

    // Submit a Maintenance Request in Arabic UI -> routed directly to Maintenance Dept (email + Admin Portal)
    await page.getByRole('button', { name: /طلب صيانة/ }).click();
    await page
      .locator('textarea')
      .fill('مكيف غرفة المعيشة يحتاج إلى صيانة عاجلة');
    await page.getByRole('button', { name: 'إرسال إلى قسم الصيانة' }).click();
    await page.getByText(/MT-/).first().waitFor({ state: 'visible', timeout: 15_000 });
    await page.getByRole('button', { name: 'إغلاق' }).click();

    // Step 7: Admin Portal in Real Chrome -> Filter ready_for_reception -> Side-by-Side Verify & Approve Reception Email -> Generate Puppeteer PDF -> Mark Keyless Added
    const adminPage = await browser!.newPage({ viewport: { width: 1280, height: 900 } });
    await adminPage.goto(`${E2E_BASE_URL}/admin`, { waitUntil: 'domcontentloaded' });
    await adminPage.getByPlaceholder('Enter ADMIN_API_KEY').fill(E2E_ADMIN_KEY);
    await adminPage.getByRole('button', { name: 'Open Operations Dashboard' }).click();

    await adminPage.getByRole('button', { name: 'ready_for_reception' }).click();
    await adminPage
      .getByText('TS-QA-2215', { exact: true })
      .waitFor({ state: 'visible' });

    // Side-by-side ID verification & 1-click Approve & Send Reception Email -> real SMTP delivery!
    await adminPage.getByRole('button', { name: /Verify IDs/i }).click();
    await adminPage
      .getByText('Side-by-Side ID Verification · TS-QA-2215')
      .waitFor({ state: 'visible' });
    await adminPage
      .getByRole('button', { name: 'Approve & Send Reception Email' })
      .click();
    await adminPage
      .getByText(/dispatched reception email/i)
      .waitFor({ state: 'visible', timeout: 15_000 });

    expect(smtpServer.capturedEmails.length).toBeGreaterThanOrEqual(2);
    const rawSmtpEmail = smtpServer.capturedEmails.find((e) =>
      e.includes('Ahmed_Zaki_Alawi_passport.jpg')
    );
    expect(rawSmtpEmail).toBeDefined();
    expect(rawSmtpEmail!).toContain('Ahmed Zaki Alawi');
    expect(rawSmtpEmail!).toContain('2215 Damac Maison Prive B');
    expect(rawSmtpEmail!).toContain('N. of nights: 4');
    expect(rawSmtpEmail!).toContain('Ahmed_Zaki_Alawi_passport.jpg');

    // Verify Maintenance Request arrived in Maintenance Dept tab and mark Resolved
    await adminPage.getByRole('button', { name: /Maintenance Dept/i }).click();
    await adminPage.getByText(/MT-/).first().waitFor({ state: 'visible' });
    await adminPage.getByRole('button', { name: 'Mark Resolved' }).click();
    await adminPage
      .getByText(/Updated MT-.*to "resolved"/i)
      .waitFor({ state: 'visible' });
    await adminPage.getByRole('button', { name: /Bookings Pipeline/i }).click();

    // Generate real Puppeteer Booking Agreement & Tax Invoice PDF
    await adminPage.getByRole('button', { name: 'Generate PDF' }).click();
    await adminPage
      .getByText(/Generated TS-INV-.*\.pdf/i)
      .waitFor({ state: 'visible', timeout: 25_000 });

    // Mark Added to Keyless -> guest notification persisted!
    await adminPage.getByRole('button', { name: 'Mark Added to Keyless' }).click();
    await adminPage.getByText('Added to Keyless').waitFor({ state: 'visible' });
    await adminPage.close();

    // Step 8: Emergency Escalation in Real Guest Chrome Session + HMAC-Signed Webhook Audit
    await page.reload({ waitUntil: 'domcontentloaded' });
    // Verify PDF download button & Keyless activation message delivered into live guest chat
    await page.getByText(/1639087100|Keyless/).first().waitFor({ state: 'visible' });

    const composerInput = page.locator('form input[type="text"]');
    await composerInput.fill("Help! I'm locked out in the hallway and the door won't open!");
    await page.locator('form button[type="submit"]').click();

    // Staff takeover banner appears live after SSE handoff event
    await page
      .getByText(/تم إشعار فريق عمليات TruStay|TruStay Operations has been alerted/)
      .first()
      .waitFor({ state: 'visible', timeout: 15_000 });

    // Verify real HMAC-SHA256 signature on captured Slack emergency webhook
    const slackEmergency = hookOcrServer.webhooks.find(
      (w) => w.path === '/slack' && w.rawBody.includes('EMERGENCY HANDOFF')
    );
    expect(slackEmergency).toBeDefined();
    expect(() =>
      verifyTruStayWebhookSignature({
        rawBody: slackEmergency!.rawBody,
        signatureHeader: String(slackEmergency!.headers['x-trustay-signature'] ?? ''),
        timestampHeader: String(slackEmergency!.headers['x-trustay-timestamp'] ?? ''),
        secret: E2E_WEBHOOK_SECRET,
      })
    ).not.toThrow();

    await page.close();
  });
});
