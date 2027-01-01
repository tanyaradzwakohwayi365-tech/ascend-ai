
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
void mimeType;
  void fileName;
  const binary = Buffer.from(base64Data, 'base64');
  const blob = new Blob([binary], { type: 'audio/webm' });
  const form = new FormData();
  form.append('file', blob, 'voice.webm');
  form.append('model', 'whisper-large-v3-turbo');
  form.append('response_format', 'verbose_json');
  form.append('temperature', '0');

  const res = await fetch(`${GROQ_API_BASE}/audio/transcriptions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${groqKey}` },
    body: form,
  });

  if (!res.ok) return '[Audio attachment could not be transcribed]';
  const data = await parseJsonSafely(res);
  const segments = Array.isArray(data.segments)
    ? (data.segments as Array<{ no_speech_prob?: number }>)
    : [];
  const avgNoSpeech =
    segments.length > 0
      ? segments.reduce((acc, s) => acc + (s.no_speech_prob || 0), 0) / segments.length
      : 0;
  const cleanText = typeof data.text === 'string' ? data.text.trim() : '';

   const lowerClean = cleanText.toLowerCase().replace(/[.!?,]/g, '').trim();
  const silenceHallucinations = ['thank you', 'thanks for watching', 'you', 'bye', 'subtitles by'];
  if (!cleanText || avgNoSpeech > 0.45 || silenceHallucinations.includes(lowerClean)) {
    return '[Voice Transcription: No speech or words were detected in this audio recording (it was silent).]';
  }

  return '[Voice Transcription from User]: "' + cleanText + '"';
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

   const candidateModels = [
    'groq/compound',
    'groq/compound-mini',
    'llama-3.3-70b-versatile',
    'openai/gpt-oss-120b',
  ];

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
      const text = choices?.[0]?.message?.content?.trim();
      if (text) return text;
      lastError = 'Model returned empty content.';
      continue;
    }
    const errObj = data.error as { message?: string } | undefined;
    lastError = errObj?.message || `AI engine error (${res.status}).`;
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

    const currentDateStr = new Date().toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    const fullSystemInstruction = `CURRENT DATE & REAL-TIME AWARENESS: Today is ${currentDateStr}. You have live Google Search access—never claim your knowledge cutoff is 2023 or 2024; always use live web facts for current people, news, prices, and events.\n\n${engine.systemInstruction}\n\n--- CONTEXT ---\n${contextParts.join('\n\n')}`;

    const isAts = !stream || engineId === 'ats';
  if (apiKey) {
      try {
        const ai = new GoogleGenAI({ apiKey });
        const contents: Array<{
          role: 'user' | 'model';
          parts: Array<{ text?: string; inlineData?: { data: string; mimeType: string } }>;
        }> = [];

        if (singleInput.trim()) {
          contents.push({ role: 'user', parts: [{ text: singleInput.trim() }] });
        } else {
          for (const m of messages.slice(-10)) {
            contents.push({
              role: m.role === 'assistant' ? 'model' : 'user',
              parts: [{ text: m.content }],
            });
          }
        }

        if (Array.isArray(attachments) && attachments.length > 0 && contents.length > 0) {
          const lastMsg = contents[contents.length - 1];
          for (const att of attachments) {
            if (att.base64Data && att.mimeType) {
              lastMsg.parts.push({
                inlineData: { data: att.base64Data, mimeType: att.mimeType },
              });
            } else if (att.textContent) {
              lastMsg.parts.push({
                text: `\n[Attached ${att.name || att.type}]:\n${att.textContent}`,
              });
            }
          }
        }

          const requestedModel = (modelOverride || '').trim();
        const geminiModel = requestedModel.startsWith('gemini-')
          ? requestedModel
          : 'gemini-2.5-flash';

        let geminiText = '';
        let geminiErrorNote = '';

        try {
          const geminiRes = await ai.models.generateContent({
            model: geminiModel,
            contents,
            config: {
              systemInstruction: fullSystemInstruction,
              temperature: 0.2,
              ...(isAts
                ? { responseMimeType: 'application/json' }
                : { tools: [{ googleSearch: {} }] }),
            },
          });
          geminiText = (geminiRes.text || '').trim();
        } catch (err1: unknown) {
          geminiErrorNote = err1 instanceof Error ? err1.message : String(err1);
          try {
            const fallbackGemini = await ai.models.generateContent({
              model: 'gemini-2.5-flash',
              contents,
              config: {
                systemInstruction: fullSystemInstruction,
                temperature: 0.2,
                ...(isAts ? { responseMimeType: 'application/json' } : {}),
              },
            });
            geminiText = (fallbackGemini.text || '').trim();
          } catch (err2: unknown) {
            const msg2 = err2 instanceof Error ? err2.message : String(err2);
            geminiErrorNote = `${geminiErrorNote} | ${msg2}`;
          }
        }

        if (geminiText) {
          if (isAts) {
            return NextResponse.json({ text: geminiText });
          }
          return new Response(geminiText, {
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
        }

        if (geminiErrorNote) {
          console.error('[AscendAI Gemini Fallback]:', geminiErrorNote);
        }
      } catch {
        // Fall through to Groq backup
      }
  }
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
 
