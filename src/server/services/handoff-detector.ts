import type {
  Language,
  OpsAlertSeverity,
  OpsAlertType,
} from '@/types/domain';

export type HandoffReason =
  | 'lockout'
  | 'leak_or_utility'
  | 'injury_or_medical'
  | 'explicit_human'
  | 'low_ai_confidence';

export interface HandoffDetectionResult {
  triggered: boolean;
  requiresStaffTakeover: boolean;
  alertType: OpsAlertType | null;
  severity: OpsAlertSeverity;
  reasons: HandoffReason[];
  summary: string | null;
}

const LOCKOUT_PATTERNS = [
  /locked\s*out/i,
  /stuck\s*(outside|in\s*the\s*hallway|in\s*corridor)/i,
  /(door|lock|keyless).*(won'?t|can'?t|cannot|not)\s*(open|unlock|work)/i,
  /can'?t\s*get\s*(in|into)\s*(the\s*)?(apartment|unit|room|door)/i,
  /مقفل|عالق\s*خارج|الباب\s*لا\s*يفتح|مقفول/i,
  /bloqu[ée]\s*dehors|porte\s*ne\s*s'ouvre\s*pas/i,
  /दरवाज़ा\s*नहीं\s*खुल|बाहर\s*फँस|लॉक\s*नहीं\s*खुल/i,
];

const LEAK_UTILITY_PATTERNS = [
  /(water|pipe|ac|ceiling|sink|toilet|shower)\s*(is\s*)?(leak|leaking|flood|flooding|burst)/i,
  /leaking\s*water|flooded|burst\s*pipe|gas\s*smell|gas\s*leak|fire|smoke\s*alarm|burning\s*smell|power\s*outage|no\s*electricity/i,
  /تسريب\s*(مياه|ماء|غاز)|فيضان|حريق|دخان|انقطاع\s*الكهرباء/i,
  /fuite\s*d'eau|inondation|fuite\s*de\s*gaz|incendie|panne\s*d'[ée]lectricit[ée]/i,
  /पानी\s*(का\s*)?रिसाव|लीक|गैस\s*लीक|आग|बिजली\s*चली/i,
];

const INJURY_MEDICAL_PATTERNS = [
  /\b(injured|injury|bleeding|ambulance|hospital|emergency|medical|unconscious|hurt\s*badly|fell\s*down|998|999)\b/i,
  /إصابة|ينزف|إسعاف|مستشفى|طوارئ\s*طبية/i,
  /bless[ée]|saignement|ambulance|urgence\s*m[ée]dicale|h[ôo]pital/i,
  /घायल|चोट|खून|एम्बुलेंस|अस्पताल|आपातकाल/i,
];

const EXPLICIT_HUMAN_PATTERNS = [
  /(talk|speak|connect|transfer|hand\s*over|escalate)\s*(me\s*)?(to\s*)?(a\s*)?(human|person|agent|staff|manager|representative|host|real\s*person)/i,
  /\b(human\s*please|call\s*me\s*now|need\s*a\s*human|real\s*agent|live\s*support)\b/i,
  /تحدث\s*مع\s*(موظف|إنسان|شخص|مدير)|أريد\s*موظف|اتصل\s*بي/i,
  /parler\s*[àa]\s*un\s*(humain|agent|responsable)|appel(ez)?[- ]moi/i,
  /इंसान\s*से\s*बात|स्टाफ\s*से\s*बात|एजेंट\s*से\s*जोड़ें/i,
];

function matchesAny(text: string, patterns: RegExp[]): boolean {
  return patterns.some((pattern) => pattern.test(text));
}

export function detectHandoffAndEmergency(params: {
  guestMessage: string;
  ragConfidenceScore: number;
  isLowRagConfidence: boolean;
  llmUncertain?: boolean;
}): HandoffDetectionResult {
  const text = params.guestMessage.trim();
  const reasons: HandoffReason[] = [];

  if (matchesAny(text, INJURY_MEDICAL_PATTERNS)) {
    reasons.push('injury_or_medical');
  }
  if (matchesAny(text, LEAK_UTILITY_PATTERNS)) {
    reasons.push('leak_or_utility');
  }
  if (matchesAny(text, LOCKOUT_PATTERNS)) {
    reasons.push('lockout');
  }
  if (matchesAny(text, EXPLICIT_HUMAN_PATTERNS)) {
    reasons.push('explicit_human');
  }
  if (reasons.length === 0 && (params.isLowRagConfidence || params.llmUncertain)) {
    reasons.push('low_ai_confidence');
  }

  if (reasons.length === 0) {
    return {
      triggered: false,
      requiresStaffTakeover: false,
      alertType: null,
      severity: 'info',
      reasons: [],
      summary: null,
    };
  }

  const isCritical =
    reasons.includes('injury_or_medical') ||
    reasons.includes('leak_or_utility') ||
    reasons.includes('lockout');

  const alertType: OpsAlertType = isCritical
    ? 'emergency_handoff'
    : reasons.includes('explicit_human')
      ? 'human_request'
      : 'low_confidence';

  const severity: OpsAlertSeverity = reasons.includes('injury_or_medical')
    ? 'critical'
    : isCritical
      ? 'critical'
      : reasons.includes('explicit_human')
        ? 'high'
        : 'medium';

  const summary = `Handoff triggered (${reasons.join(', ')}) — confidence=${params.ragConfidenceScore.toFixed(
    2
  )}`;

  return {
    triggered: true,
    requiresStaffTakeover: true,
    alertType,
    severity,
    reasons,
    summary,
  };
}

export function buildHandoffGuestNotice(
  language: Language,
  reasons: HandoffReason[]
): string {
  const isMedical = reasons.includes('injury_or_medical');
  const isEmergency =
    isMedical || reasons.includes('leak_or_utility') || reasons.includes('lockout');

  if (language === 'ar') {
    if (isMedical) {
      return '⚠️ تم تنبيه فريق عمليات TruStay بشكل عاجل وتم تحويل المحادثة لموظف مختص فوراً. للطوارئ الطبية العاجلة في دبي يرجى الاتصال بالإسعاف 998 أو الشرطة 999.';
    }
    if (isEmergency) {
      return '🚨 تم إرسال تنبيه عاجل إلى فريق عمليات TruStay وتم تحويل المحادثة لمتابعة فورية من أحد موظفينا. سيتواصل معك الفريق خلال دقائق.';
    }
    return '👤 تم إشعار فريق TruStay وتحويل محادثتك إلى أحد موظفي خدمة الضيوف للمساعدة المباشرة.';
  }

  if (language === 'fr') {
    if (isMedical) {
      return "⚠️ L'équipe d'urgence TruStay a été alertée immédiatement et reprend la conversation. Pour toute urgence médicale à Dubaï, appelez l'ambulance au 998 ou la police au 999.";
    }
    if (isEmergency) {
      return "🚨 Alerte prioritaire envoyée à l'équipe TruStay Operations. Un membre de notre équipe reprend votre dossier immédiatement.";
    }
    return "👤 J'ai alerté l'équipe TruStay et transféré votre conversation à un agent humain qui va vous répondre rapidement.";
  }

  if (language === 'hi') {
    if (isMedical) {
      return '⚠️ TruStay ऑपरेशंस टीम को तत्काल अलर्ट भेज दिया गया है और स्टाफ टेकओवर सक्रिय है। दुबई में चिकित्सा आपातकाल हेतु 998 (एम्बुलेंस) या 999 (पुलिस) पर कॉल करें।';
    }
    if (isEmergency) {
      return '🚨 TruStay ऑपरेशंस टीम को तत्काल आपातकालीन अलर्ट भेज दिया गया है। हमारे स्टाफ सदस्य तुरंत आपसे जुड़ रहे हैं।';
    }
    return '👤 मैंने TruStay ऑपरेशंस टीम को सूचित कर दिया है और आपकी चैट लाइव स्टाफ सहायता के लिए ट्रांसफर कर दी गई है।';
  }

  if (isMedical) {
    return '⚠️ TruStay Operations has been alerted with CRITICAL priority and a staff member is taking over this thread immediately. For urgent medical emergencies in Dubai, please call Ambulance 998 or Police 999 right away.';
  }
  if (isEmergency) {
    return '🚨 Urgent alert dispatched to TruStay Operations! This conversation has been escalated for immediate human staff takeover — our Dubai team will assist you right away.';
  }
  return '👤 I have notified TruStay Operations and marked this conversation for staff takeover so a human specialist can assist you directly.';
}
