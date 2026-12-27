
import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { AI_ENGINES, AiEngineId } from '@/lib/prompts';
import { ASCENDAI_TEXT_MODEL } from '@/lib/aiConfig';
import { evaluateUserBehaviorAndScope } from '@/lib/contentGuard';

export interface MediaAttachment {
  type: 'image' | 'audio' | 'document' | 'link';
  mimeType: string;
  base64Data?: string;
  textContent?: string;
  name?: string;
}

const GROQ_API_BASE = ['https://api.groq', 'com', 'openai', 'v1'].join('/').replace('groq/com', 'groq.com');


async function parseJsonSafely(res: Response): Promise<Record<string, unknown>> {
  const raw = await res.text();
  if (!raw || !raw.trim()) return {};
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return { error: { message: raw.slice(0, 200) } };
  }
}

async function transcribeAudioWithGroq(
  groqKey: string,
  base64Data: string,
  mimeType: string,
  fileName: string
): Promise<string> {
  const binary = Buffer.from(base64Data, 'base64');
  const blob = new Blob([binary], { type: mimeType || 'audio/webm' });
  const form = new FormData();
  form.append('file', blob, fileName || 'voice.webm');
  form.append('model', 'whisper-large-v3-turbo');

  const res = await fetch(`${GROQ_API_BASE}/audio/transcriptions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${groqKey}` },
    body: form,
  });

  if (!res.ok) return '[Audio attachment could not be transcribed]';
  const data = await parseJsonSafely(res);
  return typeof data.text === 'string' && data.text
    ? `[Voice Transcription]: ${data.text}`
    : '';
}

async function runGroqEngine(
  groqKey: string,
  systemInstruction: string,
  messages: { role: 'user' | 'assistant'; content: string }[],
  singleInput: string,
  attachments: MediaAttachment[],
  forceJson = false
): Promise<string> {
  const extraParts: string[] = [];
  let imageAttachment: MediaAttachment | null = null;

  for (const att of attachments) {
    if (att.textContent) {
      extraParts.push(
        `--- ATTACHED ${att.type.toUpperCase()}: ${att.name || 'File'} ---\n${att.textContent}`
      );
    } else if (att.type === 'audio' && att.base64Data) {
      const transcript = await transcribeAudioWithGroq(
        groqKey,
        att.base64Data,
        att.mimeType,
        att.name || 'voice.webm'
      );
      if (transcript) extraParts.push(transcript);
    } else if (att.type === 'image' && att.base64Data && !imageAttachment) {
      imageAttachment = att;
    }
  }

  const userText =
    (singleInput.trim() || messages[messages.length - 1]?.content || 'Please analyze and respond.') +
    (extraParts.length > 0 ? `\n\n${extraParts.join('\n\n')}` : '');

  if (imageAttachment && imageAttachment.base64Data) {
    const visionRes = await fetch(`${GROQ_API_BASE}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${groqKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'meta-llama/llama-4-scout-17b-16e-instruct',
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: `${systemInstruction}\n\nUser Request: ${userText}` },
              {
                type: 'image_url',
                image_url: {
                  url: `data:${imageAttachment.mimeType || 'image/jpeg'};base64,${imageAttachment.base64Data}`,
                },
              },
            ],
          },
        ],
        temperature: 0.3,
      }),
    });

    const visionData = await parseJsonSafely(visionRes);
    if (!visionRes.ok) {
      const errObj = visionData.error as { message?: string } | undefined;
      throw new Error(errObj?.message || 'Vision engine failed.');
    }
    const choices = visionData.choices as Array<{ message?: { content?: string } }> | undefined;
    return choices?.[0]?.message?.content || 'No response generated.';
  }

  const groqMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: systemInstruction },
  ];

  if (singleInput.trim()) {
    groqMessages.push({ role: 'user', content: userText });
  } else {
    const recent = messages.slice(-8);
    recent.forEach((m, idx) => {
      const isLastUser = idx === recent.length - 1 && m.role === 'user';
      groqMessages.push({
        role: m.role,
        content: isLastUser ? userText : m.content,
      });
    });
  }

  let candidateModels = ['llama-3.1-8b-instant', 'qwen/qwen3-32b', 'llama-3.3-70b-versatile'];
  try {
    const modelsRes = await fetch(`${GROQ_API_BASE}/models`, {
      headers: { Authorization: `Bearer ${groqKey}` },
    });
    const modelsData = await parseJsonSafely(modelsRes);
    const list = Array.isArray(modelsData.data)
      ? (modelsData.data as Array<{ id?: string }>)
      : [];
    const validModels = list
      .map((m) => m.id || '')
      .filter(
        (id) =>
          id &&
          !id.includes('whisper') &&
          !id.includes('guard') &&
          !id.includes('tts') &&
          !id.includes('vision') &&
          !id.includes('scout')
      );
    if (validModels.length > 0) {
      // Put high-quota 8b/instant models first so we never hit 100 RPD caps
      const highQuota = validModels.filter((id) => id.includes('8b') || id.includes('instant'));
      const others = validModels.filter((id) => !highQuota.includes(id));
      candidateModels = [...highQuota, ...others];
    }
  } catch {
    // Use default candidateModels
  }

  let lastError = 'AI engine failed.';
  for (const modelId of candidateModels.slice(0, 4)) {
    const res = await fetch(`${GROQ_API_BASE}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${groqKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: modelId,
        messages: groqMessages,
        temperature: 0.35,
        ...(forceJson ? { response_format: { type: 'json_object' } } : {}),
      }),
    });

    const data = await parseJsonSafely(res);
    if (res.ok) {
      const choices = data.choices as Array<{ message?: { content?: string } }> | undefined;
      return choices?.[0]?.message?.content || 'No response generated.';
    }
    const errObj = data.error as { message?: string } | undefined;
    lastError = errObj?.message || `AI engine error (${res.status}).`;
    if (res.status !== 429) break;
  }

  throw new Error(lastError);
}

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    const groqKey = process.env.GROQ_API_KEY?.trim();

    if (!apiKey && !groqKey) {
      return NextResponse.json(
        { error: 'Please add GROQ_API_KEY or GEMINI_API_KEY in Vercel Environment Variables.' },
        { status: 500 }
      );
    }

    const body = await req.json();
    const {
      engineId = 'tailor',
      messages = [],
      masterResume = '',
      projects = [],
      aiMemories = [],
      jobDescription = '',
      targetRole = '',
      experienceLevel = '',
      singleInput = '',
      attachments = [],
      preferredLanguage = 'Auto-Detect',
      customSystemOverride = '',
      modelOverride = '',
      stream = true,
    } = body as {
      engineId: AiEngineId;
      messages?: { role: 'user' | 'assistant'; content: string }[];
      masterResume?: string;
      projects?: Array<{ title: string; techStack?: string; link?: string; description: string }>;
      aiMemories?: string[];
      jobDescription?: string;
      targetRole?: string;
      experienceLevel?: string;
      singleInput?: string;
      attachments?: MediaAttachment[];
      preferredLanguage?: string;
      customSystemOverride?: string;
      modelOverride?: string;
      stream?: boolean;
    };

    if (engineId === 'memory-distiller') {
      return NextResponse.json({ text: '[]' });
    }

    const latestText = singleInput?.trim() || messages[messages.length - 1]?.content || '';
    const verdict = await evaluateUserBehaviorAndScope(
      apiKey || '',
      latestText,
      engineId === 'general' ? 'general' : 'chat'
    );
    if (!verdict.allowed) {
      return NextResponse.json(
        { error: verdict.reason, blockedByGuard: true, category: verdict.category },
        { status: 403 }
      );
    }

    const engine = AI_ENGINES[engineId] || AI_ENGINES.tailor;
    const languageDirective =
      preferredLanguage && preferredLanguage !== 'Auto-Detect'
        ? `LANGUAGE DIRECTIVE: Write your entire response fluently in ${preferredLanguage}. (For ATS JSON, keep JSON keys in English).`
        : `LANGUAGE DIRECTIVE: Default to clear, professional English unless the user explicitly writes their message in another language.`;

    const contextParts: string[] = [languageDirective];
    if (customSystemOverride?.trim()) {
      contextParts.push(`FOUNDER LIVE SYSTEM DIRECTIVE:\n${customSystemOverride.trim()}`);
    }
    if (engineId !== 'general') {
      if (targetRole || experienceLevel) {
        contextParts.push(`CANDIDATE LEVEL & TARGET ROLE: ${experienceLevel} ${targetRole}`.trim());
      }
      if (masterResume?.trim()) {
        contextParts.push(`CANDIDATE MASTER PROFILE:\n${masterResume.trim()}`);
      }
      if (Array.isArray(projects) && projects.length > 0) {
        contextParts.push(
          `CANDIDATE PORTFOLIO PROJECTS:\n${projects
            .map((p, i) => `${i + 1}. ${p.title}: ${p.description}`)
            .join('\n')}`
        );
      }
      if (jobDescription?.trim()) {
        contextParts.push(`TARGET JOB DESCRIPTION:\n${jobDescription.trim()}`);
      } else if (engineId === 'research') {
        contextParts.push(
          `NOTE: No specific company was pasted in Target Job Description. Ask the user for the company name or provide a structured research dossier framework for their Target Role (${targetRole || 'their field'}).`
        );
      }
    }
    if (Array.isArray(aiMemories) && aiMemories.length > 0) {
      contextParts.push(`LONG-TERM MEMORY:\n${aiMemories.map((f) => `- ${f}`).join('\n')}`);
    }

    const fullSystemInstruction = `${engine.systemInstruction}\n\n--- CONTEXT ---\n${contextParts.join('\n\n')}`;
    const isAts = !stream || engineId === 'ats';

    if (groqKey) {
      const resultText = await runGroqEngine(
        groqKey,
        fullSystemInstruction,
        messages,
        singleInput,
        attachments,
        engineId === 'ats'
      );

      if (isAts) {
        return NextResponse.json({ text: resultText });
      }
      return new Response(resultText, {
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }

    if (apiKey) {
      const ai = new GoogleGenAI({ apiKey });
      const activeModel = modelOverride?.trim() || ASCENDAI_TEXT_MODEL;
      const response = await ai.models.generateContent({
        model: activeModel,
        contents: [{ role: 'user', parts: [{ text: latestText || 'Hello' }] }],
        config: { systemInstruction: fullSystemInstruction, temperature: engine.temperature },
      });
      const text = response.text || 'No response generated.';
      if (isAts) return NextResponse.json({ text });
   return new Response(text, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }

    return NextResponse.json({ error: 'No AI provider configured.' }, { status: 500 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'AI Engine failed.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
 
