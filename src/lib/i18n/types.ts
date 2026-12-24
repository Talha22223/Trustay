import type { BookingStatus, Language } from '@/types/domain';

export interface LanguageOption {
  code: Language;
  shortLabel: string;
  englishName: string;
  nativeLabel: string;
  flag: string;
  dir: 'ltr' | 'rtl';
}

export interface QuickActionCopy {
  checkin: string;
  idRegistration: string;
  keyless: string;
  wifi: string;
  parking: string;
  facilities: string;
  houseRules: string;
  localTips: string;
  checkout: string;
  maintenance: string;
}

export interface TranslationDictionary {
  dir: 'ltr' | 'rtl';
  brandTagline: string;
  conciergeTitle: string;
  poweredBy: string;
  greetingHeadline: string;
  greetingBody: string;
  greetingFull: string;
  staffTakeoverBanner: string;
  composerPlaceholder: string;
  attachTooltip: string;
  sendLabel: string;
  uploading: string;
  sending: string;
  copied: string;
  copy: string;
  save: string;
  saving: string;
  saved: string;
  close: string;
  yes: string;
  no: string;
  openMaps: string;
  askConcierge: string;
  statusLabels: Record<BookingStatus, string>;
  actions: QuickActionCopy;
  stayMeta: {
    reservation: string;
    guestsRegistered: string;
    checkInFrom: string;
    checkOutBy: string;
    privateEncryptedNote: string;
  };
  idGate: {
    stepBadge: string;
    stepPill: string;
    lockedPill: string;
    title: string;
    description: string;
    ctaButton: string;
    modalLockedTitle: string;
    modalLockedBody: string;
    ocrVerifiedConfirmHint: string;
    unlockedBanner: string;
    lockedSuggestedPrompts: string[];
  };
  desktop: {
    portalTag: string;
    heroSubtitle: string;
    trustFooter: string;
    highlights: Array<{ title: string; subtitle: string }>;
    stayOverviewTitle: string;
    preArrivalProgress: string;
    completeRegistrationCta: string;
    conciergeOnlineLabel: string;
    suggestedQuestionsLabel: string;
    suggestedPrompts: string[];
  };
  verify: {
    title: string;
    subtitle: string;
    reservationCodeLabel: string;
    reservationCodePlaceholder: string;
    phoneLabel: string;
    phonePlaceholder: string;
    qrLinkLabel: string;
    qrLinkPlaceholder: string;
    orDivider: string;
    submitButton: string;
    verifyingButton: string;
  };
  modals: {
    checkin: {
      title: string;
      arrivalTimeLabel: string;
      arrivalHint: string;
      addressLabel: string;
      standardCheckin: string;
      stepsTitle: string;
      steps: string[];
    };
    idRegistration: {
      title: string;
      subtitle: string;
      emailLabel: string;
      emailPlaceholder: string;
      emailHint: string;
      arrivalLabel: string;
      parkingLabel: string;
      parkingNotesLabel: string;
      parkingNotesPlaceholder: string;
      saveIntakeButton: string;
      addGuestTitle: string;
      uploadLabel: string;
      uploadHint: string;
      fullNameLabel: string;
      docTypeLabel: string;
      passport: string;
      emiratesId: string;
      docNumberLabel: string;
      nationalityLabel: string;
      dobLabel: string;
      expiryLabel: string;
      submitGuestButton: string;
      registeredGuestsTitle: string;
      allGuestsRegistered: string;
      missingChecklistTitle: string;
      readyBanner: string;
    };
    keyless: {
      title: string;
      subtitle: string;
      iosButton: string;
      androidButton: string;
      bookingEmailLabel: string;
      noEmailYet: string;
      stepsTitle: string;
      steps: string[];
      troubleshootPrompt: string;
      troubleshootButton: string;
    };
    wifi: {
      title: string;
      networkLabel: string;
      passwordLabel: string;
      copySsid: string;
      copyPassword: string;
      helperNote: string;
    };
    parking: {
      title: string;
      assignedSlot: string;
      needParkingQuestion: string;
      bayLevelNotesLabel: string;
      bayLevelNotesPlaceholder: string;
      instructionsTitle: string;
      saveParkingButton: string;
    };
    facilities: {
      title: string;
      floorLabel: string;
      hoursLabel: string;
    };
    houseRules: {
      title: string;
      depositLabel: string;
      detCodeLabel: string;
    };
    localTips: {
      title: string;
      subtitle: string;
    };
    checkout: {
      title: string;
      checkoutByLabel: string;
      checklistTitle: string;
      checklistItems: string[];
    };
    maintenance: {
      title: string;
      subtitle: string;
      cardSubtitle: string;
      categoryLabel: string;
      priorityLabel: string;
      descriptionLabel: string;
      descriptionPlaceholder: string;
      photoLabel: string;
      photoHint: string;
      allowEntryLabel: string;
      contactNoteLabel: string;
      contactNotePlaceholder: string;
      submitButton: string;
      submittingButton: string;
      submittedSuccess: string;
      myRequestsTitle: string;
      emptyRequests: string;
      departmentRoutedHint: string;
      categories: {
        ac_cooling: string;
        plumbing: string;
        electrical: string;
        wifi_tv_appliances: string;
        keyless_lock: string;
        housekeeping: string;
        other: string;
      };
      priorities: {
        normal: string;
        high: string;
        urgent: string;
      };
      statuses: {
        open: string;
        in_progress: string;
        resolved: string;
      };
    };
  };
}
