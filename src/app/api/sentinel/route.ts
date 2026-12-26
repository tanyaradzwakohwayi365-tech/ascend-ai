
import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { AI_ENGINES } from '@/lib/prompts';
import { ASCENDAI_TEXT_MODEL } from '@/lib/aiConfig';

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ assessment: null }, { status: 200 });
    }

    const { email, attemptType, lockoutCount, lockoutSeconds } = await req.json();
    const sentinelEngine = AI_ENGINES.sentinel;
    const ai = new GoogleGenAI({ apiKey });

    const prompt = `Security Telemetry Event:
- Target Vault Email: ${email}
- Violation Type: ${attemptType}
- Lockout Escalation Level: #${lockoutCount}
- Active Cooldown Enforced: ${lockoutSeconds} seconds

Generate the 2-sentence AI Security Sentinel alert now.`;

    const response = await ai.models.generateContent({
      model: ASCENDAI_TEXT_MODEL,
      contents: prompt,
      config: {
        systemInstruction: sentinelEngine.systemInstruction,
        temperature: sentinelEngine.temperature,
        thinkingConfig: { thinkingBudget: 0 },
      },
    });

    return NextResponse.json({
      assessment: response.text?.trim() || null,
      engineName: sentinelEngine.name,
    });
  } catch {
    return NextResponse.json({ assessment: null }, { status: 200 });
  }
}

 
