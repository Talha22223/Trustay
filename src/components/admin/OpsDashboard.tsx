'use client';

import {
  AlertTriangle,
  Bell,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  IdCard,
  KeyRound,
  Loader2,
  RefreshCw,
  Settings,
  ShieldCheck,
  Trash2,
  Wrench,
} from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { PropertyRagCms } from '@/components/admin/PropertyRagCms';
import {
  SideBySideIdVerifier,
  type StaffGuestDetail,
} from '@/components/admin/SideBySideIdVerifier';
import type {
  AdminMaintenanceRequestView,
  AdminSettingsRecord,
  BookingRecord,
  IntakeEvaluation,
  KeylessOpsCard,
  MaintenanceStatus,
  OpsAlertRecord,
  PublicBookingDocumentView,
  ReceptionDispatchRecord,
} from '@/types/domain';

interface PipelineRow {
  booking: Omit<BookingRecord, 'magicTokenVersion'>;
  unitName: string;
  detUnitCode: string | null;
  receptionEmail: string;
  keylessCard: KeylessOpsCard;
  guestCountRegistered: number;
  guests: StaffGuestDetail[];
  intake: IntakeEvaluation;
  receptionDispatch: ReceptionDispatchRecord | null;
  documents: PublicBookingDocumentView[];
}

type PipelineFilter =
  | 'all'
  | 'pending_info'
  | 'ready_for_reception'
  | 'keyless_pending'
  | 'det_pending'
  | 'takeover';

type AdminTab = 'pipeline' | 'maintenance' | 'cms' | 'settings';

export function OpsDashboard() {
  const [adminKey, setAdminKey] = useState('');
  const [staffEmail, setStaffEmail] = useState('ops@trustay.ae');
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>('pipeline');
  const [filter, setFilter] = useState<PipelineFilter>('all');
  const [maintFilter, setMaintFilter] = useState<'all' | MaintenanceStatus>('all');

  const [pipeline, setPipeline] = useState<PipelineRow[]>([]);
  const [alerts, setAlerts] = useState<OpsAlertRecord[]>([]);
  const [maintenanceTickets, setMaintenanceTickets] = useState<
    AdminMaintenanceRequestView[]
  >([]);
  const [ticketNotesDraft, setTicketNotesDraft] = useState<Record<string, string>>({});
  const [settings, setSettings] = useState<AdminSettingsRecord | null>(null);
  const [verifyingRow, setVerifyingRow] = useState<PipelineRow | null>(null);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [detTokenInfo, setDetTokenInfo] = useState<{
    token: string;
    expiresAt: string;
  } | null>(null);

  const adminHeaders = useMemo<Record<string, string>>(() => {
    const h: Record<string, string> = {};
    if (adminKey) h['X-Admin-Api-Key'] = adminKey;
    if (staffEmail) h['X-Staff-Email'] = staffEmail;
    return h;
  }, [adminKey, staffEmail]);

  const buildFilterQuery = (activeFilter: PipelineFilter): string => {
    switch (activeFilter) {
      case 'pending_info':
        return '?status=pending_info';
      case 'ready_for_reception':
        return '?status=ready_for_reception';
      case 'keyless_pending':
        return '?keylessPending=true';
      case 'det_pending':
        return '?detPending=true';
      case 'takeover':
        return '?needsStaffTakeover=true';
      default:
        return '';
    }
  };

  const loadPipeline = useCallback(
    async (keyToUse: string, activeFilter: PipelineFilter = filter) => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const headers = {
          'X-Admin-Api-Key': keyToUse,
          'X-Staff-Email': staffEmail,
        };
        const [pipeRes, settingsRes, maintRes] = await Promise.all([
          fetch(`/api/admin/pipeline${buildFilterQuery(activeFilter)}`, { headers }),
          fetch('/api/admin/settings', { headers }),
          fetch('/api/admin/maintenance', { headers }),
        ]);

        const pipeJson = (await pipeRes.json()) as {
          pipeline?: PipelineRow[];
          alerts?: OpsAlertRecord[];
          error?: { message?: string };
        };
        if (!pipeRes.ok || !pipeJson.pipeline) {
          throw new Error(pipeJson.error?.message || 'Unable to load operations pipeline.');
        }

        const settingsJson = (await settingsRes.json()) as {
          settings?: AdminSettingsRecord;
        };
        if (settingsRes.ok && settingsJson.settings) {
          setSettings(settingsJson.settings);
        }

        const maintJson = (await maintRes.json().catch(() => ({}))) as {
          requests?: AdminMaintenanceRequestView[];
        };
        if (maintRes.ok && maintJson.requests) {
          setMaintenanceTickets(maintJson.requests);
        }

        setPipeline(pipeJson.pipeline);
        setAlerts(pipeJson.alerts ?? []);
        setConnected(true);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Authentication failed.');
        setConnected(false);
      } finally {
        setLoading(false);
      }
    },
    [filter, staffEmail]
  );

  async function copyField(id: string, value: string): Promise<void> {
    await navigator.clipboard.writeText(value);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  }

  async function handleResetDemoBooking(
    bookingId: string,
    reservationCode: string
  ): Promise<void> {
    const confirmed = window.confirm(
      `Reset ${reservationCode} back to Step 1 (pending_info)? This clears test guests, IDs, chat messages, PDFs, reception dispatches, and maintenance tickets while keeping the same QR link and phone number.`
    );
    if (!confirmed) {
      return;
    }
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await fetch(
        `/api/admin/bookings/${encodeURIComponent(bookingId)}/reset`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...adminHeaders,
          },
          body: JSON.stringify({ refreshDates: true }),
        }
      );
      const json = (await res.json()) as {
        booking?: { reservationCode: string; checkInDate: string; checkOutDate: string };
        error?: { message?: string };
      };
      if (!res.ok || !json.booking) {
        throw new Error(json.error?.message || 'Demo booking reset failed.');
      }
      setStatusMessage(
        `Reset ${json.booking.reservationCode} cleanly back to Step 1 (${json.booking.checkInDate} → ${json.booking.checkOutDate}). Ready for a fresh ID upload demo!`
      );
      await loadPipeline(adminKey);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Demo reset failed.');
    }
  }

  async function handleMarkKeylessAdded(bookingId: string): Promise<void> {
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await fetch(
        `/api/bookings/${encodeURIComponent(bookingId)}/keyless`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...adminHeaders,
          },
          body: JSON.stringify({
            addedBy: staffEmail,
            sendGuestNotification: true,
          }),
        }
      );
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        throw new Error(json.error?.message || 'Failed to mark Keyless added.');
      }
      setStatusMessage('Marked Added to Keyless and sent guest confirmation!');
      await loadPipeline(adminKey);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Action failed.');
    }
  }

  async function handleGeneratePdf(bookingId: string): Promise<void> {
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await fetch(`/api/bookings/${encodeURIComponent(bookingId)}/pdfs`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...adminHeaders,
        },
        body: JSON.stringify({
          docType: 'agreement_and_invoice',
          deliverInChat: true,
        }),
      });
      const json = (await res.json()) as {
        document?: { invoiceNumber: string };
        signedUrl?: string;
        error?: { message?: string };
      };
      if (!res.ok || !json.document) {
        throw new Error(json.error?.message || 'PDF generation failed.');
      }
      setStatusMessage(
        `Generated ${json.document.invoiceNumber}.pdf and delivered signed link to guest chat.`
      );
      await loadPipeline(adminKey);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'PDF generation failed.');
    }
  }

  async function handleDownloadPdf(bookingId: string, pdfId: string): Promise<void> {
    setErrorMessage(null);
    try {
      const res = await fetch(
        `/api/bookings/${encodeURIComponent(bookingId)}/pdfs/${encodeURIComponent(
          pdfId
        )}/signed-url`,
        { headers: adminHeaders }
      );
      const json = (await res.json()) as {
        signedUrl?: string;
        error?: { message?: string };
      };
      if (!res.ok || !json.signedUrl) {
        throw new Error(json.error?.message || 'Could not mint signed PDF URL.');
      }
      window.open(json.signedUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Download failed.');
    }
  }

  async function handleIssueDetToken(): Promise<void> {
    setErrorMessage(null);
    try {
      const res = await fetch('/api/staff/session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...adminHeaders,
        },
        body: JSON.stringify({
          staffEmail,
          scope: 'det_prefill',
        }),
      });
      const json = (await res.json()) as {
        session?: { token: string; expiresAt: string };
        error?: { message?: string };
      };
      if (!res.ok || !json.session) {
        throw new Error(json.error?.message || 'Failed to issue staff session token.');
      }
      setDetTokenInfo({
        token: json.session.token,
        expiresAt: json.session.expiresAt,
      });
      setStatusMessage('Issued 30-minute DET Chrome Extension staff token.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Token generation failed.');
    }
  }

  async function handleRunReminderWorker(): Promise<void> {
    setErrorMessage(null);
    try {
      const res = await fetch('/api/admin/workers/pre-arrival-reminders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...adminHeaders,
        },
        body: JSON.stringify({ dryRun: false, actorId: staffEmail }),
      });
      const json = (await res.json()) as {
        report?: { sentCount: number; skippedAlreadySentCount: number };
        error?: { message?: string };
      };
      if (!res.ok || !json.report) {
        throw new Error(json.error?.message || 'Reminder sweep failed.');
      }
      setStatusMessage(
        `Pre-arrival worker sweep complete: ${json.report.sentCount} sent, ${json.report.skippedAlreadySentCount} already sent.`
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Worker failed.');
    }
  }

  async function handleUpdateMaintenanceStatus(
    ticketId: string,
    status: MaintenanceStatus
  ): Promise<void> {
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const note = ticketNotesDraft[ticketId]?.trim();
      const res = await fetch(
        `/api/admin/maintenance/${encodeURIComponent(ticketId)}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            ...adminHeaders,
          },
          body: JSON.stringify({
            status,
            assignedTo: staffEmail,
            ...(note ? { staffNotes: note } : {}),
            notifyGuest: true,
          }),
        }
      );
      const json = (await res.json()) as {
        ticket?: { ticketNumber: string; status: string };
        error?: { message?: string };
      };
      if (!res.ok || !json.ticket) {
        throw new Error(json.error?.message || 'Failed to update maintenance ticket.');
      }
      setStatusMessage(
        `Updated ${json.ticket.ticketNumber} to "${json.ticket.status.replace('_', ' ')}" and notified guest.`
      );
      await loadPipeline(adminKey);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Ticket update failed.');
    }
  }

  async function handleViewMaintenanceAttachment(
    bookingId: string,
    documentId: string
  ): Promise<void> {
    setErrorMessage(null);
    try {
      const res = await fetch(
        `/api/bookings/${encodeURIComponent(bookingId)}/documents/${encodeURIComponent(
          documentId
        )}/signed-url`,
        { headers: adminHeaders }
      );
      const json = (await res.json()) as {
        signedUrl?: string;
        error?: { message?: string };
      };
      if (!res.ok || !json.signedUrl) {
        throw new Error(json.error?.message || 'Unable to open maintenance photo.');
      }
      window.open(json.signedUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to open photo.');
    }
  }

  async function handleSaveSettings(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    if (!settings) return;
    setErrorMessage(null);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...adminHeaders,
        },
        body: JSON.stringify({
          autoSendReceptionEmail: settings.autoSendReceptionEmail,
          retentionDays: settings.retentionDays,
          opsAlertEmail: settings.opsAlertEmail || null,
          opsWhatsappNumber: settings.opsWhatsappNumber || null,
          maintenanceEmail: settings.maintenanceEmail || null,
          maintenanceWhatsappNumber: settings.maintenanceWhatsappNumber || null,
          updatedBy: staffEmail,
        }),
      });
      const json = (await res.json()) as {
        settings?: AdminSettingsRecord;
        error?: { message?: string };
      };
      if (!res.ok || !json.settings) {
        throw new Error(json.error?.message || 'Failed to update admin settings.');
      }
      setSettings(json.settings);
      setStatusMessage('Updated TruStay operations & UAE retention settings.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Settings update failed.');
    }
  }

  async function handleRetentionPurge(dryRun: boolean): Promise<void> {
    setErrorMessage(null);
    try {
      const res = await fetch('/api/admin/retention/purge', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...adminHeaders,
        },
        body: JSON.stringify({ dryRun, actorId: staffEmail }),
      });
      const json = (await res.json()) as {
        report?: {
          cutoffCheckOutDate: string;
          purgedGuestDocumentsCount: number;
          purgedUploadedDocumentsCount: number;
          purgedBookingPdfsCount: number;
        };
        error?: { message?: string };
      };
      if (!res.ok || !json.report) {
        throw new Error(json.error?.message || 'Retention purge failed.');
      }
      setStatusMessage(
        `${dryRun ? '[DRY RUN] ' : ''}Retention purge (cutoff ${json.report.cutoffCheckOutDate}): ${
          json.report.purgedGuestDocumentsCount
        } guest IDs, ${json.report.purgedUploadedDocumentsCount} uploads, ${
          json.report.purgedBookingPdfsCount
        } PDFs.`
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Retention purge failed.');
    }
  }

  return (
    <div className="min-h-screen bg-[#FBF8F3] px-4 py-8 text-[#1F1A14]">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E9DEC9] pb-4">
          <div>
            <p className="font-serif text-2xl font-bold text-[#1F1A14]">
              TruStay Operations Portal
            </p>
            <p className="text-xs text-[#665B4C]">
              Powered by AL Bayan AI · Side-by-Side ID Verification, Keyless Ops, Property RAG CMS &amp; Dubai DET HH 2.0
            </p>
          </div>

          {connected && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleRunReminderWorker()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFC98E] bg-[#F6ECCE] px-3 py-2 text-xs font-semibold text-[#7A5907] hover:bg-[#EEDEA8]"
              >
                <Bell className="h-3.5 w-3.5" />
                <span>Run T-48h / T-24h Nudges</span>
              </button>
              <button
                type="button"
                onClick={() => void handleIssueDetToken()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-[#C59B27] to-[#B8860B] px-3.5 py-2 text-xs font-semibold text-white shadow-xs"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Issue DET Extension Token</span>
              </button>
              <button
                type="button"
                onClick={() => void loadPipeline(adminKey)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E9DEC9] bg-white px-3 py-2 text-xs font-semibold text-[#1F1A14]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Refresh</span>
              </button>
            </div>
          )}
        </header>

        {errorMessage && (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-900">
            {errorMessage}
          </div>
        )}
        {statusMessage && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
            {statusMessage}
          </div>
        )}

        {!connected ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadPipeline(adminKey);
            }}
            className="mx-auto max-w-md space-y-4 rounded-3xl border border-[#E9DEC9] bg-white p-6 shadow-sm"
          >
            <h2 className="text-base font-bold">Operations Staff Sign-In</h2>
            <div>
              <label className="block text-xs font-semibold">Staff Email</label>
              <input
                type="email"
                required
                value={staffEmail}
                onChange={(e) => setStaffEmail(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold">Admin API Key</label>
              <input
                type="password"
                required
                value={adminKey}
                onChange={(e) => setAdminKey(e.target.value)}
                placeholder="Enter ADMIN_API_KEY"
                className="mt-1 w-full rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#C59B27] to-[#B8860B] py-2.5 text-sm font-semibold text-white"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Open Operations Dashboard</span>
            </button>
          </form>
        ) : (
          <>
            {/* Navigation Tabs */}
            <nav className="flex flex-wrap gap-2">
              {(
                [
                  ['pipeline', 'Bookings Pipeline & Verification', IdCard],
                  [
                    'maintenance',
                    `Maintenance Dept (${
                      maintenanceTickets.filter((m) => m.status !== 'resolved').length
                    })`,
                    Wrench,
                  ],
                  ['cms', 'Property & RAG CMS', Building2],
                  ['settings', 'Retention & Policy Settings', Settings],
                ] as const
              ).map(([tabKey, label, Icon]) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setActiveTab(tabKey)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                    activeTab === tabKey
                      ? 'bg-[#1F1A14] text-white'
                      : 'border border-[#E9DEC9] bg-white text-[#5A4D3F] hover:bg-[#F6ECCE]/50'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </nav>

            {detTokenInfo && (
              <section className="rounded-2xl border border-[#DFC98E] bg-[#F6ECCE]/55 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-[#7A5907]">
                      Short-Lived DET Extension Token (expires {detTokenInfo.expiresAt})
                    </p>
                    <p className="mt-1 break-all font-mono text-[11px] text-[#1F1A14]">
                      {detTokenInfo.token}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyField('det-token', detTokenInfo.token)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-[#7A5907] shadow-xs"
                  >
                    {copiedId === 'det-token' ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedId === 'det-token' ? 'Copied' : 'Copy Token'}</span>
                  </button>
                </div>
              </section>
            )}

            {/* TAB 1: FILTERABLE PIPELINE */}
            {activeTab === 'pipeline' && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      ['all', 'All Bookings'],
                      ['pending_info', 'pending_info'],
                      ['ready_for_reception', 'ready_for_reception'],
                      ['keyless_pending', 'keyless_pending'],
                      ['det_pending', 'det_pending'],
                      ['takeover', 'Staff Takeover'],
                    ] as const
                  ).map(([fKey, label]) => (
                    <button
                      key={fKey}
                      type="button"
                      onClick={() => {
                        setFilter(fKey);
                        void loadPipeline(adminKey, fKey);
                      }}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                        filter === fKey
                          ? 'bg-[#B8860B] text-white'
                          : 'border border-[#E9DEC9] bg-white text-[#5A4D3F] hover:border-[#C59B27]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {pipeline.map((row) => (
                    <div
                      key={row.booking.id}
                      className="flex flex-col justify-between gap-3 rounded-2xl border border-[#E9DEC9] bg-white p-4 shadow-xs"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-sm font-bold text-[#1F1A14]">
                            {row.booking.reservationCode}
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            <span className="rounded-full bg-[#F6ECCE] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#7A5907]">
                              {row.booking.status}
                            </span>
                            {row.booking.needsStaffTakeover && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-[10.5px] font-semibold text-red-800">
                                <AlertTriangle className="h-3 w-3" />
                                Takeover
                              </span>
                            )}
                          </div>
                        </div>

                        {/* 1-Click Copy Fields for Keyless App Provisioning */}
                        <div className="space-y-1.5 rounded-xl bg-[#FBF8F3] p-3 text-xs">
                          {(
                            [
                              ['email', 'Guest Email', row.keylessCard.copyFields.guestEmail],
                              ['unit', 'Unit', row.keylessCard.copyFields.unit],
                              ['dates', 'Stay Dates', row.keylessCard.copyFields.dates],
                            ] as const
                          ).map(([fieldKey, label, value]) => {
                            const cid = `${row.booking.id}-${fieldKey}`;
                            return (
                              <div
                                key={fieldKey}
                                className="flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <span className="text-[10.5px] font-semibold text-[#8C6D1F]">
                                    {label}:{' '}
                                  </span>
                                  <span className="truncate font-mono text-[11.5px] text-[#1F1A14]">
                                    {value}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => void copyField(cid, value)}
                                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#E9DEC9] bg-white px-2 py-1 text-[10.5px] font-semibold text-[#7A5907]"
                                >
                                  {copiedId === cid ? (
                                    <Check className="h-3 w-3" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                  <span>{copiedId === cid ? 'Copied' : 'Copy'}</span>
                                </button>
                              </div>
                            );
                          })}
                        </div>

                        {/* PDF Quick Actions */}
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setVerifyingRow(row)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFC98E] bg-[#F6ECCE]/70 px-3 py-1.5 text-xs font-semibold text-[#7A5907] hover:bg-[#EEDEA8]"
                          >
                            <IdCard className="h-3.5 w-3.5" />
                            <span>
                              Verify IDs ({row.guestCountRegistered}/{row.booking.numGuests})
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleGeneratePdf(row.booking.id)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3 py-1.5 text-xs font-semibold text-[#1F1A14] hover:border-[#C59B27]"
                          >
                            <FileText className="h-3.5 w-3.5 text-[#B8860B]" />
                            <span>Generate PDF</span>
                          </button>

                          {row.documents[0] && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleDownloadPdf(
                                  row.booking.id,
                                  row.documents[0]!.id
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800"
                            >
                              <Download className="h-3.5 w-3.5" />
                              <span>{row.documents[0]!.invoiceNumber}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              void handleResetDemoBooking(
                                row.booking.id,
                                row.booking.reservationCode
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            <span>Reset Demo</span>
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 border-t border-[#EFE6D6] pt-2.5">
                        <span className="text-[11px] text-[#665B4C]">
                          Reception: {row.booking.receptionEmailSent ? 'Sent' : row.receptionDispatch?.status ?? 'Pending'} · DET:{' '}
                          {row.booking.detRegistered ? 'Registered' : 'Pending'}
                        </span>

                        {row.booking.keylessAdded ? (
                          <span className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Added to Keyless
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleMarkKeylessAdded(row.booking.id)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-[#C59B27] to-[#B8860B] px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:brightness-105"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                            <span>Mark Added to Keyless</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {alerts.length > 0 && (
                  <div className="space-y-2 pt-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#8C6D1F]">
                      Recent Ops Alerts ({alerts.length})
                    </h3>
                    {alerts.map((alert) => (
                      <div
                        key={alert.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E9DEC9] bg-white px-4 py-3 text-xs"
                      >
                        <div>
                          <span className="font-bold uppercase text-[#B8860B]">
                            [{alert.severity}] {alert.alertType}
                          </span>
                          <p className="mt-0.5 text-[#1F1A14]">{alert.summary}</p>
                        </div>
                        <span className="rounded-full bg-[#FBF8F3] px-2.5 py-0.5 font-mono text-[10.5px] text-[#665B4C]">
                          {alert.status} · {alert.channelsNotified.join(', ') || 'stored'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* TAB 2: MAINTENANCE DEPARTMENT QUEUE */}
            {activeTab === 'maintenance' && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {(
                      [
                        ['all', 'All Tickets'],
                        ['open', 'Open'],
                        ['in_progress', 'In Progress'],
                        ['resolved', 'Resolved'],
                      ] as const
                    ).map(([mKey, label]) => (
                      <button
                        key={mKey}
                        type="button"
                        onClick={() => setMaintFilter(mKey)}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                          maintFilter === mKey
                            ? 'bg-[#B8860B] text-white'
                            : 'border border-[#E9DEC9] bg-white text-[#5A4D3F] hover:border-[#C59B27]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-[#665B4C]">
                    Routing Email:{' '}
                    <span className="font-mono font-semibold text-[#1F1A14]">
                      {settings?.maintenanceEmail ||
                        settings?.opsAlertEmail ||
                        'Unit Reception Email'}
                    </span>
                  </p>
                </div>

                {maintenanceTickets.filter((m) =>
                  maintFilter === 'all' ? true : m.status === maintFilter
                ).length === 0 ? (
                  <div className="rounded-2xl border border-[#E9DEC9] bg-white p-8 text-center text-xs text-[#665B4C]">
                    No maintenance tickets matching this filter.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {maintenanceTickets
                      .filter((m) =>
                        maintFilter === 'all' ? true : m.status === maintFilter
                      )
                      .map((ticket) => (
                        <div
                          key={ticket.id}
                          className="flex flex-col justify-between gap-3 rounded-2xl border border-[#E9DEC9] bg-white p-4 shadow-xs"
                        >
                          <div className="space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono text-sm font-bold text-[#1F1A14]">
                                {ticket.ticketNumber}
                              </span>
                              <div className="flex flex-wrap gap-1.5">
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold uppercase ${
                                    ticket.priority === 'urgent'
                                      ? 'bg-red-100 text-red-800'
                                      : ticket.priority === 'high'
                                        ? 'bg-amber-100 text-amber-900'
                                        : 'bg-[#F6ECCE] text-[#7A5907]'
                                  }`}
                                >
                                  {ticket.priority}
                                </span>
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${
                                    ticket.status === 'resolved'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : ticket.status === 'in_progress'
                                        ? 'bg-[#FEF3D6] text-[#8B6208]'
                                        : 'bg-slate-100 text-slate-800'
                                  }`}
                                >
                                  {ticket.status.replace('_', ' ')}
                                </span>
                              </div>
                            </div>

                            <div className="rounded-xl bg-[#FBF8F3] p-3 text-xs space-y-1">
                              <p className="font-semibold text-[#1F1A14]">
                                {ticket.unitName} ·{' '}
                                <span className="font-mono">{ticket.reservationCode}</span>
                              </p>
                              <p className="text-[11px] text-[#665B4C]">
                                Category:{' '}
                                <span className="font-semibold uppercase text-[#8C6D1F]">
                                  {ticket.category.replaceAll('_', ' ')}
                                </span>{' '}
                                · Entry if absent:{' '}
                                <span className="font-semibold text-[#1F1A14]">
                                  {ticket.allowEntryWhenAbsent ? 'Allowed' : 'Contact first'}
                                </span>
                              </p>
                              <p className="text-[11px] text-[#665B4C]">
                                Guest: {ticket.guestPhone ?? 'No phone'} ·{' '}
                                {ticket.guestEmail ?? 'No email'}
                              </p>
                              {ticket.preferredContactNote && (
                                <p className="text-[11px] text-[#5A4D3F]">
                                  Access Note: {ticket.preferredContactNote}
                                </p>
                              )}
                            </div>

                            <p className="text-xs leading-relaxed text-[#1F1A14]">
                              {ticket.description}
                            </p>

                            {ticket.attachmentDocumentId && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleViewMaintenanceAttachment(
                                    ticket.bookingId,
                                    ticket.attachmentDocumentId!
                                  )
                                }
                                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFC98E] bg-[#F6ECCE]/70 px-3 py-1.5 text-xs font-semibold text-[#7A5907] hover:bg-[#EEDEA8]"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                <span>
                                  View Attached Photo ({ticket.attachmentFileName ?? 'file'})
                                </span>
                              </button>
                            )}

                            <input
                              type="text"
                              value={ticketNotesDraft[ticket.id] ?? ticket.staffNotes ?? ''}
                              onChange={(e) =>
                                setTicketNotesDraft((prev) => ({
                                  ...prev,
                                  [ticket.id]: e.target.value,
                                }))
                              }
                              placeholder="Technician note / ETA (sent to guest when updated)"
                              className="w-full rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3 py-2 text-xs text-[#1F1A14]"
                            />
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EFE6D6] pt-2.5">
                            <span className="text-[10.5px] text-[#665B4C]">
                              Notified:{' '}
                              {ticket.notificationChannels.join(', ') || 'ops_portal'}
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {ticket.status !== 'in_progress' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleUpdateMaintenanceStatus(
                                      ticket.id,
                                      'in_progress'
                                    )
                                  }
                                  className="rounded-xl border border-[#DFC98E] bg-[#F6ECCE] px-3 py-1.5 text-xs font-semibold text-[#7A5907] hover:bg-[#EEDEA8]"
                                >
                                  Mark In Progress
                                </button>
                              )}
                              {ticket.status !== 'resolved' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleUpdateMaintenanceStatus(
                                      ticket.id,
                                      'resolved'
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  <span>Mark Resolved</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </section>
            )}

            {/* TAB 3: PROPERTY & RAG CMS */}
            {activeTab === 'cms' && (
              <PropertyRagCms
                adminHeaders={adminHeaders}
                onNotice={(msg) => setStatusMessage(msg)}
                onError={(msg) => setErrorMessage(msg)}
              />
            )}

            {/* TAB 3: RETENTION & POLICY SETTINGS */}
            {activeTab === 'settings' && settings && (
              <form
                onSubmit={handleSaveSettings}
                className="space-y-4 rounded-3xl border border-[#E9DEC9] bg-white p-6 shadow-xs"
              >
                <h2 className="text-base font-bold text-[#1F1A14]">
                  Automation &amp; UAE Data Retention Policy
                </h2>

                <label className="flex items-center gap-3 rounded-2xl bg-[#FBF8F3] p-4 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={settings.autoSendReceptionEmail}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        autoSendReceptionEmail: e.target.checked,
                      })
                    }
                    className="h-4 w-4 accent-[#B8860B]"
                  />
                  <span>
                    Auto-send Building Reception Email immediately upon reaching{' '}
                    <code>ready_for_reception</code> (when unchecked, creates a 1-click pending approval draft)
                  </span>
                </label>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <div>
                    <label className="block text-xs font-semibold">
                      Passport / ID Retention Days Post-Checkout (7–365)
                    </label>
                    <input
                      type="number"
                      min={7}
                      max={365}
                      value={settings.retentionDays}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          retentionDays: Number.parseInt(e.target.value, 10) || 90,
                        })
                      }
                      className="mt-1 w-full rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold">Ops Alert Email</label>
                    <input
                      type="email"
                      value={settings.opsAlertEmail ?? ''}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          opsAlertEmail: e.target.value || null,
                        })
                      }
                      className="mt-1 w-full rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold">
                      Ops WhatsApp Number
                    </label>
                    <input
                      type="text"
                      value={settings.opsWhatsappNumber ?? ''}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          opsWhatsappNumber: e.target.value || null,
                        })
                      }
                      className="mt-1 w-full rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold">
                      Maintenance Department Email
                    </label>
                    <input
                      type="email"
                      placeholder="maintenance@trustay.ae"
                      value={settings.maintenanceEmail ?? ''}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          maintenanceEmail: e.target.value || null,
                        })
                      }
                      className="mt-1 w-full rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold">
                      Maintenance Department WhatsApp
                    </label>
                    <input
                      type="text"
                      placeholder="+971501234567"
                      value={settings.maintenanceWhatsappNumber ?? ''}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          maintenanceWhatsappNumber: e.target.value || null,
                        })
                      }
                      className="mt-1 w-full rounded-xl border border-[#E9DEC9] bg-[#FBF8F3] px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="submit"
                    className="rounded-xl bg-gradient-to-b from-[#C59B27] to-[#B8860B] px-5 py-2.5 text-xs font-bold text-white shadow-sm"
                  >
                    Save Policy Settings
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRetentionPurge(true)}
                    className="rounded-xl border border-[#DFC98E] bg-[#F6ECCE] px-4 py-2.5 text-xs font-semibold text-[#7A5907]"
                  >
                    Dry-Run Retention Purge
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRetentionPurge(false)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-800"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Execute Retention Purge Now</span>
                  </button>
                </div>
              </form>
            )}
          </>
        )}

        {verifyingRow && (
          <SideBySideIdVerifier
            bookingId={verifyingRow.booking.id}
            reservationCode={verifyingRow.booking.reservationCode}
            receptionEmail={verifyingRow.receptionEmail}
            receptionEmailSent={verifyingRow.booking.receptionEmailSent}
            guests={verifyingRow.guests}
            adminHeaders={adminHeaders}
            staffEmail={staffEmail}
            onClose={() => setVerifyingRow(null)}
            onUpdated={async (msg) => {
              setStatusMessage(msg);
              await loadPipeline(adminKey);
            }}
          />
        )}
      </div>
    </div>
  );
}
