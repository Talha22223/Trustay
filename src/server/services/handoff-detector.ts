import { HANDOFF_NOTICES_BY_LANGUAGE } from '@/lib/i18n/server-messages';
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

  const notices = HANDOFF_NOTICES_BY_LANGUAGE[language];
  if (isMedical) {
    return notices.medical;
  }
  if (isEmergency) {
    return notices.emergency;
  }
  return notices.human;
}
