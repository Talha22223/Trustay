import { describe, expect, it } from 'vitest';
import {
  assertExplicitTransitionAllowed,
  computeAutomaticTransitionPlan,
  evaluateIntakeCompleteness,
} from '@/server/domain/booking-state-machine';
import { AppError, ERROR_CODES } from '@/server/errors/app-error';
import {
  detectVerifiedMimeType,
  validateKeylessEmail,
} from '@/server/validation/schemas';
import type { BookingRecord, GuestRecord } from '@/types/domain';

function makeBooking(overrides: Partial<BookingRecord> = {}): BookingRecord {
  const now = new Date().toISOString();
  return {
    id: 'booking-1',
    unitId: 'unit-1',
    reservationCode: 'TS-2215-TEST',
    source: 'direct',
    checkInDate: '2026-12-20',
    checkOutDate: '2026-12-25',
    numGuests: 2,
    estimatedArrivalTime: null,
    parkingRequired: null,
    parkingNotes: null,
    guestEmail: null,
    guestPhone: '+971501234567',
    preferredLang: 'en',
    status: 'pending_info',
    receptionEmailSent: false,
    receptionEmailSentAt: null,
    keylessAdded: false,
    detRegistered: false,
    needsStaffTakeover: false,
    handoffReason: null,
    handoffTriggeredAt: null,
    keylessAddedAt: null,
    keylessAddedBy: null,
    detRegisteredAt: null,
    detRegisteredBy: null,
    totalAmountAed: 4150,
    magicTokenVersion: 1,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeGuest(overrides: Partial<GuestRecord> = {}): GuestRecord {
  const now = new Date().toISOString();
  return {
    id: 'guest-1',
    bookingId: 'booking-1',
    fullName: 'Ahmed Zaki Alawi',
    firstName: 'Ahmed',
    lastName: 'Zaki Alawi',
    documentType: 'passport',
    documentNumber: 'A12345678',
    nationality: 'UAE',
    dateOfBirth: '1990-05-14',
    expiryDate: '2030-05-14',
    documentStorageBucket: 'id-documents',
    documentStoragePath: 'bookings/booking-1/guest-id/doc-1.jpg',
    documentFileUrl: 'private://id-documents/bookings/booking-1/guest-id/doc-1.jpg',
    documentMimeType: 'image/jpeg',
    documentSha256: 'a'.repeat(64),
    ocrConfidence: 0.96,
    ocrStatus: 'verified',
    ocrFlags: [],
    verifiedByStaff: false,
    isPrimary: true,
    purgedAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('Booking State Machine & Intake Validation Domain', () => {
  it('validates Keyless email and rejects Airbnb/Booking relay addresses', () => {
    expect(validateKeylessEmail('guest@gmail.com').valid).toBe(true);
    expect(validateKeylessEmail('someone@guest.airbnb.com').valid).toBe(false);
    expect(validateKeylessEmail('someone@guest.booking.com').valid).toBe(false);
    expect(validateKeylessEmail('bad..email@example.com').valid).toBe(false);
  });

  it('verifies binary file magic bytes for JPEG, PNG, PDF and rejects spoofed bytes', () => {
    expect(detectVerifiedMimeType(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00]))).toBe(
      'image/jpeg'
    );
    expect(
      detectVerifiedMimeType(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])
      )
    ).toBe('image/png');
    expect(detectVerifiedMimeType(Buffer.from('%PDF-1.7\n'))).toBe('application/pdf');
    expect(detectVerifiedMimeType(Buffer.from('<script>alert(1)</script>'))).toBeNull();
  });

  it('requires parking bay/level notes when parkingRequired is true', () => {
    const booking = makeBooking({
      estimatedArrivalTime: '16:00',
      parkingRequired: true,
      parkingNotes: null,
      guestEmail: 'ahmed@example.com',
      numGuests: 1,
    });
    const evalResult = evaluateIntakeCompleteness(booking, [makeGuest()]);
    expect(evalResult.isComplete).toBe(false);
    expect(evalResult.missingFields.some((f) => f.field === 'parking_notes')).toBe(true);
  });

  it('rejects expired ID or low OCR confidence < 0.85 unless verified by staff', () => {
    const booking = makeBooking({
      estimatedArrivalTime: '16:00',
      parkingRequired: false,
      guestEmail: 'ahmed@example.com',
      numGuests: 1,
    });

    const expiredEval = evaluateIntakeCompleteness(booking, [
      makeGuest({ expiryDate: '2026-12-25' }),
    ]);
    expect(expiredEval.isComplete).toBe(false);

    const lowConfEval = evaluateIntakeCompleteness(booking, [
      makeGuest({ ocrConfidence: 0.72, ocrStatus: 'needs_reupload' }),
    ]);
    expect(lowConfEval.isComplete).toBe(false);
    expect(lowConfEval.isIdRegistrationComplete).toBe(false);

    const staffOverrideEval = evaluateIntakeCompleteness(booking, [
      makeGuest({ ocrConfidence: 0.72, ocrStatus: 'needs_reupload', verifiedByStaff: true }),
    ]);
    expect(staffOverrideEval.isComplete).toBe(true);
    expect(staffOverrideEval.isIdRegistrationComplete).toBe(true);
  });

  it('unlocks isIdRegistrationComplete only once all required guest IDs are valid, even before optional arrival/parking fields', () => {
    const twoGuestBooking = makeBooking({
      numGuests: 2,
      estimatedArrivalTime: null,
      parkingRequired: null,
      guestEmail: null,
    });

    const zeroGuests = evaluateIntakeCompleteness(twoGuestBooking, []);
    expect(zeroGuests.isIdRegistrationComplete).toBe(false);
    expect(zeroGuests.isComplete).toBe(false);

    const oneOfTwoGuests = evaluateIntakeCompleteness(twoGuestBooking, [
      makeGuest({ id: 'g1', documentNumber: 'P10001' }),
    ]);
    expect(oneOfTwoGuests.completedGuestCount).toBe(1);
    expect(oneOfTwoGuests.isIdRegistrationComplete).toBe(false);

    const allTwoGuests = evaluateIntakeCompleteness(twoGuestBooking, [
      makeGuest({ id: 'g1', documentNumber: 'P10001' }),
      makeGuest({ id: 'g2', fullName: 'Sara Alawi', documentNumber: 'P10002' }),
    ]);
    expect(allTwoGuests.completedGuestCount).toBe(2);
    expect(allTwoGuests.isIdRegistrationComplete).toBe(true);
    // Arrival time, parking, and Keyless email are still missing for reception dispatch
    expect(allTwoGuests.isComplete).toBe(false);
  });

  it('plans strict ordered transitions pending_info -> partial_info -> ready_for_reception', () => {
    const partialBooking = makeBooking({ estimatedArrivalTime: '15:30' });
    const partialEval = evaluateIntakeCompleteness(partialBooking, []);
    expect(computeAutomaticTransitionPlan('pending_info', partialEval)).toEqual([
      'partial_info',
    ]);

    const completeBooking = makeBooking({
      estimatedArrivalTime: '15:30',
      parkingRequired: true,
      parkingNotes: 'Podium Level P3, Bay B-215',
      guestEmail: 'ahmed@example.com',
      numGuests: 2,
    });
    const completeEval = evaluateIntakeCompleteness(completeBooking, [
      makeGuest({ id: 'g1', documentNumber: 'P10001' }),
      makeGuest({ id: 'g2', fullName: 'Sara Alawi', documentNumber: 'P10002' }),
    ]);
    expect(completeEval.isComplete).toBe(true);
    expect(computeAutomaticTransitionPlan('pending_info', completeEval)).toEqual([
      'partial_info',
      'ready_for_reception',
    ]);
    expect(computeAutomaticTransitionPlan('partial_info', completeEval)).toEqual([
      'ready_for_reception',
    ]);
  });

  it('blocks illegal state skipping, backward transitions, and non-admin completion', () => {
    const completeBooking = makeBooking({
      status: 'ready_for_reception',
      estimatedArrivalTime: '15:30',
      parkingRequired: false,
      guestEmail: 'ahmed@example.com',
      numGuests: 1,
    });
    const completeEval = evaluateIntakeCompleteness(completeBooking, [makeGuest()]);

    // Skipping pending_info -> completed
    expect(() =>
      assertExplicitTransitionAllowed({
        currentStatus: 'pending_info',
        targetStatus: 'completed',
        evaluation: completeEval,
        isAdmin: true,
        receptionEmailSent: true,
      })
    ).toThrowError(AppError);

    // Non-admin trying ready_for_reception -> completed
    try {
      assertExplicitTransitionAllowed({
        currentStatus: 'ready_for_reception',
        targetStatus: 'completed',
        evaluation: completeEval,
        isAdmin: false,
        receptionEmailSent: true,
      });
      expect.fail('Expected FORBIDDEN');
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe(ERROR_CODES.FORBIDDEN);
    }

    // Backward transition completed -> ready_for_reception
    try {
      assertExplicitTransitionAllowed({
        currentStatus: 'completed',
        targetStatus: 'ready_for_reception',
        evaluation: completeEval,
        isAdmin: true,
        receptionEmailSent: true,
      });
      expect.fail('Expected INVALID_STATE_TRANSITION');
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe(ERROR_CODES.INVALID_STATE_TRANSITION);
    }
  });
});
