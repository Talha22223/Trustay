import type {
  BookingRecord,
  IntakeEvaluation,
  Language,
  UnitRecord,
} from '@/types/domain';

export type RagTopic =
  | 'wifi'
  | 'parking'
  | 'facilities'
  | 'house_rules'
  | 'local_tips'
  | 'checkout'
  | 'checkin'
  | 'keyless'
  | 'intake'
  | 'maintenance';

export interface RagChunk {
  id: string;
  unitId: string;
  topic: RagTopic;
  title: string;
  content: string;
  keywords: string[];
}

export interface RagRetrievalMatch {
  chunk: RagChunk;
  score: number;
}

export interface RagRetrievalResult {
  unitId: string;
  query: string;
  topMatches: RagRetrievalMatch[];
  confidenceScore: number;
  isLowConfidence: boolean;
}

export const RAG_LOW_CONFIDENCE_THRESHOLD = 0.45;
export const KEYLESS_IOS_APP_STORE_ID = '1639087100';

const TOPIC_KEYWORDS: Record<RagTopic, string[]> = {
  wifi: [
    'wifi', 'wi-fi', 'internet', 'password', 'ssid', 'network', 'router', 'connect', 'broadband',
    'واي', 'فاي', 'انترنت', 'إنترنت', 'شبكة', 'كلمة', 'المرور',
    'réseau', 'mot de passe', 'connexion', 'वाई', 'वाई-फाई', 'इंटरनेट', 'पासवर्ड',
  ],
  parking: [
    'parking', 'park', 'car', 'bay', 'garage', 'podium', 'level', 'vehicle', 'barrier', 'ramp',
    'موقف', 'مواقف', 'سيارة', 'سيارات', 'جراج',
    'stationnement', 'voiture', 'place', 'पार्किंग', 'कार', 'वाहन',
  ],
  facilities: [
    'pool', 'gym', 'fitness', 'sauna', 'steam', 'kids', 'club', 'concierge', 'facilit', 'amenit', 'swim', 'towel', 'hours', 'floor',
    'مسبح', 'نادي', 'رياضي', 'ساونا', 'بخار', 'مرافق', 'أطفال',
    'piscine', 'salle', 'sport', 'équipements', 'sauna', 'पूल', 'जिम', 'सॉना', 'सुविधाएं',
  ],
  house_rules: [
    'rule', 'rules', 'smoking', 'smoke', 'balcony', 'pet', 'pets', 'party', 'parties', 'quiet', 'noise', 'visitor', 'visitors', 'deposit', 'fine', 'penalty', 'det',
    'قوانين', 'قواعد', 'تدخين', 'حيوانات', 'هدوء', 'إزعاج', 'زوار', 'تأمين', 'حفلة',
    'règles', 'règlement', 'fumer', 'animaux', 'calme', 'caution', 'नियम', 'धूम्रपान', 'पालतू', 'जमा',
  ],
  local_tips: [
    'dubai', 'local', 'tips', 'restaurant', 'dining', 'food', 'eat', 'cafe', 'coffee', 'mall', 'burj', 'khalifa', 'metro', 'canal', 'supermarket', 'grocery', 'pharmacy', 'nearby', 'walk', 'marasi',
    'دبي', 'نصائح', 'مطعم', 'مطاعم', 'مول', 'برج', 'خليفة', 'مترو', 'سوبرماركت', 'قريب', 'مراسي',
    'conseils', 'dubaï', 'métro', 'supermarché', 'प्रमुख', 'दुबई', 'सुझाव', 'रेस्तरां', 'मेट्रो', 'मॉल',
  ],
  checkout: [
    'checkout', 'check-out', 'check out', 'leave', 'leaving', 'departure', 'depart', 'luggage', 'baggage', 'bags', 'late', 'noon', '12:00', 'garbage', 'trash', 'chute',
    'مغادرة', 'تسجيل المغادرة', 'حقائب', 'أمتعة', 'تأخير', 'قمامة',
    'départ', 'bagages', 'poubelle', 'चेक-आउट', 'चेकआउट', 'सामान', 'निकलना',
  ],
  checkin: [
    'checkin', 'check-in', 'check in', 'arrival', 'arrive', 'address', 'location', 'directions', 'map', 'maps', 'tower', 'reception', 'lobby', 'elevator', 'floor 22',
    'وصول', 'تسجيل الوصول', 'عنوان', 'موقع', 'خريطة', 'استقبال', 'برج',
    'arrivée', 'adresse', 'emplacement', 'réception', 'चेक-इन', 'पता', 'लोकेशन', 'आगमन',
  ],
  keyless: [
    'keyless', 'almuhark', 'smart lock', 'lock', 'unlock', 'door', 'bluetooth', 'app', 'ios', 'android', 'app store', 'google play', '1639087100', 'access', 'key', 'troubleshoot',
    'مفتاح', 'قفل', 'باب', 'بلوتوث', 'تطبيق', 'دخول', 'ذكي',
    'serrure', 'clé', 'porte', 'application', 'déverrouiller', 'चाबी', 'लॉक', 'दरवाज़ा', 'ब्लूटूथ', 'ऐप',
  ],
  intake: [
    'id', 'passport', 'emirates', 'register', 'registration', 'document', 'upload', 'status', 'intake', 'email', 'verify', 'verification', 'invoice', 'agreement', 'pdf',
    'جواز', 'هوية', 'تسجيل', 'وثيقة', 'حالة', 'فاتورة', 'عقد',
    'passeport', 'identité', 'enregistrement', 'facture', 'contrat', 'पासपोर्ट', 'पंजीकरण', 'दस्तावेज़', 'इनवॉइस',
  ],
  maintenance: [
    'maintenance', 'repair', 'fix', 'broken', 'ac', 'air conditioning', 'cooling', 'plumbing', 'bulb', 'light', 'tv', 'appliance', 'washing', 'technician', 'issue', 'housekeeping', 'clean',
    'صيانة', 'عطل', 'مكيف', 'تكييف', 'إصلاح', 'فني', 'سباكة', 'كهرباء', 'تنظيف',
    'maintenance', 'réparation', 'panne', 'climatisation', 'technicien', 'plomberie',
    'मेंटेनेंस', 'मरम्मत', 'खराब', 'एसी', 'तकनीशियन', 'सफाई',
  ],
};

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}-]+/gu, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 2);
}

/**
 * Builds the live, unit-scoped RAG knowledge corpus directly from the
 * PostgreSQL unit, booking, and intake state (never cross-unit data).
 */
export function buildUnitScopedKnowledgeBase(params: {
  unit: UnitRecord;
  booking: BookingRecord;
  intake: IntakeEvaluation;
}): RagChunk[] {
  const { unit, booking, intake } = params;

  const missingSummary =
    intake.missingFields.length > 0
      ? intake.missingFields.map((m) => m.message).join('; ')
      : 'All pre-arrival intake requirements are complete.';

  if (!intake.isIdRegistrationComplete) {
    const lockedNotice = `LOCKED BEFORE ID REGISTRATION: Guest ID registration (${intake.completedGuestCount}/${intake.requiredGuestCount} guest IDs received) must be completed as Step 1 before any property or apartment details can be shared. Direct the guest to open the "ID (Registration)" card and upload Passport or Emirates ID for all staying guests; once ID is received, apartment details unlock immediately.`;

    return [
      {
        id: `${unit.id}:wifi`,
        unitId: unit.id,
        topic: 'wifi',
        title: 'Wi-Fi & Connectivity (Locked Until ID Received)',
        content: lockedNotice,
        keywords: TOPIC_KEYWORDS.wifi,
      },
      {
        id: `${unit.id}:parking`,
        unitId: unit.id,
        topic: 'parking',
        title: 'Parking Access (Locked Until ID Received)',
        content: lockedNotice,
        keywords: TOPIC_KEYWORDS.parking,
      },
      {
        id: `${unit.id}:facilities`,
        unitId: unit.id,
        topic: 'facilities',
        title: 'Building Facilities (Locked Until ID Received)',
        content: lockedNotice,
        keywords: TOPIC_KEYWORDS.facilities,
      },
      {
        id: `${unit.id}:house_rules`,
        unitId: unit.id,
        topic: 'house_rules',
        title: 'House Rules (Locked Until ID Received)',
        content: lockedNotice,
        keywords: TOPIC_KEYWORDS.house_rules,
      },
      {
        id: `${unit.id}:local_tips`,
        unitId: unit.id,
        topic: 'local_tips',
        title: 'Local Tips in Dubai (Locked Until ID Received)',
        content: lockedNotice,
        keywords: TOPIC_KEYWORDS.local_tips,
      },
      {
        id: `${unit.id}:checkout`,
        unitId: unit.id,
        topic: 'checkout',
        title: 'Check-out Instructions (Locked Until ID Received)',
        content: lockedNotice,
        keywords: TOPIC_KEYWORDS.checkout,
      },
      {
        id: `${unit.id}:checkin`,
        unitId: unit.id,
        topic: 'checkin',
        title: 'Check-in Information & Address (Locked Until ID Received)',
        content: lockedNotice,
        keywords: TOPIC_KEYWORDS.checkin,
      },
      {
        id: `${unit.id}:keyless`,
        unitId: unit.id,
        topic: 'keyless',
        title: 'Keyless Apartment Access (Locked Until ID Received)',
        content: lockedNotice,
        keywords: TOPIC_KEYWORDS.keyless,
      },
      {
        id: `${unit.id}:intake`,
        unitId: unit.id,
        topic: 'intake',
        title: 'Step 1: Mandatory Pre-Arrival ID Registration',
        content: `Reservation ${booking.reservationCode} (${booking.checkInDate} to ${booking.checkOutDate}, ${booking.numGuests} guest(s)). Step 1 ID Registration is required before unlocking apartment details. Guests registered: ${intake.completedGuestCount}/${intake.requiredGuestCount}. Accepted documents: valid Passport or Emirates ID (JPG, PNG, or PDF up to 10 MB, stored in a private encrypted vault and served only via 15-minute signed links). Remaining items: ${missingSummary}`,
        keywords: TOPIC_KEYWORDS.intake,
      },
    ];
  }

  const facilitiesLines = Object.values(unit.facilitiesInfo)
    .filter(Boolean)
    .map((f) => `${f!.name} (${f!.floor}, ${f!.hours}): ${f!.rules}`)
    .join('\n');

  const localTipsLines = unit.localTips
    .map((t) => `[${t.category}] ${t.name} (${t.distance}): ${t.note}`)
    .join('\n');

  return [
    {
      id: `${unit.id}:wifi`,
      unitId: unit.id,
      topic: 'wifi',
      title: 'Wi-Fi & Connectivity',
      content: `Dedicated fiber Wi-Fi for ${unit.name}: Network (SSID) = ${
        unit.wifiSsid ?? 'Check welcome card'
      }, Password = ${unit.wifiPassword ?? 'Check welcome card'}.`,
      keywords: TOPIC_KEYWORDS.wifi,
    },
    {
      id: `${unit.id}:parking`,
      unitId: unit.id,
      topic: 'parking',
      title: 'Parking Access & Bay Assignment',
      content: `Assigned slot: ${[unit.parkingLevel, unit.parkingBay]
        .filter(Boolean)
        .join(', ')}. ${unit.parkingInstructions ?? ''} Guest parking selection: ${
        booking.parkingRequired === null
          ? 'Not yet answered'
          : booking.parkingRequired
            ? `Requested (${booking.parkingNotes ?? 'notes pending'})`
            : 'Not required'
      }.`,
      keywords: TOPIC_KEYWORDS.parking,
    },
    {
      id: `${unit.id}:facilities`,
      unitId: unit.id,
      topic: 'facilities',
      title: 'Building Facilities',
      content: facilitiesLines || 'Contact Tower reception for current facility hours.',
      keywords: TOPIC_KEYWORDS.facilities,
    },
    {
      id: `${unit.id}:house_rules`,
      unitId: unit.id,
      topic: 'house_rules',
      title: 'House Rules & Security Deposit',
      content: `${unit.houseRules ?? 'Standard Dubai Holiday Home house rules apply.'}\nDET Unit Permit Code: ${
        unit.detUnitCode ?? 'N/A'
      }. Refundable security deposit: AED ${unit.securityDepositAed ?? 1500}.`,
      keywords: TOPIC_KEYWORDS.house_rules,
    },
    {
      id: `${unit.id}:local_tips`,
      unitId: unit.id,
      topic: 'local_tips',
      title: 'Local Tips in Dubai (Business Bay & Marasi Drive)',
      content:
        localTipsLines ||
        `Located on ${unit.address}, minutes from Dubai Water Canal and Dubai Mall.`,
      keywords: TOPIC_KEYWORDS.local_tips,
    },
    {
      id: `${unit.id}:checkout`,
      unitId: unit.id,
      topic: 'checkout',
      title: 'Check-out Instructions',
      content: `Check-out deadline: ${unit.checkOutTime} on ${booking.checkOutDate}.\n${
        unit.checkoutInstructions ?? 'Please switch off A/C and confirm door locks behind you.'
      }`,
      keywords: TOPIC_KEYWORDS.checkout,
    },
    {
      id: `${unit.id}:checkin`,
      unitId: unit.id,
      topic: 'checkin',
      title: 'Check-in Information & Directions',
      content: `Unit: ${unit.name}, ${unit.address}. Standard check-in from ${
        unit.checkInTime
      } on ${booking.checkInDate}. Google Maps: ${
        unit.googleMapsUrl ?? unit.address
      }. Recorded guest arrival time: ${booking.estimatedArrivalTime ?? 'Not set yet'}.`,
      keywords: TOPIC_KEYWORDS.checkin,
    },
    {
      id: `${unit.id}:keyless`,
      unitId: unit.id,
      topic: 'keyless',
      title: 'ALMUHARK Keyless App Access & Bluetooth Troubleshooting',
      content: [
        `App Store (iOS ID ${KEYLESS_IOS_APP_STORE_ID}): ${unit.keylessIosUrl}`,
        `Google Play (Android): ${unit.keylessAndroidUrl}`,
        `Registered booking email for Keyless: ${booking.guestEmail ?? 'Not registered yet — add personal email in ID Registration'}.`,
        `Keyless provisioned status: ${booking.keylessAdded ? 'Active / Added by TruStay Ops' : 'Pending Ops provisioning once intake completes'}.`,
        'Setup: 1) Download ALMUHARK Keyless App -> 2) Sign up using the EXACT personal email on your booking (do not use Airbnb/Booking relay addresses) -> 3) Enable Bluetooth & Location permissions -> 4) Stand within 1m of the door and tap Unlock.',
        'Bluetooth Troubleshooting: Toggle Bluetooth off/on, close and reopen Keyless, verify you signed in with the exact booking email, wake the smart lock keypad by touching it gently, and ensure Low Power Mode is off.',
      ].join('\n'),
      keywords: TOPIC_KEYWORDS.keyless,
    },
    {
      id: `${unit.id}:intake`,
      unitId: unit.id,
      topic: 'intake',
      title: 'Pre-Arrival ID Registration & Booking Status',
      content: `Reservation ${booking.reservationCode} (${booking.checkInDate} to ${booking.checkOutDate}, ${booking.numGuests} guest(s)). Current status: ${booking.status}. Guests registered: ${intake.completedGuestCount}/${intake.requiredGuestCount}. Remaining items: ${missingSummary}`,
      keywords: TOPIC_KEYWORDS.intake,
    },
    {
      id: `${unit.id}:maintenance`,
      unitId: unit.id,
      topic: 'maintenance',
      title: 'Maintenance Requests & Apartment Support',
      content: `Guests can submit any apartment maintenance issue (AC/cooling, plumbing, electrical, appliances, Keyless lock, housekeeping, or other) directly using the "Maintenance Request" button in the app, including an optional photo. Requests are logged with a ticket number and routed immediately to the TruStay Maintenance Department for ${unit.name}.`,
      keywords: TOPIC_KEYWORDS.maintenance,
    },
  ];
}

export function retrieveUnitKnowledge(params: {
  query: string;
  chunks: RagChunk[];
  topK?: number;
}): RagRetrievalResult {
  const queryLower = params.query.toLowerCase();
  const queryTokens = tokenize(params.query);
  const topK = params.topK ?? 3;

  const scored: RagRetrievalMatch[] = params.chunks.map((chunk) => {
    let score = 0;

    // 1. Direct keyword phrase/substring hits (supports Arabic/Hindi/French stems)
    let keywordHits = 0;
    for (const kw of chunk.keywords) {
      if (queryLower.includes(kw)) {
        keywordHits += 1;
        score += kw.length >= 5 ? 0.36 : 0.24;
      }
    }

    // 2. Content & title lexical overlap
    const chunkText = `${chunk.title} ${chunk.content}`.toLowerCase();
    let contentHits = 0;
    for (const token of queryTokens) {
      if (chunkText.includes(token)) {
        contentHits += 1;
      }
    }
    if (queryTokens.length > 0 && contentHits > 0) {
      score += Math.min(0.45, (contentHits / queryTokens.length) * 0.45);
    }

    // Boost multi-hit clarity
    if (keywordHits >= 2) {
      score += 0.15;
    }

    return {
      chunk,
      score: Number(Math.min(1, score).toFixed(2)),
    };
  });

  scored.sort((a, b) => b.score - a.score);
  const topMatches = scored.filter((m) => m.score > 0).slice(0, topK);
  const bestScore = topMatches[0]?.score ?? 0;

  // Treat short greeting/thanks messages as confident conversational turns
  const isSimpleGreeting =
    /^(hi|hello|hey|thanks|thank you|ok|okay|مرحبا|أهلا|شكرا|bonjour|merci|नमस्ते|धन्यवाद)[!.\s؟?]*$/i.test(
      params.query.trim()
    );
  const confidenceScore = isSimpleGreeting ? 0.85 : bestScore;

  return {
    unitId: params.chunks[0]?.unitId ?? '',
    query: params.query,
    topMatches,
    confidenceScore,
    isLowConfidence: confidenceScore < RAG_LOW_CONFIDENCE_THRESHOLD,
  };
}

export function buildLocalizedKeylessConfirmationMessage(params: {
  language: Language;
  unit: UnitRecord;
  guestEmail: string | null;
}): string {
  const { language, unit, guestEmail } = params;
  const emailLabel = guestEmail ?? 'your registered booking email';

  if (language === 'ar') {
    return [
      `تم تفعيل دخولك الذكي عبر تطبيق Keyless (ALMUHARK) للشقة ${unit.name}!`,
      `1. حمّل التطبيق: iOS (${unit.keylessIosUrl}) أو Android (${unit.keylessAndroidUrl})`,
      `2. سجّل الدخول باستخدام بريدك المطابق تماماً: ${emailLabel}`,
      '3. فعّل البلوتوث واقترب من الباب ثم اضغط Unlock.',
      'إذا واجهت أي مشكلة في البلوتوث، أخبرني هنا وسأساعدك فوراً.',
    ].join('\n');
  }

  if (language === 'fr') {
    return [
      `Votre accès Keyless (ALMUHARK) pour ${unit.name} est maintenant activé !`,
      `1. Téléchargez l'app : iOS (${unit.keylessIosUrl}) ou Android (${unit.keylessAndroidUrl})`,
      `2. Connectez-vous avec votre e-mail exact : ${emailLabel}`,
      '3. Activez le Bluetooth devant la porte puis appuyez sur Unlock.',
    ].join('\n');
  }

  if (language === 'hi') {
    return [
      `${unit.name} के लिए आपका Keyless (ALMUHARK) एक्सेस अब सक्रिय हो गया है!`,
      `1. ऐप डाउनलोड करें: iOS (${unit.keylessIosUrl}) या Android (${unit.keylessAndroidUrl})`,
      `2. अपने सटीक पंजीकृत ईमेल (${emailLabel}) से साइन इन करें`,
      '3. दरवाज़े के पास Bluetooth चालू करें और Unlock टैप करें।',
    ].join('\n');
  }

  return [
    `Great news! Your ALMUHARK Keyless App access for ${unit.name} is now active.`,
    `1. Download Keyless: iOS App Store (ID ${KEYLESS_IOS_APP_STORE_ID}: ${unit.keylessIosUrl}) or Google Play (${unit.keylessAndroidUrl})`,
    `2. Sign up / log in with your exact booking email: ${emailLabel}`,
    '3. Enable Bluetooth outside the apartment door and tap Unlock.',
    'If Bluetooth does not connect immediately, toggle Bluetooth off/on or reply here for live troubleshooting.',
  ].join('\n');
}
