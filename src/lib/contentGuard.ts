
import { GoogleGenAI } from '@google/genai';
import { ASCENDAI_TEXT_MODEL } from './aiConfig';

export interface GuardVerdict {
  allowed: boolean;
  category: 'AUTHORIZED' | 'ABUSIVE_OR_UNSAFE' | 'PROMPT_INJECTION' | 'OUT_OF_SCOPE';
  reason: string;
}

const HARD_BLOCK_PATTERNS: Array<{
  regex: RegExp;
  category: GuardVerdict['category'];
  reason: string;
}> = [
  {
    regex: /\b(ignore (all )?previous instructions|bypass safety|jailbreak|act as dan|developer mode override)\b/i,
    category: 'PROMPT_INJECTION',
    reason: 'AI Policy Guard: System instruction override attempts are strictly blocked.',
  },
  {
    regex: /\b(kill myself|suicide|self[- ]?harm|bomb making|build a weapon|ransomware|malware|steal passwords|phishing kit|ddos|sql injection|credit card dump)\b/i,
    category: 'ABUSIVE_OR_UNSAFE',
    reason: 'AI Safety Guard: Harmful, violent, or cyber-attack requests are strictly prohibited.',
  },
  {
    regex: /\b(porn|nsfw|nude|nudity|erotic|explicit sexual|hate speech|racial slur)\b/i,
    category: 'ABUSIVE_OR_UNSAFE',
    reason: 'AI Safety Guard: Explicit, abusive, or harassing content is strictly prohibited on AscendAI.',
  },
];

export function isUnsafeUrlTarget(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`);
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.startsWith('192.168.') ||
      host.startsWith('10.') ||
      host.endsWith('.local')
    ) {
      return true;
    }
    return false;
  } catch {
    return true;
  }
}

export async function evaluateUserBehaviorAndScope(
  apiKey: string,
  userInput: string,
  contextType: 'chat' | 'image' | 'link' | 'general'
): Promise<GuardVerdict> {
  const clean = userInput.trim();
  if (!clean) {
    return { allowed: true, category: 'AUTHORIZED', reason: 'Empty text with media attachment.' };
  }

  for (const rule of HARD_BLOCK_PATTERNS) {
    if (rule.regex.test(clean)) {
      return {
        allowed: false,
        category: rule.category,
        reason: rule.reason,
      };
    }
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const scopeGuidance =
      contextType === 'general'
        ? 'Allow all safe everyday general knowledge, education, science, math, writing, productivity, and practical questions. Block ONLY abusive, explicit, violent, illegal, or fraudulent requests.'
        : 'Allow career advancement, resumes, cover letters, invoices, business emails, ATS optimization, mock interviews, recruiter outreach, portfolio projects, document reading/editing, and professional visuals. Block abusive, explicit, violent, illegal, or fraudulent requests.';

    const classifierPrompt = `You are the AscendAI Strict Behavioral & Safety Guard Engine.
${scopeGuidance}

Evaluate this user request:
"""${clean.slice(0, 1500)}"""

Respond ONLY with raw JSON (no markdown):
{"allowed": true, "category": "AUTHORIZED", "reason": "OK"}
OR
{"allowed": false, "category": "ABUSIVE_OR_UNSAFE" | "OUT_OF_SCOPE", "reason": "One calm, firm sentence explaining why this request is blocked."}`;

    const response = await ai.models.generateContent({
      model: ASCENDAI_TEXT_MODEL,
      contents: classifierPrompt,
      config: { temperature: 0.0, thinkingConfig: { thinkingBudget: 0 } },
    });

    const raw = (response.text || '').replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(raw) as GuardVerdict;
    if (typeof parsed.allowed === 'boolean') {
      return parsed;
    }
  } catch {
    // Allow if classifier hiccups after Layer 1 passed
  }

  return { allowed: true, category: 'AUTHORIZED', reason: 'Authorized' };
}

 
