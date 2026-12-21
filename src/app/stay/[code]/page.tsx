import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { StayConciergeApp } from '@/components/concierge/StayConciergeApp';
import { StayVerificationGate } from '@/components/concierge/StayVerificationGate';
import { getStayService } from '@/server/container';
import { AppError } from '@/server/errors/app-error';
import { STAY_SESSION_COOKIE_NAME } from '@/server/security/tokens';
import {
  languageSchema,
  reservationCodeSchema,
} from '@/server/validation/schemas';
import type { Language } from '@/types/domain';

export const dynamic = 'force-dynamic';

interface StayPageProps {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ token?: string; lang?: string }>;
}

export default async function StayPage({ params, searchParams }: StayPageProps) {
  const { code } = await params;
  const query = await searchParams;

  const parsedCode = reservationCodeSchema.safeParse(code);
  const parsedLang = query.lang ? languageSchema.safeParse(query.lang) : null;
  const requestedLang: Language | undefined =
    parsedLang && parsedLang.success ? parsedLang.data : undefined;

  if (!parsedCode.success) {
    return (
      <StayVerificationGate
        initialLanguage={requestedLang ?? 'en'}
        initialError="Invalid reservation code format."
      />
    );
  }

  const reservationCode = parsedCode.data;
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(STAY_SESSION_COOKIE_NAME)?.value ?? null;
  const magicToken = query.token?.trim() || null;

  const service = getStayService();

  // Path 1: Scanned QR code with signed ?token=... immediately resolves booking & persists preferred_lang
  if (magicToken) {
    try {
      const resolved = await service.resolveQrAccess(
        {
          reservationCode,
          token: magicToken,
          preferredLang: requestedLang,
        },
        {
          requestId: `ssr_${crypto.randomUUID()}`,
        }
      );

      return (
        <StayConciergeApp
          initialStay={resolved.stay}
          initialMagicToken={magicToken}
        />
      );
    } catch (error) {
      const message =
        error instanceof AppError
          ? error.message
          : 'Unable to validate QR link. Please verify with your booking phone number.';
      return (
        <StayVerificationGate
          presetReservationCode={reservationCode}
          initialLanguage={requestedLang ?? 'en'}
          initialError={message}
        />
      );
    }
  }

  // Path 2: Returning verified guest with signed HttpOnly session cookie
  if (sessionCookie) {
    try {
      const stay = await service.getStayBundle(reservationCode, {
        sessionCookie,
      });
      return <StayConciergeApp initialStay={stay} />;
    } catch {
      // Session cookie expired or belongs to another reservation -> fall through to phone gate
    }
  }

  // Path 3: Phone verification fallback for code-only entry
  return (
    <StayVerificationGate
      presetReservationCode={reservationCode}
      initialLanguage={requestedLang ?? 'en'}
    />
  );
}
