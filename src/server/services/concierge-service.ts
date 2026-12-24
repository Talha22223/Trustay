import { getEnv } from '@/server/config/env';
import { safeLog } from '@/server/logging/safe-logger';
import {
  buildHandoffGuestNotice,
  detectHandoffAndEmergency,
  type HandoffDetectionResult,
} from '@/server/services/handoff-detector';
import {
  buildUnitScopedKnowledgeBase,
  KEYLESS_IOS_APP_STORE_ID,
  retrieveUnitKnowledge,
  type RagRetrievalResult,
} from '@/server/services/rag-knowledge-base';
import type {
  BookingRecord,
  IntakeEvaluation,
  Language,
  MessageRecord,
  UnitRecord,
} from '@/types/domain';

export interface ConciergeReplyContext {
  booking: BookingRecord;
  unit: UnitRecord;
  intake: IntakeEvaluation;
  recentMessages: MessageRecord[];
  guestMessage: string;
  language: Language;
}

export interface ConciergeAnalysis {
  rag: RagRetrievalResult;
  handoff: HandoffDetectionResult;
  systemPrompt: string;
}

const LANGUAGE_LABELS: Record<Language, string> = {
  en: 'English',
  ar: 'Arabic (Modern Standard Arabic, warm Gulf hospitality tone)',
  fr: 'French',
  hi: 'Hindi (Devanagari script)',
};

export function analyzeConciergeTurn(ctx: ConciergeReplyContext): ConciergeAnalysis {
  const env = getEnv();
  const hasLiveLlm = Boolean(env.GEMINI_API_KEY || env.OPENAI_API_KEY);

  const chunks = buildUnitScopedKnowledgeBase({
    unit: ctx.unit,
    booking: ctx.booking,
    intake: ctx.intake,
  });

  const rag = retrieveUnitKnowledge({
    query: ctx.guestMessage,
    chunks,
    topK: 4,
  });

  // When a real LLM (OpenAI/Gemini) is configured, allow it to handle general,
  // greeting, and multilingual/transliterated queries naturally using the full
  // unit knowledge base instead of falsely triggering low-confidence staff takeover.
  // Real emergencies (lockouts, leaks, injuries) and explicit human requests
  // ALWAYS trigger immediate Ops escalation regardless of LLM availability.
  const handoff = detectHandoffAndEmergency({
    guestMessage: ctx.guestMessage,
    ragConfidenceScore: rag.confidenceScore,
    isLowRagConfidence: hasLiveLlm ? false : rag.isLowConfidence,
  });

  const contextChunks =
    rag.topMatches.length > 0
      ? rag.topMatches.map((m) => m.chunk)
      : chunks;

  const retrievedContextBlock = contextChunks
    .map((chunk, i) => `[${i + 1}] ${chunk.title}:\n${chunk.content}`)
    .join('\n\n');

  const systemPrompt = ctx.intake.isIdRegistrationComplete
    ? [
        'You are the TruStay AI Guest Concierge (Powered by AL Bayan AI) for TruStay Vacation Home Rentals in Dubai.',
        `Default response language: ${LANGUAGE_LABELS[ctx.language]}. If the guest writes in another language or script (such as Roman Urdu/Hinglish, Arabic, French, or Hindi), understand them naturally and reply warmly and helpfully.`,
        'Keep brand names "TruStay", "AL Bayan AI", and "Keyless" intact.',
        'Write in clean, natural plain text without raw Markdown **asterisks** or # headings.',
        'Answer conversational greetings and general stay questions warmly and concisely, grounded strictly in the residence facts below. Never invent Wi-Fi passwords, door codes, fees, or building policies.',
        'If the guest asks about a unit-specific issue not covered below, let them know politely and offer to alert TruStay Operations.',
        '',
        `UNIT: ${ctx.unit.name} (${ctx.unit.address}, DET: ${ctx.unit.detUnitCode ?? 'N/A'})`,
        `RESERVATION: ${ctx.booking.reservationCode} (${ctx.booking.checkInDate} to ${ctx.booking.checkOutDate}, status=${ctx.booking.status}, guests registered=${ctx.intake.completedGuestCount}/${ctx.intake.requiredGuestCount})`,
        '',
        'UNIT-SCOPED KNOWLEDGE BASE:',
        retrievedContextBlock,
      ].join('\n')
    : [
        'You are the TruStay AI Guest Concierge (Powered by AL Bayan AI) for TruStay Vacation Home Rentals in Dubai.',
        `Default response language: ${LANGUAGE_LABELS[ctx.language]}. If the guest writes in another language or script (such as Roman Urdu/Hinglish, Arabic, French, or Hindi), understand them naturally and reply warmly and helpfully.`,
        'Keep brand names "TruStay", "AL Bayan AI", and "Keyless" intact.',
        'Write in clean, natural plain text without raw Markdown **asterisks** or # headings.',
        `MANDATORY STEP-1 ID GATE: Guest ID registration is NOT complete yet (${ctx.intake.completedGuestCount}/${ctx.intake.requiredGuestCount} guest IDs received for Reservation ${ctx.booking.reservationCode}).`,
        'STRICT SECURITY RULE: You MUST NOT share, guess, or invent ANY apartment or property details — including unit number, building name, address, directions, Wi-Fi network/password, Keyless smart-lock links, parking bay/level, pool/gym facilities, house rules, or check-out instructions — until ID registration is completed.',
        'Politely explain that ID registration (uploading a valid Passport or Emirates ID for all staying guests in the Step 1: ID Registration card) is required first, and reassure the guest that as soon as their ID is received, all apartment details, check-in instructions, Wi-Fi credentials, and Keyless access unlock automatically.',
        'You may answer questions about how to upload their Passport or Emirates ID and reassure them that IDs are stored in a private encrypted vault served only via 15-minute signed links.',
      ].join('\n');

  return { rag, handoff, systemPrompt };
}

export function buildIdRegistrationGateReply(
  language: Language,
  completedGuestCount: number,
  requiredGuestCount: number
): string {
  const count = `${completedGuestCount}/${requiredGuestCount}`;

  if (language === 'ar') {
    return `يرجى إكمال الخطوة الأولى (تسجيل الهوية — تم استلام ${count} من الضيوف) أولاً عبر فتح بطاقة "تسجيل الهوية" ورفع صورة جواز السفر أو الهوية الإماراتية. بمجرد استلام الهوية، ستُفتح لك تلقائياً جميع تفاصيل الشقة والعنوان وتعليمات الدخول الذكي (Keyless) والواي فاي ومواقف السيارات ومرافق المبنى.`;
  }

  if (language === 'fr') {
    return `Veuillez d'abord compléter l'Étape 1 — Pièce d'identité (${count} voyageur(s) enregistré(s)) en téléversant votre Passeport ou Emirates ID dans la carte « Pièce d'identité ». Dès réception de votre pièce d'identité, tous les détails de l'appartement (adresse, arrivée, accès Keyless, Wi-Fi, parking et équipements) seront débloqués immédiatement.`;
  }

  if (language === 'hi') {
    return `कृपया पहले चरण 1 — ID पंजीकरण (${count} अतिथि पंजीकृत) पूरा करें। "ID पंजीकरण" कार्ड खोलकर अपना पासपोर्ट या Emirates ID अपलोड करें। आपकी ID प्राप्त होते ही अपार्टमेंट का पता, चेक-इन विवरण, Keyless एक्सेस, Wi-Fi पासवर्ड और बिल्डिंग की सभी जानकारी तुरंत अनलॉक हो जाएगी।`;
  }

  return `Please complete Step 1: ID (Registration) first (${count} guest ID(s) received) by opening the ID (Registration) card and uploading a valid Passport or Emirates ID. As soon as your ID is received, all apartment details — including your unit address, check-in instructions, Keyless smart-lock access, Wi-Fi password, parking bay, and building facilities — will unlock automatically.`;
}

export function buildGroundedRagResponse(
  ctx: ConciergeReplyContext,
  analysis: ConciergeAnalysis
): string {
  const lang = ctx.language;
  const u = ctx.unit;
  const b = ctx.booking;

  // If emergency / human handoff / low confidence triggered, lead with localized escalation notice
  if (analysis.handoff.triggered) {
    const notice = buildHandoffGuestNotice(lang, analysis.handoff.reasons);
    if (
      analysis.handoff.reasons.includes('lockout') &&
      ctx.intake.isIdRegistrationComplete
    ) {
      const tip =
        lang === 'ar'
          ? `\n\nفي هذه الأثناء، تأكد من تفعيل البلوتوث وتسجيل الدخول في تطبيق Keyless ببريدك (${b.guestEmail ?? 'البريد المسجل'}) والضغط على لوحة القفل لتنشيطها.`
          : `\n\nWhile our team responds, please check: Bluetooth enabled, logged into ALMUHARK Keyless with ${b.guestEmail ?? 'your exact booking email'}, and tap the lock keypad to wake it.`;
      return `${notice}${tip}`;
    }
    return notice;
  }

  if (!ctx.intake.isIdRegistrationComplete) {
    return buildIdRegistrationGateReply(
      lang,
      ctx.intake.completedGuestCount,
      ctx.intake.requiredGuestCount
    );
  }

  const topTopic = analysis.rag.topMatches[0]?.chunk.topic;

  if (topTopic === 'wifi') {
    const ssid = u.wifiSsid ?? '—';
    const pwd = u.wifiPassword ?? '—';
    if (lang === 'ar') {
      return `بيانات شبكة الواي فاي للوحدة ${u.name}:\n• الشبكة (SSID): ${ssid}\n• كلمة المرور: ${pwd}\nيمكنك أيضاً نسخ البيانات بضغطة واحدة من بطاقة "الواي فاي والاتصال".`;
    }
    if (lang === 'fr') {
      return `Identifiants Wi-Fi pour ${u.name} :\n• Réseau (SSID) : ${ssid}\n• Mot de passe : ${pwd}\nVous pouvez également utiliser le bouton de copie rapide dans la carte Wi-Fi.`;
    }
    if (lang === 'hi') {
      return `${u.name} के लिए Wi-Fi विवरण:\n• नेटवर्क (SSID): ${ssid}\n• पासवर्ड: ${pwd}\nआप Wi-Fi & Connectivity कार्ड से एक टैप में कॉपी भी कर सकते हैं।`;
    }
    return `Here are your live Wi-Fi credentials for ${u.name}:\n• Network (SSID): ${ssid}\n• Password: ${pwd}\nYou can also tap the Wi-Fi & Connectivity card below for 1-tap copy.`;
  }

  if (topTopic === 'parking') {
    const bayLine = [u.parkingLevel, u.parkingBay].filter(Boolean).join(', ');
    if (lang === 'ar') {
      return `معلومات المواقف للوحدة ${u.name} (${bayLine}):\n${u.parkingInstructions ?? ''}`;
    }
    if (lang === 'fr') {
      return `Stationnement pour ${u.name} (${bayLine}) :\n${u.parkingInstructions ?? ''}`;
    }
    if (lang === 'hi') {
      return `${u.name} (${bayLine}) के लिए पार्किंग जानकारी:\n${u.parkingInstructions ?? ''}`;
    }
    return `Parking details for ${u.name} (${bayLine}):\n${u.parkingInstructions ?? ''}`;
  }

  if (topTopic === 'keyless') {
    const emailNote =
      b.guestEmail ??
      (lang === 'ar'
        ? 'يرجى تسجيل بريدك الشخصي أولاً في بطاقة تسجيل الهوية'
        : 'please register your personal email in ID Registration first');
    if (lang === 'ar') {
      return `للدخول عبر تطبيق Keyless (ALMUHARK — App Store ID ${KEYLESS_IOS_APP_STORE_ID}):\n1. حمّل التطبيق (iOS / Android) من بطاقة "الدخول الذكي (Keyless)".\n2. أنشئ حساباً باستخدام نفس البريد المسجل في الحجز: ${emailNote}.\n3. فعّل البلوتوث واقترب من باب الوحدة ${u.name} ثم اضغط Unlock.\nإذا لم يستجب البلوتوث، أعد تشغيل البلوتوث والمس لوحة القفل لتنشيطها.`;
    }
    if (lang === 'fr') {
      return `Accès sans clé via Keyless (ALMUHARK — App Store ID ${KEYLESS_IOS_APP_STORE_ID}) :\n1. Téléchargez l'application iOS/Android depuis la carte Accès Keyless.\n2. Créez votre compte avec l'e-mail exact de votre réservation : ${emailNote}.\n3. Activez le Bluetooth devant la porte de ${u.name} et appuyez sur Unlock.\nDépannage Bluetooth : réactivez le Bluetooth, fermez/rouvrez l'app et touchez le pavé de la serrure.`;
    }
    if (lang === 'hi') {
      return `Keyless ऐप (ALMUHARK — App Store ID ${KEYLESS_IOS_APP_STORE_ID}) से प्रवेश:\n1. Access Keyless App कार्ड से iOS/Android ऐप डाउनलोड करें।\n2. अपने सटीक बुकिंग ईमेल (${emailNote}) से साइन अप करें।\n3. Bluetooth चालू करें और ${u.name} के दरवाजे पर Unlock टैप करें।`;
    }
    return `To access ${u.name} with ALMUHARK Keyless (iOS App Store ID ${KEYLESS_IOS_APP_STORE_ID}):\n1. Download Keyless for iOS (${u.keylessIosUrl}) or Android (${u.keylessAndroidUrl}).\n2. Sign up using your exact booking email: ${emailNote}.\n3. Enable Bluetooth near the apartment door and tap Unlock.\nBluetooth tip: toggle Bluetooth off/on, keep within 1m of the door, and touch the lock keypad to wake it.`;
  }

  if (topTopic === 'checkin') {
    if (lang === 'ar') {
      return `معلومات تسجيل الوصول لـ ${u.name} (${u.address}):\n• وقت تسجيل الوصول: ابتداءً من ${u.checkInTime}\n• وقت الوصول المسجل: ${b.estimatedArrivalTime ?? 'غير محدد بعد'}\n• الخريطة: ${u.googleMapsUrl ?? u.address}`;
    }
    if (lang === 'fr') {
      return `Enregistrement pour ${u.name} (${u.address}) :\n• Arrivée à partir de ${u.checkInTime}\n• Heure enregistrée : ${b.estimatedArrivalTime ?? 'À renseigner'}\n• Google Maps : ${u.googleMapsUrl ?? u.address}`;
    }
    if (lang === 'hi') {
      return `${u.name} (${u.address}) चेक-इन जानकारी:\n• चेक-इन समय: ${u.checkInTime} से\n• अनुमानित आगमन: ${b.estimatedArrivalTime ?? 'अभी दर्ज नहीं'}\n• मैप: ${u.googleMapsUrl ?? u.address}`;
    }
    return `Check-in details for ${u.name} (${u.address}):\n• Standard check-in: from ${u.checkInTime}\n• Recorded arrival time: ${b.estimatedArrivalTime ?? 'Not set yet'}\n• Directions: ${u.googleMapsUrl ?? u.address}`;
  }

  if (topTopic === 'checkout') {
    if (lang === 'ar') {
      return `تعليمات تسجيل المغادرة (قبل ${u.checkOutTime}) للوحدة ${u.name}:\n${u.checkoutInstructions ?? ''}`;
    }
    if (lang === 'fr') {
      return `Instructions de départ (avant ${u.checkOutTime}) pour ${u.name} :\n${u.checkoutInstructions ?? ''}`;
    }
    if (lang === 'hi') {
      return `${u.name} के लिए चेक-आउट निर्देश (${u.checkOutTime} तक):\n${u.checkoutInstructions ?? ''}`;
    }
    return `Check-out instructions (by ${u.checkOutTime}) for ${u.name}:\n${u.checkoutInstructions ?? ''}`;
  }

  if (topTopic === 'facilities') {
    const list = Object.values(u.facilitiesInfo)
      .filter(Boolean)
      .map((f) => `• ${f!.name} — ${f!.floor} (${f!.hours})`)
      .join('\n');
    return `${list}`;
  }

  if (topTopic === 'house_rules') {
    return `${u.houseRules ?? 'Standard Dubai Holiday Home house rules apply.'}`;
  }

  if (topTopic === 'local_tips') {
    return u.localTips
      .map((t) => `• ${t.name} (${t.distance}): ${t.note}`)
      .join('\n');
  }

  if (topTopic === 'intake') {
    const count = `${ctx.intake.completedGuestCount}/${ctx.intake.requiredGuestCount}`;
    if (lang === 'ar') {
      return `حالة التسجيل المسبق (${b.status}): تم تسجيل ${count} ضيوف. افتح بطاقة "تسجيل الهوية" لإكمال المتطلبات.`;
    }
    return `Pre-arrival intake status (${b.status}): ${count} guest(s) registered. Open the ID Registration card to view or complete any remaining items.`;
  }

  if (topTopic === 'maintenance') {
    if (lang === 'ar') {
      return `لإبلاغ قسم الصيانة بأي عطل في الوحدة ${u.name} (تكييف، سباكة، كهرباء، أجهزة، أو غيرها)، يرجى فتح بطاقة "طلب صيانة" وإرسال الوصف مع إمكانية إرفاق صورة ليتم توجيه الطلب فوراً للقسم المختص.`;
    }
    if (lang === 'fr') {
      return `Pour signaler un problème technique dans ${u.name} (climatisation, plomberie, électricité, équipements), ouvrez la carte « Demande de maintenance » pour transmettre directement un ticket (avec photo optionnelle) au service concerné.`;
    }
    if (lang === 'hi') {
      return `${u.name} में किसी भी मेंटेनेंस समस्या (AC, प्लंबिंग, बिजली, उपकरण आदि) की सूचना देने के लिए "मेंटेनेंस अनुरोध" बटन खोलें और विवरण (वैकल्पिक फोटो सहित) भेजें — आपका अनुरोध सीधे संबंधित विभाग को प्राप्त होगा।`;
    }
    return `To report any maintenance issue in ${u.name} (AC, plumbing, electrical, Wi-Fi/appliances, or housekeeping), tap the "Maintenance Request" button below. You can attach an optional photo and your ticket will be sent directly to our Maintenance Department.`;
  }

  if (lang === 'ar') {
    return `أهلاً بك في ${u.name} (الحجز ${b.reservationCode}). كيف يمكنني مساعدتك اليوم بشأن الواي فاي، المواقف، تطبيق Keyless، مرافق المبنى، أو نصائح دبي؟`;
  }
  if (lang === 'fr') {
    return `Bienvenue à ${u.name} (réservation ${b.reservationCode}). Comment puis-je vous aider concernant le Wi-Fi, le parking, Keyless, les équipements ou Dubaï ?`;
  }
  if (lang === 'hi') {
    return `${u.name} (बुकिंग ${b.reservationCode}) में आपका स्वागत है। मैं Wi-Fi, पार्किंग, Keyless, सुविधाओं या दुबई सुझावों में आपकी क्या मदद कर सकता हूँ?`;
  }
  return `Welcome to ${u.name} (Reservation ${b.reservationCode}). How can I assist you with Wi-Fi, Parking, ALMUHARK Keyless, Building Facilities, or Dubai Local Tips?`;
}

export async function generateConciergeReply(
  ctx: ConciergeReplyContext
): Promise<{
  content: string;
  provider: 'gemini' | 'openai' | 'grounded_unit_rag';
  analysis: ConciergeAnalysis;
}> {
  const analysis = analyzeConciergeTurn(ctx);
  if (analysis.handoff.triggered) {
    return {
      content: buildGroundedRagResponse(ctx, analysis),
      provider: 'grounded_unit_rag',
      analysis,
    };
  }

  const env = getEnv();

  if (env.GEMINI_API_KEY) {
    try {
      const historyContents = ctx.recentMessages.slice(-8).map((msg) => ({
        role: msg.sender === 'guest' ? 'user' : 'model',
        parts: [{ text: msg.content }],
      }));
      historyContents.push({ role: 'user', parts: [{ text: ctx.guestMessage }] });

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          env.GEMINI_MODEL
        )}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: analysis.systemPrompt }] },
            contents: historyContents,
            generationConfig: { temperature: 0.25, maxOutputTokens: 500 },
          }),
        }
      );

      if (response.ok) {
        const json = (await response.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text) {
          return { content: text, provider: 'gemini', analysis };
        }
      }
    } catch (error) {
      safeLog.warn('concierge.gemini_fallback', { error });
    }
  }

  if (env.OPENAI_API_KEY) {
    try {
      const messages = [
        { role: 'system', content: analysis.systemPrompt },
        ...ctx.recentMessages.slice(-8).map((msg) => ({
          role: msg.sender === 'guest' ? 'user' : 'assistant',
          content: msg.content,
        })),
        { role: 'user', content: ctx.guestMessage },
      ];

      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model: env.OPENAI_MODEL,
          temperature: 0.25,
          max_tokens: 500,
          messages,
        }),
      });

      if (response.ok) {
        const json = (await response.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = json.choices?.[0]?.message?.content?.trim();
        if (text) {
          return { content: text, provider: 'openai', analysis };
        }
      }
    } catch (error) {
      safeLog.warn('concierge.openai_fallback', { error });
    }
  }

  return {
    content: buildGroundedRagResponse(ctx, analysis),
    provider: 'grounded_unit_rag',
    analysis,
  };
}

/**
 * Streams token deltas for SSE responses targeting < 1.5s TTFB.
 * Uses real Gemini SSE / OpenAI streaming when keys are configured, and streams
 * grounded unit-scoped RAG tokens immediately otherwise (or on emergency handoff).
 */
export async function* streamConciergeTokens(
  ctx: ConciergeReplyContext,
  analysis: ConciergeAnalysis
): AsyncGenerator<
  { delta: string; provider: 'gemini' | 'openai' | 'grounded_unit_rag' },
  void,
  void
> {
  const env = getEnv();

  // Emergency/human handoffs immediately stream deterministic escalation guidance (< 20ms TTFB)
  if (!analysis.handoff.triggered && env.GEMINI_API_KEY) {
    try {
      const historyContents = ctx.recentMessages.slice(-8).map((msg) => ({
        role: msg.sender === 'guest' ? 'user' : 'model',
        parts: [{ text: msg.content }],
      }));
      historyContents.push({ role: 'user', parts: [{ text: ctx.guestMessage }] });

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          env.GEMINI_MODEL
        )}:streamGenerateContent?alt=sse&key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: analysis.systemPrompt }] },
            contents: historyContents,
            generationConfig: { temperature: 0.25, maxOutputTokens: 500 },
          }),
        }
      );

      if (response.ok && response.body) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let emitted = false;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith('data:')) continue;
            const jsonStr = trimmed.slice(5).trim();
            if (!jsonStr || jsonStr === '[DONE]') continue;
            try {
              const parsed = JSON.parse(jsonStr) as {
                candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
              };
              const delta = parsed.candidates?.[0]?.content?.parts?.[0]?.text;
              if (delta) {
                emitted = true;
                yield { delta, provider: 'gemini' };
              }
            } catch {
              // Ignore partial SSE JSON frames
            }
          }
        }
        if (emitted) return;
      }
    } catch (error) {
      safeLog.warn('concierge.gemini_stream_fallback', { error });
    }
  }

  if (!analysis.handoff.triggered && env.OPENAI_API_KEY) {
    try {
      const messages = [
        { role: 'system', content: analysis.systemPrompt },
        ...ctx.recentMessages.slice(-8).map((msg) => ({
          role: msg.sender === 'guest' ? 'user' : 'assistant',
          content: msg.content,
        })),
        { role: 'user', content: ctx.guestMessage },
      ];

      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model: env.OPENAI_MODEL,
          temperature: 0.25,
          max_tokens: 500,
          stream: true,
          messages,
        }),
      });

      if (response.ok && response.body) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let emitted = false;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith('data:')) continue;
            const jsonStr = trimmed.slice(5).trim();
            if (!jsonStr || jsonStr === '[DONE]') continue;
            try {
              const parsed = JSON.parse(jsonStr) as {
                choices?: Array<{ delta?: { content?: string } }>;
              };
              const delta = parsed.choices?.[0]?.delta?.content;
              if (delta) {
                emitted = true;
                yield { delta, provider: 'openai' };
              }
            } catch {
              // Ignore partial JSON frames
            }
          }
        }
        if (emitted) return;
      }
    } catch (error) {
      safeLog.warn('concierge.openai_stream_fallback', { error });
    }
  }

  // Deterministic unit-scoped RAG streaming in crisp semantic token slices (< 15ms TTFB)
  const fullText = buildGroundedRagResponse(ctx, analysis);
  const tokens = fullText.match(/\S+\s*/g) ?? [fullText];
  const chunkSize = 4;
  for (let i = 0; i < tokens.length; i += chunkSize) {
    yield {
      delta: tokens.slice(i, i + chunkSize).join(''),
      provider: 'grounded_unit_rag',
    };
  }
}
