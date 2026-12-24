import {
  PostgresTruStayRepository,
  type TruStayRepository,
} from '@/server/db/repository';
import {
  createDefaultEmailTransport,
  type EmailTransport,
} from '@/server/services/email-transport';
import {
  MultiProviderOcrEngine,
  type OcrProvider,
} from '@/server/services/ocr-service';
import {
  FetchWebhookHttpClient,
  OpsWebhookService,
  type WebhookHttpClient,
} from '@/server/services/ops-webhook-service';
import {
  BookingPdfService,
  PuppeteerPdfRenderer,
  type PdfRenderer,
} from '@/server/services/pdf-service';
import { ReceptionEmailService } from '@/server/services/reception-email-service';
import { PreArrivalReminderWorker } from '@/server/services/reminder-worker-service';
import { RetentionPurgeService } from '@/server/services/retention-service';
import { StayService } from '@/server/services/stay-service';
import {
  createDefaultPrivateStorage,
  type PrivateIdStorage,
} from '@/server/storage/private-id-storage';

let repoOverride: TruStayRepository | null = null;
let storageOverride: PrivateIdStorage | null = null;
let ocrProviderOverride: OcrProvider | null = null;
let emailTransportOverride: EmailTransport | null = null;
let pdfRendererOverride: PdfRenderer | null = null;
let webhookHttpClientOverride: WebhookHttpClient | null = null;

export function getRepository(): TruStayRepository {
  return repoOverride ?? new PostgresTruStayRepository();
}

export function getPrivateStorage(): PrivateIdStorage {
  return storageOverride ?? createDefaultPrivateStorage();
}

export function getOcrProvider(): OcrProvider {
  return ocrProviderOverride ?? new MultiProviderOcrEngine();
}

export function getEmailTransport(): EmailTransport {
  return emailTransportOverride ?? createDefaultEmailTransport();
}

export function getPdfRenderer(): PdfRenderer {
  return pdfRendererOverride ?? new PuppeteerPdfRenderer();
}

export function getWebhookHttpClient(): WebhookHttpClient {
  return webhookHttpClientOverride ?? new FetchWebhookHttpClient();
}

export function getOpsWebhookService(): OpsWebhookService {
  return new OpsWebhookService(getRepository(), getWebhookHttpClient());
}

export function getReceptionEmailService(): ReceptionEmailService {
  return new ReceptionEmailService(
    getRepository(),
    getPrivateStorage(),
    getEmailTransport()
  );
}

export function getBookingPdfService(): BookingPdfService {
  return new BookingPdfService(
    getRepository(),
    getPrivateStorage(),
    getPdfRenderer()
  );
}

export function getRetentionPurgeService(): RetentionPurgeService {
  return new RetentionPurgeService(getRepository(), getPrivateStorage());
}

export function getPreArrivalReminderWorker(): PreArrivalReminderWorker {
  return new PreArrivalReminderWorker(getRepository(), getOpsWebhookService());
}

export function getStayService(): StayService {
  return new StayService(
    getRepository(),
    getPrivateStorage(),
    getOcrProvider(),
    getReceptionEmailService(),
    getBookingPdfService(),
    getOpsWebhookService(),
    getEmailTransport()
  );
}

/**
 * Dependency injection hook intended for automated unit/integration tests.
 */
export function setServiceOverrides(overrides: {
  repo?: TruStayRepository | null;
  storage?: PrivateIdStorage | null;
  ocrProvider?: OcrProvider | null;
  emailTransport?: EmailTransport | null;
  pdfRenderer?: PdfRenderer | null;
  webhookHttpClient?: WebhookHttpClient | null;
}): void {
  if ('repo' in overrides) {
    repoOverride = overrides.repo ?? null;
  }
  if ('storage' in overrides) {
    storageOverride = overrides.storage ?? null;
  }
  if ('ocrProvider' in overrides) {
    ocrProviderOverride = overrides.ocrProvider ?? null;
  }
  if ('emailTransport' in overrides) {
    emailTransportOverride = overrides.emailTransport ?? null;
  }
  if ('pdfRenderer' in overrides) {
    pdfRendererOverride = overrides.pdfRenderer ?? null;
  }
  if ('webhookHttpClient' in overrides) {
    webhookHttpClientOverride = overrides.webhookHttpClient ?? null;
  }
}
