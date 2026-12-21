import nodemailer, { type Transporter } from 'nodemailer';
import { getEnv } from '@/server/config/env';
import { AppError, ERROR_CODES } from '@/server/errors/app-error';

export interface EmailAttachmentPayload {
  filename: string;
  contentType: string;
  content: Buffer;
}

export interface EmailMessagePayload {
  to: string;
  from: string;
  replyTo?: string;
  subject: string;
  text: string;
  attachments: EmailAttachmentPayload[];
  idempotencyKey: string;
}

export interface EmailSendResult {
  provider: 'resend' | 'smtp' | string;
  messageId: string;
}

export interface EmailTransport {
  sendEmail(message: EmailMessagePayload): Promise<EmailSendResult>;
}

export class ResendEmailTransport implements EmailTransport {
  constructor(private readonly apiKey: string) {}

  async sendEmail(message: EmailMessagePayload): Promise<EmailSendResult> {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
        'Idempotency-Key': message.idempotencyKey,
      },
      body: JSON.stringify({
        from: message.from,
        to: [message.to],
        ...(message.replyTo ? { reply_to: message.replyTo } : {}),
        subject: message.subject,
        text: message.text,
        attachments: message.attachments.map((att) => ({
          filename: att.filename,
          content: att.content.toString('base64'),
          content_type: att.contentType,
        })),
      }),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      throw new AppError(
        ERROR_CODES.EMAIL_DISPATCH_FAILED,
        `Resend email delivery failed with HTTP ${response.status}.`,
        502,
        { providerStatus: response.status, providerError: errorText.slice(0, 300) }
      );
    }

    const json = (await response.json()) as { id?: string };
    return {
      provider: 'resend',
      messageId: json.id ?? `resend_${Date.now()}`,
    };
  }
}

export class SmtpEmailTransport implements EmailTransport {
  private readonly transporter: Transporter;

  constructor(config: {
    host: string;
    port: number;
    secure: boolean;
    user?: string;
    pass?: string;
  }) {
    this.transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      ...(config.user && config.pass
        ? { auth: { user: config.user, pass: config.pass } }
        : {}),
    });
  }

  async sendEmail(message: EmailMessagePayload): Promise<EmailSendResult> {
    try {
      const info = await this.transporter.sendMail({
        from: message.from,
        to: message.to,
        replyTo: message.replyTo,
        subject: message.subject,
        text: message.text,
        headers: {
          'X-Idempotency-Key': message.idempotencyKey,
        },
        attachments: message.attachments.map((att) => ({
          filename: att.filename,
          content: att.content,
          contentType: att.contentType,
        })),
      });

      return {
        provider: 'smtp',
        messageId: info.messageId || `smtp_${Date.now()}`,
      };
    } catch (error) {
      throw new AppError(
        ERROR_CODES.EMAIL_DISPATCH_FAILED,
        'SMTP reception email delivery failed.',
        502,
        { cause: error instanceof Error ? error.message : 'unknown' }
      );
    }
  }
}

export class UnconfiguredEmailTransport implements EmailTransport {
  async sendEmail(): Promise<EmailSendResult> {
    throw new AppError(
      ERROR_CODES.EMAIL_TRANSPORT_NOT_CONFIGURED,
      'Reception email transport is not configured. Set RESEND_API_KEY or SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASS.',
      503
    );
  }
}

export function createDefaultEmailTransport(): EmailTransport {
  const env = getEnv();
  if (env.RESEND_API_KEY) {
    return new ResendEmailTransport(env.RESEND_API_KEY);
  }
  if (env.SMTP_HOST) {
    return new SmtpEmailTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE === 'true',
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    });
  }
  return new UnconfiguredEmailTransport();
}
