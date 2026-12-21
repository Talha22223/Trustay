import type { TruStayRepository } from '@/server/db/repository';
import { safeLog } from '@/server/logging/safe-logger';
import type { PrivateIdStorage } from '@/server/storage/private-id-storage';
import type { RetentionPurgeReport } from '@/types/domain';

export interface RetentionPurgeOptions {
  dryRun?: boolean;
  referenceDate?: Date;
  actorId?: string;
  requestId?: string;
}

export class RetentionPurgeService {
  constructor(
    private readonly repo: TruStayRepository,
    private readonly storage: PrivateIdStorage
  ) {}

  async runRetentionPurge(
    options: RetentionPurgeOptions = {}
  ): Promise<RetentionPurgeReport> {
    const dryRun = Boolean(options.dryRun);
    const now = options.referenceDate ?? new Date();
    const settings = await this.repo.getAdminSettings();
    const retentionDays = settings.retentionDays;

    const cutoff = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    );
    cutoff.setUTCDate(cutoff.getUTCDate() - retentionDays);
    const cutoffCheckOutDate = cutoff.toISOString().slice(0, 10);

    const targets = await this.repo.findExpiredRetentionTargets(cutoffCheckOutDate);

    let purgedGuestDocumentsCount = 0;
    let purgedUploadedDocumentsCount = 0;
    let purgedBookingPdfsCount = 0;
    let failedDeletionsCount = 0;
    const purgedBookingIds = new Set<string>();

    for (const guest of targets.guests) {
      purgedBookingIds.add(guest.bookingId);
      if (dryRun) {
        purgedGuestDocumentsCount += 1;
        continue;
      }

      try {
        await this.storage.deleteDocument(
          guest.documentStoragePath,
          guest.documentStorageBucket
        );
        await this.repo.markGuestDocumentPurged(guest.id);
        purgedGuestDocumentsCount += 1;
      } catch (error) {
        failedDeletionsCount += 1;
        safeLog.error('retention.guest_purge_failed', {
          guestId: guest.id,
          error,
        });
      }
    }

    for (const doc of targets.uploadedDocuments) {
      purgedBookingIds.add(doc.bookingId);
      if (dryRun) {
        purgedUploadedDocumentsCount += 1;
        continue;
      }

      try {
        await this.storage.deleteDocument(doc.storagePath, doc.storageBucket);
        await this.repo.markUploadedDocumentPurged(doc.id);
        purgedUploadedDocumentsCount += 1;
      } catch (error) {
        failedDeletionsCount += 1;
        safeLog.error('retention.upload_purge_failed', {
          documentId: doc.id,
          error,
        });
      }
    }

    for (const pdf of targets.bookingDocuments) {
      purgedBookingIds.add(pdf.bookingId);
      if (dryRun) {
        purgedBookingPdfsCount += 1;
        continue;
      }

      try {
        await this.storage.deleteDocument(pdf.storagePath, pdf.storageBucket);
        await this.repo.markBookingDocumentPurged(pdf.id);
        purgedBookingPdfsCount += 1;
      } catch (error) {
        failedDeletionsCount += 1;
        safeLog.error('retention.pdf_purge_failed', {
          pdfId: pdf.id,
          error,
        });
      }
    }

    const report: RetentionPurgeReport = {
      dryRun,
      retentionDays,
      cutoffCheckOutDate,
      eligibleBookingsCount: purgedBookingIds.size,
      purgedGuestDocumentsCount,
      purgedUploadedDocumentsCount,
      purgedBookingPdfsCount,
      failedDeletionsCount,
      executedAt: now.toISOString(),
    };

    await this.repo.createAuditLog({
      actorType: options.actorId ? 'staff' : 'system',
      actorId: options.actorId ?? 'retention-purge-job',
      action: dryRun ? 'retention.purge_dry_run' : 'retention.documents_purged',
      newState: {
        ...report,
        bookingIdsCount: purgedBookingIds.size,
      },
      requestId: options.requestId ?? null,
    });

    return report;
  }
}
