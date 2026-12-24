import type { BookingStatus, Language } from '@/types/domain';

export interface LanguageOption {
  code: Language;
  shortLabel: string;
  nativeLabel: string;
  flag: string;
  dir: 'ltr' | 'rtl';
}

export const LANGUAGE_OPTIONS: readonly LanguageOption[] = [
  { code: 'en', shortLabel: 'EN', nativeLabel: 'English', flag: '🇬🇧', dir: 'ltr' },
  { code: 'ar', shortLabel: 'AR', nativeLabel: 'Arabic / العربية', flag: '🇦🇪', dir: 'rtl' },
  { code: 'fr', shortLabel: 'FR', nativeLabel: 'French / Français', flag: '🇫🇷', dir: 'ltr' },
  { code: 'hi', shortLabel: 'HI', nativeLabel: 'Hindi / हिन्दी', flag: '🇮🇳', dir: 'ltr' },
];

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

export const TRANSLATIONS: Record<Language, TranslationDictionary> = {
  en: {
    dir: 'ltr',
    brandTagline: 'VACATION HOME RENTALS',
    conciergeTitle: 'AI Guest Concierge',
    poweredBy: 'Powered by AL Bayan AI',
    greetingHeadline: 'Hello and welcome to TruStay!',
    greetingBody:
      "I'm your AI Guest Concierge. I'm here to help you with everything you need during your stay. How can I assist you today?",
    greetingFull:
      "Hello and welcome to TruStay! I'm your AI Guest Concierge. I'm here to help you with everything you need during your stay. How can I assist you today?",
    composerPlaceholder: 'Type your question...',
    attachTooltip: 'Attach JPG, PNG, or PDF',
    sendLabel: 'Send message',
    uploading: 'Uploading securely...',
    sending: 'Sending...',
    copied: 'Copied',
    copy: 'Copy',
    save: 'Save',
    saving: 'Saving...',
    saved: 'Saved',
    close: 'Close',
    yes: 'Yes',
    no: 'No',
    openMaps: 'Open in Google Maps',
    askConcierge: 'Ask Concierge',
    statusLabels: {
      pending_info: 'Pre-Arrival Pending',
      partial_info: 'In Progress',
      ready_for_reception: 'Ready for Reception',
      completed: 'Check-in Completed',
    },
    actions: {
      checkin: 'Check-in Information',
      idRegistration: 'ID (Registration)',
      keyless: 'Access to the Apartment (Keyless)',
      wifi: 'Wi-Fi & Connectivity',
      parking: 'Parking',
      facilities: 'Building Facilities (Pool, Gym, etc.)',
      houseRules: 'House Rules',
      localTips: 'Local Tips in Dubai',
      checkout: 'Check-out Instructions',
      maintenance: 'Maintenance Request',
    },
    stayMeta: {
      reservation: 'Reservation',
      guestsRegistered: 'Guests Registered',
      checkInFrom: 'Check-in from',
      checkOutBy: 'Check-out by',
      privateEncryptedNote:
        'IDs are stored in a private encrypted vault and served only via 15-minute signed links.',
    },
    idGate: {
      stepBadge: 'Step 1 · ID Registration Required',
      stepPill: 'Step 1',
      lockedPill: 'Locked',
      title: 'Complete ID Registration First to Unlock Apartment Details',
      description:
        'Please upload a valid Passport or Emirates ID for all staying guests first. Once your ID is received, your apartment address, check-in instructions, Keyless smart-lock access, Wi-Fi password, parking bay, and building details will unlock immediately.',
      ctaButton: 'Start ID Registration (Step 1)',
      modalLockedTitle: 'Apartment Details Locked Until ID Is Received',
      modalLockedBody:
        'ID registration must be completed as the very first step before property and apartment details are shared. Once your Passport or Emirates ID is received, this section unlocks automatically.',
      ocrVerifiedConfirmHint:
        'ID scan verified! Please review the pre-filled details below and tap "Register Guest ID" to confirm.',
      unlockedBanner:
        'ID received! All apartment details, Wi-Fi credentials, check-in directions, and Keyless access are now unlocked.',
      lockedSuggestedPrompts: [
        'Which ID documents are accepted for registration?',
        'How is my Passport or Emirates ID kept private?',
        'What apartment details unlock once my ID is received?',
      ],
    },
    desktop: {
      portalTag: 'Dubai Luxury Guest Portal',
      heroSubtitle:
        'Seamless pre-arrival check-in, Keyless apartment access, instant Wi-Fi, and 24/7 multilingual hospitality for your Dubai residence.',
      trustFooter:
        'Dubai DET Compliant · Private Encrypted ID Vault · 24/7 TruStay Hospitality',
      highlights: [
        {
          title: 'Fast ID & DET Check-in',
          subtitle: 'Encrypted passport scan & instant reception clearance',
        },
        {
          title: 'Keyless Smart Access',
          subtitle: 'ALMUHARK digital entry & 1-tap Wi-Fi connectivity',
        },
        {
          title: '24/7 Multilingual AI',
          subtitle: 'Instant Dubai concierge in EN, AR, FR & HI',
        },
      ],
      stayOverviewTitle: 'Pre-Arrival Readiness',
      preArrivalProgress: 'Check-in Checklist',
      completeRegistrationCta: 'Complete Check-in & ID',
      conciergeOnlineLabel: '24/7 Residence Concierge · Live',
      suggestedQuestionsLabel: 'Quick questions you can ask',
      suggestedPrompts: [
        'What is the Wi-Fi network and password?',
        'How do I activate the Keyless App?',
        'Best restaurants & landmarks near Business Bay?',
      ],
    },
    verify: {
      title: 'Access Your TruStay Stay',
      subtitle:
        'Scan your arrival QR code or verify using your reservation code and phone number.',
      reservationCodeLabel: 'Reservation Code',
      reservationCodePlaceholder: 'e.g. TS-2215-8841',
      phoneLabel: 'Phone Number on Booking',
      phonePlaceholder: '+971 50 123 4567',
      qrLinkLabel: 'Or Paste QR Magic Link',
      qrLinkPlaceholder: 'https://.../stay/TS-2215-8841?token=...',
      orDivider: 'OR',
      submitButton: 'Open AI Guest Concierge',
      verifyingButton: 'Verifying Reservation...',
    },
    modals: {
      checkin: {
        title: 'Check-in Information',
        arrivalTimeLabel: 'Estimated Arrival Time (24h)',
        arrivalHint: 'Helps Tower B reception prepare your building access smoothly.',
        addressLabel: 'Apartment Address',
        standardCheckin: 'Standard Check-in Time',
        stepsTitle: 'Arrival Steps',
        steps: [
          'Complete pre-arrival ID registration for every guest before reaching the building.',
          'Present your original Passport or Emirates ID at Damac Maison Prive Tower B reception.',
          'Proceed via Tower B elevators to Floor 22 and unlock using the ALMUHARK Keyless App.',
        ],
      },
      idRegistration: {
        title: 'ID Registration & Pre-Arrival Intake',
        subtitle: 'Required by Dubai DET (Holiday Homes) and building reception.',
        emailLabel: 'Personal Email for Keyless App',
        emailPlaceholder: 'you@example.com',
        emailHint:
          'Must be a personal email (Airbnb/Booking.com relay addresses cannot activate Keyless).',
        arrivalLabel: 'Estimated Arrival Time',
        parkingLabel: 'Do you require residential parking?',
        parkingNotesLabel: 'Vehicle & Parking Notes',
        parkingNotesPlaceholder: 'e.g. White SUV — Plate DXB A 12345',
        saveIntakeButton: 'Save Pre-Arrival Details',
        addGuestTitle: 'Register Guest Passport / Emirates ID',
        uploadLabel: 'Upload Passport or Emirates ID (JPG, PNG, PDF — max 10 MB)',
        uploadHint: 'Encrypted private storage only. Never publicly accessible.',
        fullNameLabel: 'Full Name (as on document)',
        docTypeLabel: 'Document Type',
        passport: 'Passport',
        emiratesId: 'Emirates ID',
        docNumberLabel: 'Document Number',
        nationalityLabel: 'Nationality',
        dobLabel: 'Date of Birth',
        expiryLabel: 'Document Expiry Date',
        submitGuestButton: 'Register Guest ID',
        registeredGuestsTitle: 'Registered Guests',
        allGuestsRegistered: 'All guests for this booking are registered.',
        missingChecklistTitle: 'Remaining Items for Reception Clearance',
        readyBanner:
          'All pre-arrival requirements are complete. Your booking is ready for Tower B reception!',
      },
      keyless: {
        title: 'Access to the Apartment (Keyless)',
        subtitle: 'Smart Bluetooth access via the ALMUHARK Keyless App.',
        iosButton: 'Download on App Store (iOS)',
        androidButton: 'Get it on Google Play',
        bookingEmailLabel: 'Your Registered Keyless Email',
        noEmailYet: 'Not registered yet — add your personal email in ID Registration.',
        stepsTitle: '4-Step Setup Guide',
        steps: [
          'Download the ALMUHARK Keyless App on iOS or Android.',
          'Create an account using the exact personal email registered on your booking.',
          'Enable Bluetooth on your phone when standing outside the apartment door.',
          'Tap Unlock in the Keyless App and turn the handle smoothly.',
        ],
        troubleshootPrompt:
          'I need help troubleshooting the Keyless App for my apartment door.',
        troubleshootButton: 'Troubleshoot Keyless with AI Concierge',
      },
      wifi: {
        title: 'Wi-Fi & Connectivity',
        networkLabel: 'Wi-Fi Network (SSID)',
        passwordLabel: 'Wi-Fi Password',
        copySsid: 'Copy Network Name',
        copyPassword: 'Copy Password',
        helperNote: 'High-speed fiber broadband dedicated to your apartment.',
      },
      parking: {
        title: 'Parking Reservation & Access',
        assignedSlot: 'Assigned Unit Parking',
        needParkingQuestion: 'Do you need the covered parking bay during your stay?',
        bayLevelNotesLabel: 'Bay / Level Confirmation & Vehicle Notes',
        bayLevelNotesPlaceholder: 'e.g. Confirming Podium P3 Bay B-215, Plate DXB A 12345',
        instructionsTitle: 'Parking Instructions',
        saveParkingButton: 'Save Parking Preference',
      },
      facilities: {
        title: 'Building Facilities',
        floorLabel: 'Location',
        hoursLabel: 'Hours',
      },
      houseRules: {
        title: 'House Rules & Compliance',
        depositLabel: 'Refundable Security Deposit',
        detCodeLabel: 'Dubai DET Unit Permit Code',
      },
      localTips: {
        title: 'Local Tips in Dubai',
        subtitle: 'Curated around Marasi Drive & Business Bay.',
      },
      checkout: {
        title: 'Check-out Instructions',
        checkoutByLabel: 'Check-out By',
        checklistTitle: 'Quick Departure Checklist',
        checklistItems: [
          'Switch off A/C units, lights, and kitchen appliances',
          'Close and latch balcony door and windows',
          'Check safe, closets, and chargers for personal items',
          'Confirm main door locks via ALMUHARK Keyless',
        ],
      },
      maintenance: {
        title: 'Maintenance Request',
        subtitle: 'Report an issue directly to the TruStay Maintenance Department.',
        cardSubtitle: 'Report an apartment issue to our Maintenance Department',
        categoryLabel: 'Issue Category',
        priorityLabel: 'Urgency Level',
        descriptionLabel: 'Describe the Issue',
        descriptionPlaceholder:
          'e.g. Living room A/C is not cooling properly, or bathroom sink is draining slowly...',
        photoLabel: 'Attach Photo (Optional — JPG, PNG, PDF)',
        photoHint: 'Helps our technician bring the right tools on the first visit.',
        allowEntryLabel: 'Allow maintenance technician to enter if I am away',
        contactNoteLabel: 'Preferred Visit Time / Note (Optional)',
        contactNotePlaceholder: 'e.g. Available between 14:00 and 18:00, please message first',
        submitButton: 'Send to Maintenance Department',
        submittingButton: 'Submitting Request...',
        submittedSuccess:
          'Maintenance request submitted and routed directly to our Maintenance Department.',
        myRequestsTitle: 'Your Maintenance Requests',
        emptyRequests: 'No maintenance requests reported for this stay.',
        departmentRoutedHint: 'Routed to TruStay Maintenance Dept',
        categories: {
          ac_cooling: 'A/C & Cooling',
          plumbing: 'Plumbing & Water',
          electrical: 'Electrical & Lighting',
          wifi_tv_appliances: 'Wi-Fi, TV & Appliances',
          keyless_lock: 'Door Lock & Keyless',
          housekeeping: 'Housekeeping & Cleanliness',
          other: 'Other Maintenance',
        },
        priorities: {
          normal: 'Normal',
          high: 'High',
          urgent: 'Urgent',
        },
        statuses: {
          open: 'Open',
          in_progress: 'In Progress',
          resolved: 'Resolved',
        },
      },
    },
  },

  ar: {
    dir: 'rtl',
    brandTagline: 'تأجير بيوت العطلات',
    conciergeTitle: 'المساعد الذكي للضيوف',
    poweredBy: 'بدعم من AL Bayan AI',
    greetingHeadline: 'مرحباً بك في TruStay!',
    greetingBody:
      'أنا المساعد الذكي لضيوفك (AI Guest Concierge). أنا هنا لمساعدتك في كل ما تحتاجه خلال إقامتك. كيف يمكنني مساعدتك اليوم؟',
    greetingFull:
      'مرحباً بك في TruStay! أنا المساعد الذكي لضيوفك (AI Guest Concierge). أنا هنا لمساعدتك في كل ما تحتاجه خلال إقامتك. كيف يمكنني مساعدتك اليوم؟',
    composerPlaceholder: 'اكتب سؤالك هنا...',
    attachTooltip: 'إرفاق صورة JPG أو PNG أو ملف PDF',
    sendLabel: 'إرسال الرسالة',
    uploading: 'جارٍ الرفع بأمان...',
    sending: 'جارٍ الإرسال...',
    copied: 'تم النسخ',
    copy: 'نسخ',
    save: 'حفظ',
    saving: 'جارٍ الحفظ...',
    saved: 'تم الحفظ',
    close: 'إغلاق',
    yes: 'نعم',
    no: 'لا',
    openMaps: 'فتح في خرائط Google',
    askConcierge: 'اسأل المساعد الذكي',
    statusLabels: {
      pending_info: 'بانتظار بيانات ما قبل الوصول',
      partial_info: 'جارٍ استكمال البيانات',
      ready_for_reception: 'جاهز لاستقبال المبنى',
      completed: 'اكتمل تسجيل الوصول',
    },
    actions: {
      checkin: 'معلومات تسجيل الوصول',
      idRegistration: 'تسجيل الهوية',
      keyless: 'الدخول الذكي (Keyless)',
      wifi: 'الواي فاي والاتصال',
      parking: 'مواقف السيارات',
      facilities: 'مرافق المبنى (المسبح، النادي)',
      houseRules: 'قوانين المنزل',
      localTips: 'نصائح محلية في دبي',
      checkout: 'تعليمات المغادرة',
      maintenance: 'طلب صيانة',
    },
    stayMeta: {
      reservation: 'رقم الحجز',
      guestsRegistered: 'الضيوف المسجلون',
      checkInFrom: 'الوصول من',
      checkOutBy: 'المغادرة حتى',
      privateEncryptedNote:
        'تُحفظ وثائق الهوية في مخزن خاص ومشفّر ولا تُعرض إلا عبر روابط موقّتة لمدة 15 دقيقة.',
    },
    idGate: {
      stepBadge: 'الخطوة 1 · تسجيل الهوية مطلوب أولاً',
      stepPill: 'خطوة 1',
      lockedPill: 'مقفل',
      title: 'أكمل تسجيل الهوية أولاً لفتح تفاصيل الشقة',
      description:
        'يرجى رفع جواز السفر أو الهوية الإماراتية لجميع الضيوف المقيمين كخطوة أولى. بمجرد استلام الهوية، ستُفتح لك فوراً جميع تفاصيل الشقة والعنوان وتعليمات الدخول الذكي (Keyless) وكلمة مرور الواي فاي والمواقف ومرافق المبنى.',
      ctaButton: 'ابدأ تسجيل الهوية (الخطوة 1)',
      modalLockedTitle: 'تفاصيل الشقة مقفلة حتى استلام الهوية',
      modalLockedBody:
        'يجب إتمام تسجيل الهوية كخطوة أولى قبل مشاركة تفاصيل العقار والشقة. بمجرد استلام جواز السفر أو الهوية الإماراتية، سيُفتح هذا القسم تلقائياً.',
      ocrVerifiedConfirmHint:
        'تم التحقق من صورة الهوية! يرجى مراجعة البيانات المعبأة أدناه والضغط على "تسجيل هوية الضيف" للتأكيد.',
      unlockedBanner:
        'تم استلام الهوية! جميع تفاصيل الشقة والواي فاي وتعليمات الوصول وتطبيق Keyless مفتوحة الآن.',
      lockedSuggestedPrompts: [
        'ما هي وثائق الهوية المقبولة للتسجيل؟',
        'كيف يتم تأمين وتشفير صورة جواز السفر أو الهوية؟',
        'ما هي تفاصيل الشقة التي ستُفتح بعد استلام الهوية؟',
      ],
    },
    desktop: {
      portalTag: 'بوابة ضيوف دبي الفاخرة',
      heroSubtitle:
        'تسجيل وصول سلس قبل السفر، دخول ذكي بدون مفتاح، واي فاي فوري، وضيافة ذكية متعددة اللغات على مدار الساعة طوال إقامتك في دبي.',
      trustFooter:
        'متوافق مع دائرة الاقتصاد والسياحة بدبي · مخزن هويات مشفّر · ضيافة TruStay على مدار الساعة',
      highlights: [
        {
          title: 'تسجيل هوية سريع ومعتمد',
          subtitle: 'مسح مشفّر لجواز السفر وإشعار فوري للاستقبال',
        },
        {
          title: 'دخول ذكي بدون مفتاح',
          subtitle: 'تطبيق ALMUHARK Keyless ونسخ فوري للواي فاي',
        },
        {
          title: 'مساعد ذكي 24/7',
          subtitle: 'دعم فوري بالعربية والإنجليزية والفرنسية والهندية',
        },
      ],
      stayOverviewTitle: 'جاهزية تسجيل الوصول',
      preArrivalProgress: 'قائمة ما قبل الوصول',
      completeRegistrationCta: 'إكمال التسجيل والهوية',
      conciergeOnlineLabel: 'مساعد الإقامة الذكي · متصل الآن',
      suggestedQuestionsLabel: 'أسئلة سريعة يمكنك طرحها',
      suggestedPrompts: [
        'ما هو اسم شبكة الواي فاي وكلمة المرور؟',
        'كيف أفعّل تطبيق Keyless للدخول؟',
        'أفضل المطاعم والمعالم القريبة من الخليج التجاري؟',
      ],
    },
    verify: {
      title: 'الوصول إلى حجزك في TruStay',
      subtitle:
        'امسح رمز الاستجابة السريعة QR أو تحقق باستخدام رقم الحجز ورقم الهاتف المسجل.',
      reservationCodeLabel: 'رقم الحجز',
      reservationCodePlaceholder: 'مثال: TS-2215-8841',
      phoneLabel: 'رقم الهاتف المسجل في الحجز',
      phonePlaceholder: '+971 50 123 4567',
      qrLinkLabel: 'أو الصق رابط رمز QR',
      qrLinkPlaceholder: 'https://.../stay/TS-2215-8841?token=...',
      orDivider: 'أو',
      submitButton: 'فتح المساعد الذكي للضيوف',
      verifyingButton: 'جارٍ التحقق من الحجز...',
    },
    modals: {
      checkin: {
        title: 'معلومات تسجيل الوصول',
        arrivalTimeLabel: 'وقت الوصول المتوقع (نظام 24 ساعة)',
        arrivalHint: 'يساعد استقبال البرج على تجهيز دخولك بكل سلاسة.',
        addressLabel: 'عنوان الشقة',
        standardCheckin: 'وقت تسجيل الوصول المعتاد',
        stepsTitle: 'خطوات الوصول',
        steps: [
          'أكمل تسجيل الهوية لجميع الضيوف قبل الوصول إلى المبنى.',
          'أبرز أصل جواز السفر أو الهوية الإماراتية لدى استقبال داماك ميزون بريفيه برج B.',
          'اصعد عبر مصاعد برج B إلى الطابق 22 وافتح الباب عبر تطبيق Keyless.',
        ],
      },
      idRegistration: {
        title: 'تسجيل الهوية وبيانات ما قبل الوصول',
        subtitle: 'مطلوب وفق لوائح دائرة الاقتصاد والسياحة بدبي (DET) واستقبال المبنى.',
        emailLabel: 'البريد الشخصي لتطبيق Keyless',
        emailPlaceholder: 'you@example.com',
        emailHint:
          'يجب استخدام بريد إلكتروني شخصي (عناوين التحويل المؤقتة لـ Airbnb/Booking لا تفعل Keyless).',
        arrivalLabel: 'وقت الوصول المتوقع',
        parkingLabel: 'هل تحتاج إلى موقف سيارة؟',
        parkingNotesLabel: 'ملاحظات المركبة والموقف',
        parkingNotesPlaceholder: 'مثال: سيارة SUV بيضاء — لوحة دبي',
        saveIntakeButton: 'حفظ بيانات ما قبل الوصول',
        addGuestTitle: 'تسجيل جواز السفر أو الهوية الإماراتية للضيف',
        uploadLabel: 'رفع صورة الجواز أو الهوية (JPG, PNG, PDF — حد أقصى 10 ميجابايت)',
        uploadHint: 'تخزين خاص ومشفّر بالكامل دون أي وصول عام.',
        fullNameLabel: 'الاسم الكامل (كما في الوثيقة)',
        docTypeLabel: 'نوع الوثيقة',
        passport: 'جواز سفر',
        emiratesId: 'الهوية الإماراتية',
        docNumberLabel: 'رقم الوثيقة',
        nationalityLabel: 'الجنسية',
        dobLabel: 'تاريخ الميلاد',
        expiryLabel: 'تاريخ انتهاء الوثيقة',
        submitGuestButton: 'تسجيل هوية الضيف',
        registeredGuestsTitle: 'الضيوف المسجلون',
        allGuestsRegistered: 'تم تسجيل جميع الضيوف لهذا الحجز.',
        missingChecklistTitle: 'المتطلبات المتبقية لاعتماد الاستقبال',
        readyBanner:
          'اكتملت جميع متطلبات ما قبل الوصول. حجزك جاهز لإشعار استقبال البرج!',
      },
      keyless: {
        title: 'الدخول الذكي للشقة (Keyless)',
        subtitle: 'فتح ذكي عبر البلوتوث من خلال تطبيق ALMUHARK Keyless.',
        iosButton: 'تحميل من App Store (iOS)',
        androidButton: 'تحميل من Google Play',
        bookingEmailLabel: 'بريدك المسجل في Keyless',
        noEmailYet: 'غير مسجل بعد — أضف بريدك الشخصي في بطاقة تسجيل الهوية.',
        stepsTitle: 'دليل الإعداد في 4 خطوات',
        steps: [
          'حمّل تطبيق ALMUHARK Keyless على هاتفك.',
          'أنشئ حساباً باستخدام نفس البريد الشخصي المسجل في الحجز.',
          'فعّل البلوتوث عند الوقوف أمام باب الشقة.',
          'اضغط Unlock داخل تطبيق Keyless وافتح المقبض.',
        ],
        troubleshootPrompt: 'أحتاج مساعدة لحل مشكلة في تطبيق Keyless لفتح باب الشقة.',
        troubleshootButton: 'حل مشاكل Keyless مع المساعد الذكي',
      },
      wifi: {
        title: 'الواي فاي والاتصال',
        networkLabel: 'اسم الشبكة (SSID)',
        passwordLabel: 'كلمة المرور',
        copySsid: 'نسخ اسم الشبكة',
        copyPassword: 'نسخ كلمة المرور',
        helperNote: 'إنترنت ألياف ضوئية فائق السرعة مخصص لشقتك.',
      },
      parking: {
        title: 'حجز وتعليمات مواقف السيارات',
        assignedSlot: 'الموقف المخصص للوحدة',
        needParkingQuestion: 'هل تحتاج إلى الموقف المخصص خلال إقامتك؟',
        bayLevelNotesLabel: 'ملاحظات الطابق / رقم الموقف والمركبة',
        bayLevelNotesPlaceholder: 'مثال: تأكيد P3 موقف B-215، رقم اللوحة',
        instructionsTitle: 'تعليمات الدخول للموقف',
        saveParkingButton: 'حفظ تفضيل الموقف',
      },
      facilities: {
        title: 'مرافق المبنى',
        floorLabel: 'الموقع',
        hoursLabel: 'ساعات العمل',
      },
      houseRules: {
        title: 'قوانين المنزل والامتثال',
        depositLabel: 'مبلغ التأمين المسترد',
        detCodeLabel: 'رمز تصريح DET للوحدة',
      },
      localTips: {
        title: 'نصائح محلية في دبي',
        subtitle: 'توصيات مختارة حول شارع مراسي والخليج التجاري.',
      },
      checkout: {
        title: 'تعليمات تسجيل المغادرة',
        checkoutByLabel: 'المغادرة قبل الساعة',
        checklistTitle: 'قائمة سريعة قبل المغادرة',
        checklistItems: [
          'إطفاء أجهزة التكييف والإضاءة والأجهزة الكهربائية',
          'إغلاق باب الشرفة والنوافذ بإحكام',
          'التأكد من الخزنة والخزائن والشواحن لعدم نسيان المقتنيات',
          'التأكد من إقفال الباب الرئيسي عبر تطبيق Keyless',
        ],
      },
      maintenance: {
        title: 'طلب صيانة',
        subtitle: 'أبلغ قسم الصيانة المختص في TruStay مباشرةً بأي مشكلة في الشقة.',
        cardSubtitle: 'أبلغ قسم الصيانة المختص بأي عطل في الشقة',
        categoryLabel: 'نوع المشكلة',
        priorityLabel: 'مستوى الأهمية',
        descriptionLabel: 'وصف المشكلة',
        descriptionPlaceholder:
          'مثال: التكييف في غرفة المعيشة لا يبرد جيداً، أو يوجد عطل في الإضاءة...',
        photoLabel: 'إرفاق صورة (اختياري — JPG, PNG, PDF)',
        photoHint: 'تساعد الفني على إحضار الأدوات المناسبة في الزيارة الأولى.',
        allowEntryLabel: 'السماح لفني الصيانة بالدخول في حال عدم تواجدي',
        contactNoteLabel: 'الوقت المناسب للزيارة / ملاحظات (اختياري)',
        contactNotePlaceholder: 'مثال: متواجد بين 14:00 و 18:00، يرجى التواصل قبل الزيارة',
        submitButton: 'إرسال إلى قسم الصيانة',
        submittingButton: 'جارٍ إرسال الطلب...',
        submittedSuccess: 'تم تسجيل طلب الصيانة وإرساله مباشرةً إلى قسم الصيانة المختص.',
        myRequestsTitle: 'طلبات الصيانة الخاصة بك',
        emptyRequests: 'لم يتم تسجيل أي طلبات صيانة لهذه الإقامة.',
        departmentRoutedHint: 'تم التوجيه إلى قسم الصيانة',
        categories: {
          ac_cooling: 'التكييف والتبريد',
          plumbing: 'السباكة والمياه',
          electrical: 'الكهرباء والإضاءة',
          wifi_tv_appliances: 'الواي فاي والتلفاز والأجهزة',
          keyless_lock: 'القفل الذكي (Keyless)',
          housekeeping: 'النظافة والترتيب',
          other: 'أخرى',
        },
        priorities: {
          normal: 'عادي',
          high: 'مرتفع',
          urgent: 'عاجل',
        },
        statuses: {
          open: 'مفتوح',
          in_progress: 'قيد المعالجة',
          resolved: 'تم الحل',
        },
      },
    },
  },

  fr: {
    dir: 'ltr',
    brandTagline: 'LOCATIONS DE VACANCES',
    conciergeTitle: 'Concierge IA Voyageurs',
    poweredBy: 'Propulsé par AL Bayan AI',
    greetingHeadline: 'Bonjour et bienvenue chez TruStay !',
    greetingBody:
      "Je suis votre Concierge IA. Je suis là pour vous aider pour tout ce dont vous avez besoin durant votre séjour. Comment puis-je vous aider aujourd'hui ?",
    greetingFull:
      "Bonjour et bienvenue chez TruStay ! Je suis votre Concierge IA. Je suis là pour vous aider pour tout ce dont vous avez besoin durant votre séjour. Comment puis-je vous aider aujourd'hui ?",
    composerPlaceholder: 'Tapez votre question...',
    attachTooltip: 'Joindre JPG, PNG ou PDF',
    sendLabel: 'Envoyer le message',
    uploading: 'Téléversement sécurisé...',
    sending: 'Envoi...',
    copied: 'Copié',
    copy: 'Copier',
    save: 'Enregistrer',
    saving: 'Enregistrement...',
    saved: 'Enregistré',
    close: 'Fermer',
    yes: 'Oui',
    no: 'Non',
    openMaps: 'Ouvrir dans Google Maps',
    askConcierge: 'Demander au Concierge',
    statusLabels: {
      pending_info: 'Enregistrement en attente',
      partial_info: 'En cours',
      ready_for_reception: 'Prêt pour la réception',
      completed: 'Arrivée finalisée',
    },
    actions: {
      checkin: "Infos d'arrivée",
      idRegistration: "Pièce d'identité",
      keyless: 'Accès Appartement (Keyless)',
      wifi: 'Wi-Fi & Connectivité',
      parking: 'Parking',
      facilities: "Équipements (Piscine, Gym)",
      houseRules: 'Règlement intérieur',
      localTips: 'Conseils à Dubaï',
      checkout: 'Instructions de départ',
      maintenance: 'Demande de maintenance',
    },
    stayMeta: {
      reservation: 'Réservation',
      guestsRegistered: 'Voyageurs enregistrés',
      checkInFrom: 'Arrivée dès',
      checkOutBy: 'Départ avant',
      privateEncryptedNote:
        'Vos documents sont stockés dans un coffre privé chiffré et accessibles uniquement par liens signés de 15 min.',
    },
    idGate: {
      stepBadge: "Étape 1 · Pièce d'identité requise",
      stepPill: 'Étape 1',
      lockedPill: 'Verrouillé',
      title: "Complétez l'enregistrement ID pour débloquer les détails de l'appartement",
      description:
        "Veuillez d'abord téléverser le Passeport ou l'Emirates ID de tous les voyageurs. Dès réception de votre pièce d'identité, l'adresse exacte, les instructions d'arrivée, l'accès Keyless, le mot de passe Wi-Fi, le parking et les équipements seront débloqués immédiatement.",
      ctaButton: "Commencer l'enregistrement ID (Étape 1)",
      modalLockedTitle: "Détails de l'appartement verrouillés avant réception de l'ID",
      modalLockedBody:
        "L'enregistrement d'identité est la toute première étape obligatoire avant l'accès aux informations de la propriété. Dès réception de votre Passeport ou Emirates ID, cette section se débloque automatiquement.",
      ocrVerifiedConfirmHint:
        'Document vérifié ! Veuillez relire les champs pré-remplis ci-dessous puis appuyer sur « Enregistrer le voyageur ».',
      unlockedBanner:
        "Pièce d'identité reçue ! Tous les détails de l'appartement, le Wi-Fi, l'arrivée et l'accès Keyless sont désormais débloqués.",
      lockedSuggestedPrompts: [
        "Quelles pièces d'identité sont acceptées ?",
        'Comment mon Passeport / Emirates ID est-il protégé ?',
        "Quelles informations sont débloquées après l'envoi de l'ID ?",
      ],
    },
    desktop: {
      portalTag: 'Portail Invité Luxe · Dubaï',
      heroSubtitle:
        'Enregistrement simplifié avant arrivée, accès sans clé Keyless, Wi-Fi instantané et conciergerie multilingue 24h/24 pour votre résidence à Dubaï.',
      trustFooter:
        'Conforme Dubaï DET · Coffre ID chiffré · Hospitalité TruStay 24h/24',
      highlights: [
        {
          title: 'Enregistrement ID & DET',
          subtitle: 'Scan chiffré du passeport et validation réception',
        },
        {
          title: 'Accès Sans Clé Keyless',
          subtitle: 'Entrée digitale ALMUHARK et Wi-Fi en 1 clic',
        },
        {
          title: 'Concierge IA 24h/24',
          subtitle: 'Assistance immédiate en EN, AR, FR et HI',
        },
      ],
      stayOverviewTitle: 'Préparation du séjour',
      preArrivalProgress: 'Checklist avant arrivée',
      completeRegistrationCta: "Compléter l'enregistrement ID",
      conciergeOnlineLabel: 'Concierge Résidence 24/7 · En ligne',
      suggestedQuestionsLabel: 'Questions fréquentes à poser',
      suggestedPrompts: [
        'Quel est le réseau et mot de passe Wi-Fi ?',
        "Comment activer l'application Keyless ?",
        'Meilleurs restaurants près de Business Bay ?',
      ],
    },
    verify: {
      title: 'Accéder à votre séjour TruStay',
      subtitle:
        'Scannez votre QR code ou vérifiez votre réservation avec votre code et numéro de téléphone.',
      reservationCodeLabel: 'Code de réservation',
      reservationCodePlaceholder: 'ex. TS-2215-8841',
      phoneLabel: 'Téléphone de réservation',
      phonePlaceholder: '+971 50 123 4567',
      qrLinkLabel: 'Ou collez le lien QR magique',
      qrLinkPlaceholder: 'https://.../stay/TS-2215-8841?token=...',
      orDivider: 'OU',
      submitButton: 'Ouvrir le Concierge IA',
      verifyingButton: 'Vérification en cours...',
    },
    modals: {
      checkin: {
        title: "Informations d'arrivée",
        arrivalTimeLabel: "Heure d'arrivée estimée (24h)",
        arrivalHint: "Permet à la réception de la Tour B de préparer votre accueil.",
        addressLabel: "Adresse de l'appartement",
        standardCheckin: "Heure d'arrivée standard",
        stepsTitle: "Étapes d'arrivée",
        steps: [
          "Complétez l'enregistrement d'identité de chaque voyageur avant votre arrivée.",
          "Présentez votre Passeport ou Emirates ID original à la réception de la Tour B.",
          "Montez au 22e étage et déverrouillez la porte avec l'application Keyless.",
        ],
      },
      idRegistration: {
        title: "Enregistrement d'identité & Pré-arrivée",
        subtitle: 'Obligatoire selon le DET de Dubaï et la réception de la résidence.',
        emailLabel: "E-mail personnel pour l'app Keyless",
        emailPlaceholder: 'vous@exemple.com',
        emailHint:
          "Utilisez un e-mail personnel (les relais Airbnb/Booking ne peuvent pas activer Keyless).",
        arrivalLabel: "Heure d'arrivée estimée",
        parkingLabel: 'Avez-vous besoin du parking résidentiel ?',
        parkingNotesLabel: 'Notes véhicule et stationnement',
        parkingNotesPlaceholder: 'ex. SUV blanc — Plaque DXB A 12345',
        saveIntakeButton: 'Enregistrer les informations',
        addGuestTitle: 'Ajouter un Passeport / Emirates ID',
        uploadLabel: 'Téléverser Passeport ou Emirates ID (JPG, PNG, PDF — 10 Mo max)',
        uploadHint: 'Stockage privé chiffré uniquement.',
        fullNameLabel: 'Nom complet (selon le document)',
        docTypeLabel: 'Type de document',
        passport: 'Passeport',
        emiratesId: 'Emirates ID',
        docNumberLabel: 'Numéro du document',
        nationalityLabel: 'Nationalité',
        dobLabel: 'Date de naissance',
        expiryLabel: "Date d'expiration",
        submitGuestButton: 'Enregistrer le voyageur',
        registeredGuestsTitle: 'Voyageurs enregistrés',
        allGuestsRegistered: 'Tous les voyageurs de cette réservation sont enregistrés.',
        missingChecklistTitle: 'Éléments restants pour la réception',
        readyBanner:
          'Toutes les informations de pré-arrivée sont complètes. Votre dossier est prêt pour la réception !',
      },
      keyless: {
        title: "Accès à l'appartement (Keyless)",
        subtitle: "Accès Bluetooth intelligent via l'application ALMUHARK Keyless.",
        iosButton: "Télécharger sur l'App Store",
        androidButton: 'Disponible sur Google Play',
        bookingEmailLabel: 'Votre e-mail Keyless enregistré',
        noEmailYet: "Non renseigné — ajoutez votre e-mail dans Pièce d'identité.",
        stepsTitle: 'Guide en 4 étapes',
        steps: [
          "Téléchargez l'application ALMUHARK Keyless sur iOS ou Android.",
          "Créez votre compte avec l'e-mail exact enregistré sur la réservation.",
          "Activez le Bluetooth devant la porte de l'appartement.",
          'Appuyez sur Unlock dans Keyless puis ouvrez la poignée.',
        ],
        troubleshootPrompt:
          "J'ai besoin d'aide pour dépanner l'application Keyless sur la porte.",
        troubleshootButton: 'Dépanner Keyless avec le Concierge IA',
      },
      wifi: {
        title: 'Wi-Fi & Connectivité',
        networkLabel: 'Réseau Wi-Fi (SSID)',
        passwordLabel: 'Mot de passe Wi-Fi',
        copySsid: 'Copier le réseau',
        copyPassword: 'Copier le mot de passe',
        helperNote: 'Fibre haut débit dédiée à votre appartement.',
      },
      parking: {
        title: 'Parking & Accès Véhicule',
        assignedSlot: 'Place attribuée',
        needParkingQuestion: 'Souhaitez-vous utiliser la place de parking couverte ?',
        bayLevelNotesLabel: 'Confirmation niveau / place & véhicule',
        bayLevelNotesPlaceholder: 'ex. Podium P3 Place B-215, Plaque DXB',
        instructionsTitle: 'Instructions de stationnement',
        saveParkingButton: 'Enregistrer le parking',
      },
      facilities: {
        title: "Équipements de l'immeuble",
        floorLabel: 'Étage',
        hoursLabel: 'Horaires',
      },
      houseRules: {
        title: 'Règlement intérieur',
        depositLabel: 'Dépôt de garantie remboursable',
        detCodeLabel: 'Code permis Dubaï DET',
      },
      localTips: {
        title: 'Conseils locaux à Dubaï',
        subtitle: 'Sélection autour de Marasi Drive & Business Bay.',
      },
      checkout: {
        title: 'Instructions de départ',
        checkoutByLabel: 'Départ avant',
        checklistTitle: 'Liste rapide avant de partir',
        checklistItems: [
          'Éteindre la climatisation, les lumières et les appareils',
          'Fermer la porte du balcon et les fenêtres',
          'Vérifier coffre-fort, placards et chargeurs',
          'Vérifier le verrouillage Keyless de la porte principale',
        ],
      },
      maintenance: {
        title: 'Demande de maintenance',
        subtitle: 'Signalez un problème directement au service de maintenance TruStay.',
        cardSubtitle: 'Signaler un problème au service de maintenance',
        categoryLabel: 'Catégorie du problème',
        priorityLabel: 'Niveau de priorité',
        descriptionLabel: 'Décrivez le problème',
        descriptionPlaceholder:
          'ex. La climatisation du salon ne refroidit pas suffisamment, ou lampe défectueuse...',
        photoLabel: 'Joindre une photo (Optionnel — JPG, PNG, PDF)',
        photoHint: 'Aide le technicien à préparer le matériel adapté.',
        allowEntryLabel: 'Autoriser le technicien à entrer en mon absence',
        contactNoteLabel: 'Créneau souhaité / Note (Optionnel)',
        contactNotePlaceholder: 'ex. Disponible entre 14h00 et 18h00',
        submitButton: 'Envoyer au service de maintenance',
        submittingButton: 'Envoi en cours...',
        submittedSuccess:
          'Votre demande a été transmise directement au service de maintenance.',
        myRequestsTitle: 'Vos demandes de maintenance',
        emptyRequests: 'Aucune demande de maintenance enregistrée.',
        departmentRoutedHint: 'Transmis au service Maintenance',
        categories: {
          ac_cooling: 'Climatisation',
          plumbing: 'Plomberie & Eau',
          electrical: 'Électricité & Éclairage',
          wifi_tv_appliances: 'Wi-Fi, TV & Appareils',
          keyless_lock: 'Serrure & Keyless',
          housekeeping: 'Ménage & Propreté',
          other: 'Autre',
        },
        priorities: {
          normal: 'Normale',
          high: 'Élevée',
          urgent: 'Urgente',
        },
        statuses: {
          open: 'Ouvert',
          in_progress: 'En cours',
          resolved: 'Résolu',
        },
      },
    },
  },

  hi: {
    dir: 'ltr',
    brandTagline: 'वेकेशन होम रेंटल्स',
    conciergeTitle: 'AI Guest Concierge',
    poweredBy: 'AL Bayan AI द्वारा संचालित',
    greetingHeadline: 'TruStay में आपका स्वागत है!',
    greetingBody:
      'मैं आपका AI Guest Concierge हूँ। मैं आपके प्रवास के दौरान आपकी हर ज़रूरत में मदद करने के लिए यहाँ हूँ। आज मैं आपकी कैसे सहायता कर सकता हूँ?',
    greetingFull:
      'TruStay में आपका स्वागत है! मैं आपका AI Guest Concierge हूँ। मैं आपके प्रवास के दौरान आपकी हर ज़रूरत में मदद करने के लिए यहाँ हूँ। आज मैं आपकी कैसे सहायता कर सकता हूँ?',
    composerPlaceholder: 'अपना प्रश्न लिखें...',
    attachTooltip: 'JPG, PNG या PDF संलग्न करें',
    sendLabel: 'संदेश भेजें',
    uploading: 'सुरक्षित अपलोड हो रहा है...',
    sending: 'भेजा जा रहा है...',
    copied: 'कॉपी हो गया',
    copy: 'कॉपी करें',
    save: 'सहेजें',
    saving: 'सहेजा जा रहा है...',
    saved: 'सहेजा गया',
    close: 'बंद करें',
    yes: 'हाँ',
    no: 'नहीं',
    openMaps: 'Google Maps में खोलें',
    askConcierge: 'Concierge से पूछें',
    statusLabels: {
      pending_info: 'प्री-अराइवल लंबित',
      partial_info: 'प्रगति पर',
      ready_for_reception: 'रिसेप्शन के लिए तैयार',
      completed: 'चेक-इन पूर्ण',
    },
    actions: {
      checkin: 'चेक-इन जानकारी',
      idRegistration: 'ID पंजीकरण',
      keyless: 'अपार्टमेंट एक्सेस (Keyless)',
      wifi: 'Wi-Fi और कनेक्टिविटी',
      parking: 'पार्किंग',
      facilities: 'बिल्डिंग सुविधाएं (पूल, जिम)',
      houseRules: 'हाउस नियम',
      localTips: 'दुबई स्थानीय सुझाव',
      checkout: 'चेक-आउट निर्देश',
      maintenance: 'मेंटेनेंस अनुरोध',
    },
    stayMeta: {
      reservation: 'बुकिंग कोड',
      guestsRegistered: 'पंजीकृत अतिथि',
      checkInFrom: 'चेक-इन समय',
      checkOutBy: 'चेक-आउट समय',
      privateEncryptedNote:
        'ID दस्तावेज़ एक निजी एन्क्रिप्टेड स्टोरेज में सुरक्षित हैं और केवल 15-मिनट के साइन लिंक से उपलब्ध हैं।',
    },
    idGate: {
      stepBadge: 'चरण 1 · ID पंजीकरण अनिवार्य',
      stepPill: 'चरण 1',
      lockedPill: 'लॉक',
      title: 'अपार्टमेंट विवरण अनलॉक करने के लिए पहले ID पंजीकरण पूरा करें',
      description:
        'कृपया सबसे पहले सभी ठहरने वाले अतिथियों का वैध पासपोर्ट या Emirates ID अपलोड करें। आपकी ID प्राप्त होते ही अपार्टमेंट का पता, चेक-इन निर्देश, Keyless स्मार्ट एक्सेस, Wi-Fi पासवर्ड, पार्किंग और बिल्डिंग विवरण तुरंत अनलॉक हो जाएंगे।',
      ctaButton: 'ID पंजीकरण शुरू करें (चरण 1)',
      modalLockedTitle: 'ID प्राप्त होने तक अपार्टमेंट विवरण लॉक हैं',
      modalLockedBody:
        'प्रॉपर्टी और अपार्टमेंट की जानकारी साझा करने से पहले सबसे पहला कदम ID पंजीकरण पूरा करना है। आपका पासपोर्ट या Emirates ID प्राप्त होते ही यह अनुभाग स्वतः खुल जाएगा।',
      ocrVerifiedConfirmHint:
        'ID स्कैन सत्यापित! कृपया नीचे भरे गए विवरण की जाँच करें और पुष्टि करने के लिए "अतिथि ID पंजीकृत करें" दबाएं।',
      unlockedBanner:
        'ID प्राप्त हो गई है! अपार्टमेंट के सभी विवरण, Wi-Fi, चेक-इन दिशा-निर्देश और Keyless एक्सेस अब अनलॉक हैं।',
      lockedSuggestedPrompts: [
        'पंजीकरण के लिए कौन-से ID दस्तावेज़ स्वीकार्य हैं?',
        'मेरा पासपोर्ट या Emirates ID कैसे सुरक्षित रखा जाता है?',
        'ID प्राप्त होने के बाद कौन-से विवरण अनलॉक होते हैं?',
      ],
    },
    desktop: {
      portalTag: 'दुबई लक्ज़री गेस्ट पोर्टल',
      heroSubtitle:
        'आसान प्री-अराइवल चेक-इन, Keyless स्मार्ट एंट्री, तुरंत वाई-फाई और आपके दुबई प्रवास के लिए 24/7 बहुभाषी AI सहायता।',
      trustFooter:
        'दुबई DET अनुपालन · एन्क्रिप्टेड प्राइवेट ID वॉल्ट · 24/7 TruStay हॉस्पिटैलिटी',
      highlights: [
        {
          title: 'त्वरित ID व DET चेक-इन',
          subtitle: 'एन्क्रिप्टेड पासपोर्ट स्कैन व तुरंत रिसेप्शन स्वीकृति',
        },
        {
          title: 'Keyless स्मार्ट प्रवेश',
          subtitle: 'ALMUHARK डिजिटल लॉक व 1-टैप वाई-फाई',
        },
        {
          title: '24/7 बहुभाषी AI कंसीयर्ज',
          subtitle: 'EN, AR, FR और HI में तुरंत दुबई मार्गदर्शन',
        },
      ],
      stayOverviewTitle: 'प्री-अराइवल तैयारी',
      preArrivalProgress: 'चेक-इन चेकलिस्ट',
      completeRegistrationCta: 'चेक-इन व ID पूरा करें',
      conciergeOnlineLabel: '24/7 रेजिडेंस कंसीयर्ज · लाइव',
      suggestedQuestionsLabel: 'आप ये प्रश्न तुरंत पूछ सकते हैं',
      suggestedPrompts: [
        'वाई-फाई नेटवर्क और पासवर्ड क्या है?',
        'Keyless ऐप कैसे सक्रिय करें?',
        'बिज़नेस बे के पास सबसे अच्छे रेस्टोरेंट कौन से हैं?',
      ],
    },
    verify: {
      title: 'अपने TruStay प्रवास तक पहुँचें',
      subtitle:
        'अपना QR कोड स्कैन करें या बुकिंग कोड और पंजीकृत फ़ोन नंबर से सत्यापित करें।',
      reservationCodeLabel: 'बुकिंग कोड',
      reservationCodePlaceholder: 'उदा. TS-2215-8841',
      phoneLabel: 'बुकिंग फ़ोन नंबर',
      phonePlaceholder: '+971 50 123 4567',
      qrLinkLabel: 'या QR मैजिक लिंक पेस्ट करें',
      qrLinkPlaceholder: 'https://.../stay/TS-2215-8841?token=...',
      orDivider: 'या',
      submitButton: 'AI Guest Concierge खोलें',
      verifyingButton: 'बुकिंग सत्यापित हो रही है...',
    },
    modals: {
      checkin: {
        title: 'चेक-इन जानकारी',
        arrivalTimeLabel: 'अनुमानित आगमन समय (24 घंटे)',
        arrivalHint: 'टावर B रिसेप्शन को आपके स्वागत की तैयारी में मदद करता है।',
        addressLabel: 'अपार्टमेंट का पता',
        standardCheckin: 'मानक चेक-इन समय',
        stepsTitle: 'आगमन चरण',
        steps: [
          'बिल्डिंग पहुँचने से पहले सभी अतिथियों का ID पंजीकरण पूरा करें।',
          'Damac Maison Prive टावर B रिसेप्शन पर मूल पासपोर्ट या Emirates ID दिखाएं।',
          'टावर B लिफ्ट से फ्लोर 22 पर जाएं और ALMUHARK Keyless ऐप से दरवाज़ा खोलें।',
        ],
      },
      idRegistration: {
        title: 'ID पंजीकरण और प्री-अराइवल विवरण',
        subtitle: 'दुबई DET नियमों और बिल्डिंग रिसेप्शन के लिए अनिवार्य।',
        emailLabel: 'Keyless ऐप के लिए व्यक्तिगत ईमेल',
        emailPlaceholder: 'you@example.com',
        emailHint:
          'व्यक्तिगत ईमेल दर्ज करें (Airbnb/Booking रिले ईमेल Keyless सक्रिय नहीं कर सकते)।',
        arrivalLabel: 'अनुमानित आगमन समय',
        parkingLabel: 'क्या आपको रेजिडेंशियल पार्किंग चाहिए?',
        parkingNotesLabel: 'वाहन और पार्किंग नोट्स',
        parkingNotesPlaceholder: 'उदा. सफ़ेद SUV — प्लेट नंबर DXB A 12345',
        saveIntakeButton: 'प्री-अराइवल विवरण सहेजें',
        addGuestTitle: 'अतिथि पासपोर्ट / Emirates ID पंजीकृत करें',
        uploadLabel: 'पासपोर्ट या Emirates ID अपलोड करें (JPG, PNG, PDF — अधिकतम 10 MB)',
        uploadHint: 'केवल निजी एन्क्रिप्टेड स्टोरेज।',
        fullNameLabel: 'पूरा नाम (दस्तावेज़ के अनुसार)',
        docTypeLabel: 'दस्तावेज़ प्रकार',
        passport: 'पासपोर्ट',
        emiratesId: 'Emirates ID',
        docNumberLabel: 'दस्तावेज़ संख्या',
        nationalityLabel: 'राष्ट्रीयता',
        dobLabel: 'जन्म तिथि',
        expiryLabel: 'दस्तावेज़ समाप्ति तिथि',
        submitGuestButton: 'अतिथि ID पंजीकृत करें',
        registeredGuestsTitle: 'पंजीकृत अतिथि',
        allGuestsRegistered: 'इस बुकिंग के सभी अतिथि पंजीकृत हो चुके हैं।',
        missingChecklistTitle: 'रिसेप्शन स्वीकृति हेतु शेष विवरण',
        readyBanner:
          'सभी प्री-अराइवल आवश्यकताएं पूरी हो गई हैं। आपकी बुकिंग रिसेप्शन के लिए तैयार है!',
      },
      keyless: {
        title: 'अपार्टमेंट एक्सेस (Keyless)',
        subtitle: 'ALMUHARK Keyless ऐप के माध्यम से स्मार्ट Bluetooth प्रवेश।',
        iosButton: 'App Store (iOS) से डाउनलोड करें',
        androidButton: 'Google Play से प्राप्त करें',
        bookingEmailLabel: 'आपका पंजीकृत Keyless ईमेल',
        noEmailYet: 'अभी दर्ज नहीं — ID पंजीकरण में अपना व्यक्तिगत ईमेल जोड़ें।',
        stepsTitle: '4-चरणीय सेटअप गाइड',
        steps: [
          'iOS या Android पर ALMUHARK Keyless ऐप डाउनलोड करें।',
          'अपने बुकिंग में दर्ज उसी व्यक्तिगत ईमेल से साइन अप करें।',
          'अपार्टमेंट के दरवाज़े के बाहर फ़ोन का Bluetooth चालू करें।',
          'Keyless ऐप में Unlock पर टैप करें और दरवाज़ा खोलें।',
        ],
        troubleshootPrompt:
          'मुझे अपने अपार्टमेंट के दरवाज़े के लिए Keyless ऐप में सहायता चाहिए।',
        troubleshootButton: 'AI Concierge के साथ Keyless सहायता',
      },
      wifi: {
        title: 'Wi-Fi और कनेक्टिविटी',
        networkLabel: 'Wi-Fi नेटवर्क (SSID)',
        passwordLabel: 'Wi-Fi पासवर्ड',
        copySsid: 'नेटवर्क नाम कॉपी करें',
        copyPassword: 'पासवर्ड कॉपी करें',
        helperNote: 'आपके अपार्टमेंट के लिए समर्पित हाई-स्पीड फ़ाइबर इंटरनेट।',
      },
      parking: {
        title: 'पार्किंग आरक्षण और निर्देश',
        assignedSlot: 'आवंटित यूनिट पार्किंग',
        needParkingQuestion: 'क्या आपको प्रवास के दौरान कवर्ड पार्किंग चाहिए?',
        bayLevelNotesLabel: 'बे / लेवल पुष्टि और वाहन विवरण',
        bayLevelNotesPlaceholder: 'उदा. Podium P3 Bay B-215, वाहन प्लेट नंबर',
        instructionsTitle: 'पार्किंग निर्देश',
        saveParkingButton: 'पार्किंग प्राथमिकता सहेजें',
      },
      facilities: {
        title: 'बिल्डिंग सुविधाएं',
        floorLabel: 'स्थान',
        hoursLabel: 'समय',
      },
      houseRules: {
        title: 'हाउस नियम और अनुपालन',
        depositLabel: 'रिफंडेबल सुरक्षा जमा राशि',
        detCodeLabel: 'दुबई DET यूनिट कोड',
      },
      localTips: {
        title: 'दुबई स्थानीय सुझाव',
        subtitle: 'Marasi Drive और Business Bay के आसपास के चुनिंदा स्थान।',
      },
      checkout: {
        title: 'चेक-आउट निर्देश',
        checkoutByLabel: 'चेक-आउट समय',
        checklistTitle: 'प्रस्थान से पहले त्वरित जाँच सूची',
        checklistItems: [
          'A/C, लाइट्स और रसोई के उपकरण बंद करें',
          'बालकनी का दरवाज़ा और खिड़कियाँ बंद करें',
          'सेफ़, अलमारी और चार्जर जाँचें',
          'Keyless ऐप से मुख्य दरवाज़े का लॉक सुनिश्चित करें',
        ],
      },
      maintenance: {
        title: 'मेंटेनेंस अनुरोध',
        subtitle: 'किसी भी अपार्टमेंट समस्या की सूचना सीधे TruStay मेंटेनेंस विभाग को भेजें।',
        cardSubtitle: 'अपार्टमेंट की समस्या सीधे मेंटेनेंस विभाग को रिपोर्ट करें',
        categoryLabel: 'समस्या की श्रेणी',
        priorityLabel: 'प्राथमिकता स्तर',
        descriptionLabel: 'समस्या का विवरण लिखें',
        descriptionPlaceholder:
          'उदा. लिविंग रूम का A/C ठीक से ठंडा नहीं कर रहा, या बाथरूम लाइट नहीं जल रही...',
        photoLabel: 'फ़ोटो संलग्न करें (वैकल्पिक — JPG, PNG, PDF)',
        photoHint: 'तकनीशियन को पहली ही विज़िट में सही उपकरण लाने में मदद करता है।',
        allowEntryLabel: 'मेरी अनुपस्थिति में तकनीशियन को प्रवेश की अनुमति दें',
        contactNoteLabel: 'पसंदीदा समय / नोट (वैकल्पिक)',
        contactNotePlaceholder: 'उदा. दोपहर 2 से शाम 6 के बीच उपलब्ध',
        submitButton: 'मेंटेनेंस विभाग को भेजें',
        submittingButton: 'अनुरोध भेजा जा रहा है...',
        submittedSuccess:
          'आपका मेंटेनेंस अनुरोध दर्ज कर लिया गया है और सीधे संबंधित विभाग को भेज दिया गया है।',
        myRequestsTitle: 'आपके मेंटेनेंस अनुरोध',
        emptyRequests: 'इस प्रवास के लिए कोई मेंटेनेंस अनुरोध दर्ज नहीं है।',
        departmentRoutedHint: 'मेंटेनेंस विभाग को भेजा गया',
        categories: {
          ac_cooling: 'A/C और कूलिंग',
          plumbing: 'प्लंबिंग और पानी',
          electrical: 'बिजली और लाइटिंग',
          wifi_tv_appliances: 'Wi-Fi, टीवी और उपकरण',
          keyless_lock: 'डोर लॉक और Keyless',
          housekeeping: 'हाउसकीपिंग और सफाई',
          other: 'अन्य मेंटेनेंस',
        },
        priorities: {
          normal: 'सामान्य',
          high: 'उच्च',
          urgent: 'अत्यावश्यक',
        },
        statuses: {
          open: 'खुला',
          in_progress: 'प्रगति पर',
          resolved: 'हल हो गया',
        },
      },
    },
  },
};

export function getDirection(lang: Language): 'ltr' | 'rtl' {
  return lang === 'ar' ? 'rtl' : 'ltr';
}
