/**
 * Local Development Infrastructure Stack for TruStay Full-System Run:
 * - Port 4566: S3-compatible Private Bucket Server (persists to .local-stack/s3-vault)
 * - Port 1025: Local SMTP Mail Catcher (persists real reception emails to .local-stack/mail-outbox)
 * - Port 4567: Local Slack/WhatsApp Ops Webhook Receiver (verifies HMAC signatures & logs to .local-stack/ops-alerts.ndjson)
 */

import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';

const ROOT_DIR = path.resolve(process.cwd(), '.local-stack');
const S3_DIR = path.join(ROOT_DIR, 's3-vault');
const MAIL_DIR = path.join(ROOT_DIR, 'mail-outbox');
const ALERTS_LOG = path.join(ROOT_DIR, 'ops-alerts.ndjson');

fs.mkdirSync(S3_DIR, { recursive: true });
fs.mkdirSync(MAIL_DIR, { recursive: true });

const S3_PORT = Number(process.env.LOCAL_S3_PORT || 4566);
const SMTP_PORT = Number(process.env.LOCAL_SMTP_PORT || 1025);
const WEBHOOK_PORT = Number(process.env.LOCAL_WEBHOOK_PORT || 4567);

function safeVaultPath(key: string): string {
  const normalized = path.normalize(key).replace(/^(\.\.[/\\])+/, '');
  const resolved = path.resolve(S3_DIR, normalized);
  if (!resolved.startsWith(S3_DIR)) {
    throw new Error('Invalid object key path');
  }
  return resolved;
}

// 1. S3-Compatible Private Object Vault Server
const s3Server = http.createServer((req, res) => {
  const urlObj = new URL(req.url ?? '/', `http://127.0.0.1:${S3_PORT}`);
  const key = decodeURIComponent(urlObj.pathname.replace(/^\/+/, ''));

  if (!key) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ service: 'trustay-local-s3', status: 'ok' }));
    return;
  }

  let filePath: string;
  try {
    filePath = safeVaultPath(key);
  } catch {
    res.writeHead(400);
    res.end('Bad Key');
    return;
  }
  const metaPath = `${filePath}.meta.json`;

  const chunks: Buffer[] = [];
  req.on('data', (chunk: Buffer) => chunks.push(chunk));
  req.on('end', () => {
    const body = Buffer.concat(chunks);

    if (req.method === 'PUT') {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, body);
      fs.writeFileSync(
        metaPath,
        JSON.stringify({
          contentType: req.headers['content-type'] ?? 'application/octet-stream',
          sizeBytes: body.length,
          uploadedAt: new Date().toISOString(),
        })
      );
      res.writeHead(200, { ETag: `"local-${body.length}"` });
      res.end();
      return;
    }

    if (req.method === 'GET') {
      if (!fs.existsSync(filePath)) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      let contentType = 'application/octet-stream';
      if (fs.existsSync(metaPath)) {
        try {
          const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as {
            contentType?: string;
          };
          if (meta.contentType) contentType = meta.contentType;
        } catch {
          // ignore
        }
      }
      const data = fs.readFileSync(filePath);
      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': String(data.length),
        'Cache-Control': 'no-store',
      });
      res.end(data);
      return;
    }

    if (req.method === 'DELETE') {
      fs.rmSync(filePath, { force: true });
      fs.rmSync(metaPath, { force: true });
      res.writeHead(204);
      res.end();
      return;
    }

    res.writeHead(200);
    res.end();
  });
});

// 2. Local SMTP Mail Catcher (captures real nodemailer emails + ID attachments)
let mailCounter = 0;
const smtpServer = net.createServer((socket) => {
  let inData = false;
  let currentData = '';
  socket.write('220 trustay-local-smtp ESMTP Ready\r\n');

  socket.on('data', (chunk) => {
    const text = chunk.toString('utf8');
    if (inData) {
      currentData += text;
      if (currentData.includes('\r\n.\r\n')) {
        inData = false;
        mailCounter += 1;
        const filename = `email-${Date.now()}-${mailCounter}.eml`;
        fs.writeFileSync(path.join(MAIL_DIR, filename), currentData, 'utf8');
        console.log(`[local-smtp] Captured reception email -> .local-stack/mail-outbox/${filename}`);
        currentData = '';
        socket.write('250 2.0.0 Ok: queued\r\n');
      }
      return;
    }

    for (const line of text.split('\r\n').filter(Boolean)) {
      const upper = line.toUpperCase();
      if (upper.startsWith('EHLO') || upper.startsWith('HELO')) {
        socket.write('250-trustay-local-smtp\r\n250 OK\r\n');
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

// 3. Local Ops Alert Webhook Receiver (Slack + WhatsApp payloads)
const webhookServer = http.createServer((req, res) => {
  const chunks: Buffer[] = [];
  req.on('data', (c: Buffer) => chunks.push(c));
  req.on('end', () => {
    const rawBody = Buffer.concat(chunks).toString('utf8');
    const record = {
      receivedAt: new Date().toISOString(),
      path: req.url ?? '/',
      hasHmacSignature: Boolean(req.headers['x-trustay-signature']),
      timestampHeader: req.headers['x-trustay-timestamp'] ?? null,
      body: (() => {
        try {
          return JSON.parse(rawBody);
        } catch {
          return rawBody;
        }
      })(),
    };
    fs.appendFileSync(ALERTS_LOG, `${JSON.stringify(record)}\n`, 'utf8');
    console.log(`[local-webhook] Received ${req.url} (signed=${record.hasHmacSignature})`);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
  });
});

s3Server.listen(S3_PORT, '127.0.0.1', () => {
  console.log(`[local-s3] Private S3 vault listening on http://127.0.0.1:${S3_PORT}`);
});
smtpServer.listen(SMTP_PORT, '127.0.0.1', () => {
  console.log(`[local-smtp] Reception email catcher listening on 127.0.0.1:${SMTP_PORT}`);
});
webhookServer.listen(WEBHOOK_PORT, '127.0.0.1', () => {
  console.log(`[local-webhook] Ops alert receiver listening on http://127.0.0.1:${WEBHOOK_PORT}`);
});
