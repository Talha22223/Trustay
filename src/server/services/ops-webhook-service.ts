import { getEnv } from '@/server/config/env';
import type { TruStayRepository } from '@/server/db/repository';
import { signTruStayWebhookPayload } from '@/server/security/csrf-webhook';
import { KEYLESS_IOS_APP_STORE_ID } from '@/server/services/rag-knowledge-base';
import type {
  BookingRecord,
  KeylessOpsCard,
  OpsAlertRecord,
  OpsAlertSeverity,
  OpsAlertType,
  UnitRecord,
} from '@/types/domain';

export interface OutgoingWebhookRequest {
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
}

export interface OutgoingWebhookResponse {
  ok: boolean;
  status: number;
  responseBody?: string;
}

export interface WebhookHttpClient {
  postJson(request: OutgoingWebhookRequest): Promise<OutgoingWebhookResponse>;
}

export class FetchWebhookHttpClient implements WebhookHttpClient {
  async postJson(request: OutgoingWebhookRequest): Promise<OutgoingWebhookResponse> {
    const response = await fetch(request.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...request.headers,
      },
      body: JSON.stringify(request.body),
    });
    const text = await response.text().catch(() => '');
    return {
      ok: response.ok,
      status: response.status,
      responseBody: text.slice(0, 400),
    };
  }
}

export function buildKeylessOpsCard(
  booking: BookingRecord,
  unit: UnitRecord
): KeylessOpsCard {
  const emailDisplay = booking.guestEmail ?? 'PENDING_EMAIL';
  const unitDisplay = unit.detUnitCode
    ? `${unit.name} (${unit.detUnitCode})`
    : unit.name;
  const datesDisplay = `${booking.checkInDate} → ${booking.checkOutDate}`;

  return {
    bookingId: booking.id,
    reservationCode: booking.reservationCode,
    guestEmail: booking.guestEmail,
    unitName: unit.name,
    detUnitCode: unit.detUnitCode,
    checkInDate: booking.checkInDate,
    checkOutDate: booking.checkOutDate,
    keylessAdded: booking.keylessAdded,
    keylessAddedAt: booking.keylessAddedAt,
    iosAppStoreId: KEYLESS_IOS_APP_STORE_ID,
    iosAppStoreUrl: unit.keylessIosUrl,
    androidUrl: unit.keylessAndroidUrl,
    copyFields: {
      guestEmail: emailDisplay,
      unit: unitDisplay,
      dates: datesDisplay,
    },
  };
}

export function buildSlackBlockKitPayload(params: {
  alertType: OpsAlertType;
  severity: OpsAlertSeverity;
  summary: string;
  booking: BookingRecord;
  unit: UnitRecord;
  guestMessage?: string;
  reasons?: string[];
  keylessCard?: KeylessOpsCard;
}): Record<string, unknown> {
  const { alertType, severity, summary, booking, unit, guestMessage, reasons, keylessCard } =
    params;

  const badge =
    severity === 'critical'
      ? '🚨 CRITICAL'
      : severity === 'high'
        ? '⚠️ HIGH'
        : severity === 'medium'
          ? '🔔 MEDIUM'
          : 'ℹ️ INFO';

  const blocks: Array<Record<string, unknown>> = [
    {
      type: 'header',
      text: {
        type: 'plain_text',
        text: `${badge} · TruStay Ops (${alertType.replaceAll('_', ' ').toUpperCase()})`,
      },
    },
    {
      type: 'section',
      fields: [
        { type: 'mrkdwn', text: `*Reservation:*\n\`${booking.reservationCode}\`` },
        { type: 'mrkdwn', text: `*Unit:*\n${unit.name}` },
        {
          type: 'mrkdwn',
          text: `*Dates:*\n${booking.checkInDate} → ${booking.checkOutDate}`,
        },
        {
          type: 'mrkdwn',
          text: `*Guest Email:*\n\`${booking.guestEmail ?? 'Not provided'}\``,
        },
        {
          type: 'mrkdwn',
          text: `*Guest Phone:*\n${booking.guestPhone ?? 'Not provided'}`,
        },
        {
          type: 'mrkdwn',
          text: `*Booking Status:*\n\`${booking.status}\``,
        },
      ],
    },
    {
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `*Summary:* ${summary}${
          reasons && reasons.length > 0 ? `\n*Triggers:* \`${reasons.join('`, `')}\`` : ''
        }${guestMessage ? `\n*Guest Message:*\n>${guestMessage.slice(0, 500)}` : ''}`,
      },
    },
  ];

  if (keylessCard) {
    blocks.push({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: [
          '*ALMUHARK Keyless 1-Click Provisioning Card*',
          `• Copy Email: \`${keylessCard.copyFields.guestEmail}\``,
          `• Copy Unit: \`${keylessCard.copyFields.unit}\``,
          `• Copy Dates: \`${keylessCard.copyFields.dates}\``,
        ].join('\n'),
      },
    });
  }

  return {
    text: `[${badge}] ${summary} — ${booking.reservationCode} (${unit.name})`,
    blocks,
  };
}

export function buildWhatsAppOpsText(params: {
  alertType: OpsAlertType;
  severity: OpsAlertSeverity;
  summary: string;
  booking: BookingRecord;
  unit: UnitRecord;
  guestMessage?: string;
  keylessCard?: KeylessOpsCard;
}): string {
  const lines = [
    `[TruStay Ops · ${params.severity.toUpperCase()} · ${params.alertType}]`,
    `Reservation: ${params.booking.reservationCode}`,
    `Unit: ${params.unit.name} (${params.unit.detUnitCode ?? 'N/A'})`,
    `Dates: ${params.booking.checkInDate} to ${params.booking.checkOutDate}`,
    `Guest Email: ${params.booking.guestEmail ?? 'Pending'}`,
    `Guest Phone: ${params.booking.guestPhone ?? 'Pending'}`,
    `Summary: ${params.summary}`,
  ];
  if (params.guestMessage) {
    lines.push(`Guest Message: "${params.guestMessage.slice(0, 400)}"`);
  }
  if (params.keylessCard) {
    lines.push(
      `Keyless Copy -> Email: ${params.keylessCard.copyFields.guestEmail} | Unit: ${params.keylessCard.copyFields.unit} | Dates: ${params.keylessCard.copyFields.dates}`
    );
  }
  return lines.join('\n');
}

export class OpsWebhookService {
  constructor(
    private readonly repo: TruStayRepository,
    private readonly httpClient: WebhookHttpClient
  ) {}

  async dispatchOpsAlert(params: {
    alertType: OpsAlertType;
    severity: OpsAlertSeverity;
    summary: string;
    booking: BookingRecord;
    unit: UnitRecord;
    guestMessage?: string;
    reasons?: string[];
    includeKeylessCard?: boolean;
    recipientWhatsappOverride?: string | null;
    requestId?: string | null;
  }): Promise<OpsAlertRecord> {
    const env = getEnv();
    const settings = await this.repo.getAdminSettings();
    const targetWhatsappNumber =
      params.recipientWhatsappOverride || settings.opsWhatsappNumber || null;
    const keylessCard = params.includeKeylessCard
      ? buildKeylessOpsCard(params.booking, params.unit)
      : undefined;

    const slackPayload = buildSlackBlockKitPayload({
      ...params,
      keylessCard,
    });
    const whatsappText = buildWhatsAppOpsText({
      ...params,
      keylessCard,
    });

    const channelsAttempted: string[] = [];
    const channelsSucceeded: string[] = [];
    const channelErrors: Record<string, string> = {};

    const buildWebhookSignatureHeaders = (
      bodyObj: Record<string, unknown>
    ): Record<string, string> => {
      const headers: Record<string, string> = {};
      if (!env.WEBHOOK_SIGNING_SECRET) {
        return headers;
      }
      const ts = Math.floor(Date.now() / 1000);
      const sig = signTruStayWebhookPayload(
        JSON.stringify(bodyObj),
        ts,
        env.WEBHOOK_SIGNING_SECRET
      );
      headers['X-TruStay-Timestamp'] = String(ts);
      headers['X-TruStay-Signature'] = sig;
      return headers;
    };

    // 1. Slack Ops Incoming Webhook
    if (env.SLACK_OPS_WEBHOOK_URL) {
      channelsAttempted.push('slack');
      try {
        const res = await this.httpClient.postJson({
          url: env.SLACK_OPS_WEBHOOK_URL,
          headers: buildWebhookSignatureHeaders(slackPayload),
          body: slackPayload,
        });
        if (res.ok) {
          channelsSucceeded.push('slack');
        } else {
          channelErrors.slack = `HTTP ${res.status}`;
        }
      } catch (error) {
        channelErrors.slack = error instanceof Error ? error.message : 'network error';
      }
    }

    // 2. WhatsApp Ops Webhook (Custom relay OR Meta WhatsApp Business Cloud API)
    if (env.OPS_WHATSAPP_WEBHOOK_URL) {
      channelsAttempted.push('whatsapp_webhook');
      try {
        const waRelayBody = {
          channel: 'whatsapp',
          to: targetWhatsappNumber,
          alertType: params.alertType,
          severity: params.severity,
          reservationCode: params.booking.reservationCode,
          unitName: params.unit.name,
          message: whatsappText,
          keylessCard: keylessCard ?? null,
        };
        const res = await this.httpClient.postJson({
          url: env.OPS_WHATSAPP_WEBHOOK_URL,
          headers: buildWebhookSignatureHeaders(waRelayBody),
          body: waRelayBody,
        });
        if (res.ok) {
          channelsSucceeded.push('whatsapp_webhook');
        } else {
          channelErrors.whatsapp_webhook = `HTTP ${res.status}`;
        }
      } catch (error) {
        channelErrors.whatsapp_webhook =
          error instanceof Error ? error.message : 'network error';
      }
    } else if (
      env.WHATSAPP_PHONE_NUMBER_ID &&
      env.WHATSAPP_ACCESS_TOKEN &&
      targetWhatsappNumber
    ) {
      channelsAttempted.push('whatsapp_cloud_api');
      try {
        const toDigits = targetWhatsappNumber.replace(/[^\d]/g, '');
        const res = await this.httpClient.postJson({
          url: `https://graph.facebook.com/${env.WHATSAPP_API_VERSION}/${encodeURIComponent(
            env.WHATSAPP_PHONE_NUMBER_ID
          )}/messages`,
          headers: {
            Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
          },
          body: {
            messaging_product: 'whatsapp',
            to: toDigits,
            type: 'text',
            text: { body: whatsappText },
          },
        });
        if (res.ok) {
          channelsSucceeded.push('whatsapp_cloud_api');
        } else {
          channelErrors.whatsapp_cloud_api = `HTTP ${res.status}`;
        }
      } catch (error) {
        channelErrors.whatsapp_cloud_api =
          error instanceof Error ? error.message : 'network error';
      }
    }

    const status =
      channelsAttempted.length === 0
        ? 'pending'
        : channelsSucceeded.length === channelsAttempted.length
          ? 'sent'
          : channelsSucceeded.length > 0
            ? 'partial'
            : 'failed';

    const alertRecord = await this.repo.createOpsAlert({
      bookingId: params.booking.id,
      unitId: params.unit.id,
      alertType: params.alertType,
      severity: params.severity,
      summary: params.summary,
      payload: {
        slackPayload,
        whatsappText,
        reasons: params.reasons ?? [],
        keylessCard: keylessCard ?? null,
        channelErrors,
      },
      channelsNotified: channelsSucceeded,
      status,
    });

    await this.repo.createAuditLog({
      bookingId: params.booking.id,
      unitId: params.unit.id,
      actorType: 'system',
      actorId: 'ops-webhook-dispatcher',
      action: `ops_alert.${params.alertType}`,
      newState: {
        alertId: alertRecord.id,
        severity: params.severity,
        status,
        channelsNotified: channelsSucceeded,
      },
      requestId: params.requestId ?? null,
    });

    return alertRecord;
  }

  /**
   * Sends a direct guest WhatsApp message when WhatsApp Cloud API or webhook
   * is configured (used by T-48h/T-24h reminders and Keyless activation ping).
   */
  async sendGuestWhatsAppMessage(params: {
    toPhone: string;
    messageText: string;
    bookingCode: string;
    purpose: string;
  }): Promise<{ delivered: boolean; providerMessageId: string | null; error?: string }> {
    const env = getEnv();

    if (env.WHATSAPP_PHONE_NUMBER_ID && env.WHATSAPP_ACCESS_TOKEN) {
      try {
        const digits = params.toPhone.replace(/[^\d]/g, '');
        const res = await this.httpClient.postJson({
          url: `https://graph.facebook.com/${env.WHATSAPP_API_VERSION}/${encodeURIComponent(
            env.WHATSAPP_PHONE_NUMBER_ID
          )}/messages`,
          headers: {
            Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
          },
          body: {
            messaging_product: 'whatsapp',
            to: digits,
            type: 'text',
            text: { body: params.messageText },
          },
        });
        if (res.ok) {
          return { delivered: true, providerMessageId: `wa_${Date.now()}` };
        }
        return {
          delivered: false,
          providerMessageId: null,
          error: `WhatsApp Cloud API HTTP ${res.status}`,
        };
      } catch (error) {
        return {
          delivered: false,
          providerMessageId: null,
          error: error instanceof Error ? error.message : 'network error',
        };
      }
    }

    if (env.OPS_WHATSAPP_WEBHOOK_URL) {
      try {
        const res = await this.httpClient.postJson({
          url: env.OPS_WHATSAPP_WEBHOOK_URL,
          headers: {},
          body: {
            channel: 'whatsapp_guest',
            to: params.toPhone,
            reservationCode: params.bookingCode,
            purpose: params.purpose,
            message: params.messageText,
          },
        });
        if (res.ok) {
          return { delivered: true, providerMessageId: `wa_hook_${Date.now()}` };
        }
        return {
          delivered: false,
          providerMessageId: null,
          error: `WhatsApp Webhook HTTP ${res.status}`,
        };
      } catch (error) {
        return {
          delivered: false,
          providerMessageId: null,
          error: error instanceof Error ? error.message : 'network error',
        };
      }
    }

    return { delivered: false, providerMessageId: null };
  }
}
