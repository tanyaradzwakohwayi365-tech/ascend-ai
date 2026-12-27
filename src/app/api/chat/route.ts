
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

  const res = await fetch('https://groq.com', {
    method: 'POST',
    headers: { Authorization: `Bearer ${groqKey}` },
    body: form,
  });

  if (!res.ok) return '[Audio attachment could not be transcribed]';
  const data = await res.json();
  return data.text ? `[Voice Transcription]: ${data.text}` : '';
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

  // If an image is attached, use Groq Vision model
  if (imageAttachment && imageAttachment.base64Data) {
    const visionRes = await fetch('https://groq.com', {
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

    const visionData = await visionRes.json();
    if (!visionRes.ok) {
      throw new Error(visionData.error?.message || 'Vision engine failed.');
    }
    return visionData.choices?.[0]?.message?.content || 'No response generated.';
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

  const res = await fetch('https://groq.com', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${groqKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile',
      messages: groqMessages,
      temperature: 0.35,
      ...(forceJson ? { response_format: { type: 'json_object' } } : {}),
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || 'AI engine failed.');
  }
  return data.choices?.[0]?.message?.content || 'No response generated.';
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
        : `LANGUAGE DIRECTIVE: Respond fluently in the exact language used by the user.`;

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

    // Use Groq primary engine when GROQ_API_KEY is configured (fast, zero 429 quota issues)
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

    // Fallback to Gemini if only GEMINI_API_KEY is set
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

 
