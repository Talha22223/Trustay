import { AppError, ERROR_CODES } from '@/server/errors/app-error';
import {
  ARRIVAL_TIME_REGEX,
  isValidIsoDate,
  validateKeylessEmail,
} from '@/server/validation/schemas';
import type {
  BookingRecord,
  BookingStatus,
  GuestRecord,
  IntakeEvaluation,
  MissingIntakeItem,
} from '@/types/domain';

export const ALLOWED_TRANSITIONS: Record<BookingStatus, readonly BookingStatus[]> = {
  pending_info: ['partial_info'],
  partial_info: ['ready_for_reception'],
  ready_for_reception: ['completed'],
  completed: [],
};

const OCR_MIN_CONFIDENCE = 0.85;

export function isGuestRecordValidForIntake(
  guest: GuestRecord,
  bookingCheckOutDate: string
): { valid: boolean; reason?: string } {
  if (!guest.fullName || guest.fullName.trim().length < 2) {
    return { valid: false, reason: 'Guest full name is required.' };
  }
  if (guest.documentType !== 'passport' && guest.documentType !== 'emirates_id') {
    return { valid: false, reason: 'Document type must be passport or emirates_id.' };
  }
  if (!guest.documentNumber || guest.documentNumber.trim().length < 5) {
    return { valid: false, reason: 'Valid document number is required.' };
  }
  if (!guest.nationality || guest.nationality.trim().length < 2) {
    return { valid: false, reason: 'Guest nationality is required.' };
  }
  if (!isValidIsoDate(guest.dateOfBirth)) {
    return { valid: false, reason: 'Guest date of birth is invalid.' };
  }
  if (!isValidIsoDate(guest.expiryDate)) {
    return { valid: false, reason: 'Document expiry date is invalid.' };
  }
  if (guest.expiryDate <= bookingCheckOutDate) {
    return {
      valid: false,
      reason: `Document for ${guest.fullName} expires on or before check-out (${bookingCheckOutDate}).`,
    };
  }
  if (
    !guest.documentStoragePath ||
    guest.documentStoragePath.startsWith('http://') ||
    guest.documentStoragePath.startsWith('https://')
  ) {
    return {
      valid: false,
      reason: `Private encrypted document upload is required for ${guest.fullName}.`,
    };
  }
  if (guest.ocrStatus === 'needs_reupload' && !guest.verifiedByStaff) {
    return {
      valid: false,
      reason: `Document scan for ${guest.fullName} was flagged for re-upload due to low clarity or quality.`,
    };
  }
  if (
    guest.ocrConfidence !== null &&
    guest.ocrConfidence < OCR_MIN_CONFIDENCE &&
    !guest.verifiedByStaff
  ) {
    return {
      valid: false,
      reason: `OCR confidence (${guest.ocrConfidence}) for ${guest.fullName} is below ${OCR_MIN_CONFIDENCE}; please re-upload a clearer scan.`,
    };
  }
  return { valid: true };
}

export function evaluateIntakeCompleteness(
  booking: Pick<
    BookingRecord,
    | 'estimatedArrivalTime'
    | 'parkingRequired'
    | 'parkingNotes'
    | 'guestEmail'
    | 'numGuests'
    | 'checkOutDate'
  > & { status?: BookingStatus },
  guests: GuestRecord[]
): IntakeEvaluation {
  const missingFields: MissingIntakeItem[] = [];

  const hasArrivalTime = Boolean(
    booking.estimatedArrivalTime && ARRIVAL_TIME_REGEX.test(booking.estimatedArrivalTime)
  );
  if (!hasArrivalTime) {
    missingFields.push({
      field: 'estimated_arrival_time',
      code: 'ARRIVAL_TIME_REQUIRED',
      message: 'Estimated arrival time (HH:MM) is required.',
    });
  }

  const hasParkingDecision = typeof booking.parkingRequired === 'boolean';
  if (!hasParkingDecision) {
    missingFields.push({
      field: 'parking_required',
      code: 'PARKING_SELECTION_REQUIRED',
      message: 'Please specify whether residential parking is required (Yes/No).',
    });
  } else if (booking.parkingRequired === true) {
    const hasParkingNotes = Boolean(
      booking.parkingNotes && booking.parkingNotes.trim().length >= 3
    );
    if (!hasParkingNotes) {
      missingFields.push({
        field: 'parking_notes',
        code: 'PARKING_NOTES_REQUIRED',
        message: 'Bay/level notes are required when parking is requested.',
      });
    }
  }

  const hasEmail = Boolean(booking.guestEmail);
  if (!hasEmail) {
    missingFields.push({
      field: 'guest_email',
      code: 'KEYLESS_EMAIL_REQUIRED',
      message: 'Personal guest email validated for Keyless App access is required.',
    });
  } else {
    const emailCheck = validateKeylessEmail(booking.guestEmail as string);
    if (!emailCheck.valid) {
      missingFields.push({
        field: 'guest_email',
        code: 'KEYLESS_EMAIL_INVALID',
        message:
          emailCheck.reason ??
          'Guest email is not eligible for ALMUHARK Keyless App activation.',
      });
    }
  }

  let validGuestCount = 0;
  for (const guest of guests) {
    const check = isGuestRecordValidForIntake(guest, booking.checkOutDate);
    if (check.valid) {
      validGuestCount += 1;
    } else {
      missingFields.push({
        field: 'guests',
        code: 'GUEST_RECORD_INVALID',
        message: check.reason ?? 'Guest ID record is incomplete.',
      });
    }
  }

  if (guests.length < booking.numGuests) {
    missingFields.push({
      field: 'guests',
      code: 'GUEST_COUNT_MISMATCH',
      message: `ID registration required for all ${booking.numGuests} guest(s); currently ${guests.length} submitted.`,
    });
  } else if (guests.length > booking.numGuests) {
    missingFields.push({
      field: 'guests',
      code: 'GUEST_COUNT_EXCEEDED',
      message: `Submitted guest records (${guests.length}) exceed booking guest count (${booking.numGuests}).`,
    });
  }

  const hasAnyIntakeData =
    Boolean(booking.estimatedArrivalTime) ||
    typeof booking.parkingRequired === 'boolean' ||
    Boolean(booking.parkingNotes?.trim()) ||
    Boolean(booking.guestEmail) ||
    guests.length > 0;

  const hasGuestIssues = missingFields.some((item) => item.field === 'guests');
  const isIdRegistrationComplete =
    (booking.numGuests > 0 &&
      validGuestCount === booking.numGuests &&
      !hasGuestIssues) ||
    booking.status === 'ready_for_reception' ||
    booking.status === 'completed';

  return {
    hasAnyIntakeData,
    isComplete: missingFields.length === 0 && validGuestCount === booking.numGuests,
    isIdRegistrationComplete,
    completedGuestCount: validGuestCount,
    requiredGuestCount: booking.numGuests,
    missingFields,
  };
}

/**
 * Computes the strict ordered chain of automatic state transitions resulting from
 * guest intake updates. Always respects the linear state machine:
 * pending_info -> partial_info -> ready_for_reception.
 * Never automatically transitions to `completed` (requires reception/ops completion).
 */
export function computeAutomaticTransitionPlan(
  currentStatus: BookingStatus,
  evaluation: IntakeEvaluation
): BookingStatus[] {
  if (currentStatus === 'completed' || currentStatus === 'ready_for_reception') {
    return [];
  }

  if (currentStatus === 'pending_info') {
    if (evaluation.isComplete) {
      return ['partial_info', 'ready_for_reception'];
    }
    if (evaluation.hasAnyIntakeData) {
      return ['partial_info'];
    }
    return [];
  }

  // currentStatus === 'partial_info'
  if (evaluation.isComplete) {
    return ['ready_for_reception'];
  }
  return [];
}

export function assertExplicitTransitionAllowed(params: {
  currentStatus: BookingStatus;
  targetStatus: BookingStatus;
  evaluation: IntakeEvaluation;
  isAdmin: boolean;
  receptionEmailSent: boolean;
}): void {
  const { currentStatus, targetStatus, evaluation, isAdmin, receptionEmailSent } = params;

  const allowedNext = ALLOWED_TRANSITIONS[currentStatus];
  if (!allowedNext.includes(targetStatus)) {
    throw new AppError(
      ERROR_CODES.INVALID_STATE_TRANSITION,
      `Transition from '${currentStatus}' to '${targetStatus}' is not allowed. Permitted next state(s): ${
        allowedNext.length > 0 ? allowedNext.join(', ') : 'none (terminal state)'
      }.`,
      422,
      {
        currentStatus,
        targetStatus,
        allowedNextStatuses: [...allowedNext],
      }
    );
  }

  if (targetStatus === 'partial_info') {
    if (!evaluation.hasAnyIntakeData) {
      throw new AppError(
        ERROR_CODES.INTAKE_INCOMPLETE,
        'Cannot transition to partial_info before at least one intake field or guest record is provided.',
        422,
        { missingFields: evaluation.missingFields }
      );
    }
    return;
  }

  if (targetStatus === 'ready_for_reception') {
    if (!evaluation.isComplete) {
      throw new AppError(
        ERROR_CODES.INTAKE_INCOMPLETE,
        'Booking cannot advance to ready_for_reception until all required intake fields and guest IDs are valid.',
        422,
        {
          completedGuestCount: evaluation.completedGuestCount,
          requiredGuestCount: evaluation.requiredGuestCount,
          missingFields: evaluation.missingFields,
        }
      );
    }
    return;
  }

  if (targetStatus === 'completed') {
    if (!isAdmin) {
      throw new AppError(
        ERROR_CODES.FORBIDDEN,
        'Only TruStay Operations staff can transition a booking to completed.',
        403
      );
    }
    if (!evaluation.isComplete) {
      throw new AppError(
        ERROR_CODES.INTAKE_INCOMPLETE,
        'Cannot complete booking while intake requirements are incomplete.',
        422,
        { missingFields: evaluation.missingFields }
      );
    }
    if (!receptionEmailSent) {
      throw new AppError(
        ERROR_CODES.INVALID_STATE_TRANSITION,
        'Reception email must be sent before marking booking as completed.',
        422,
        { requirement: 'receptionEmailSent' }
      );
    }
  }
}
