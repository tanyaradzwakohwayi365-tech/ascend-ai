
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

async function runGroqFallback(
  groqKey: string,
  systemInstruction: string,
  messages: { role: 'user' | 'assistant'; content: string }[],
  singleInput: string
): Promise<string> {
  const groqMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: systemInstruction },
  ];

  if (singleInput.trim()) {
    groqMessages.push({ role: 'user', content: singleInput.trim() });
  } else {
    for (const m of messages.slice(-8)) {
      groqMessages.push({ role: m.role, content: m.content });
    }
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
      temperature: 0.4,
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || 'Backup AI engine failed.');
  }
  return data.choices?.[0]?.message?.content || 'No response generated.';
}

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    const groqKey = process.env.GROQ_API_KEY?.trim();

    if (!apiKey && !groqKey) {
      return NextResponse.json(
        { error: 'Please add GEMINI_API_KEY or GROQ_API_KEY in Vercel Environment Variables.' },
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
      deepResearch = false,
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
      deepResearch?: boolean;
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
        ? `LANGUAGE DIRECTIVE: Write your entire response fluently in ${preferredLanguage}.`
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
      }
    }
    if (Array.isArray(aiMemories) && aiMemories.length > 0) {
      contextParts.push(`LONG-TERM MEMORY:\n${aiMemories.map((f) => `- ${f}`).join('\n')}`);
    }

    const fullSystemInstruction = `${engine.systemInstruction}\n\n--- CONTEXT ---\n${contextParts.join('\n\n')}`;

    if (apiKey) {
      try {
        const ai = new GoogleGenAI({ apiKey });
        const buildLatestParts = (textPrompt: string) => {
          const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
          for (const att of attachments) {
            if (att.textContent) {
              parts.push({ text: `--- ${att.name || 'File'} ---\n${att.textContent}` });
            } else if (att.base64Data && att.mimeType) {
              parts.push({ inlineData: { mimeType: att.mimeType, data: att.base64Data } });
            }
          }
          parts.push({ text: textPrompt.trim() || 'Analyze the attached file(s).' });
          return parts;
        };

        const formattedContents = singleInput?.trim()
          ? [{ role: 'user', parts: buildLatestParts(singleInput) }]
          : messages.slice(-8).map((m, idx, arr) => ({
              role: m.role === 'assistant' ? 'model' : 'user',
              parts:
                idx === arr.length - 1 && m.role === 'user'
                  ? buildLatestParts(m.content)
                  : [{ text: m.content }],
            }));

        const activeModel = modelOverride?.trim() || ASCENDAI_TEXT_MODEL;
        const useGoogleSearch = engineId === 'research' || deepResearch;
        const modelConfig: Record<string, unknown> = {
          systemInstruction: fullSystemInstruction,
          temperature: engine.temperature,
          ...(useGoogleSearch ? { tools: [{ googleSearch: {} }] } : {}),
        };

        if (!stream || engineId === 'ats') {
          const response = await ai.models.generateContent({
            model: activeModel,
            contents: formattedContents,
            config: modelConfig,
          });
          return NextResponse.json({ text: response.text || 'No response generated.' });
        }

        const streamResponse = await ai.models.generateContentStream({
          model: activeModel,
          contents: formattedContents,
          config: modelConfig,
        });

        const encoder = new TextEncoder();
        const readable = new ReadableStream({
          async start(controller) {
            try {
              for await (const chunk of streamResponse) {
                if (chunk.text) controller.enqueue(encoder.encode(chunk.text));
              }
            } catch (err) {
              controller.error(err);
            } finally {
              controller.close();
            }
          },
        });

        return new Response(readable, {
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      } catch (geminiErr: unknown) {
        const msg = geminiErr instanceof Error ? geminiErr.message : '';
        if (groqKey && (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED'))) {
          const fallbackText = await runGroqFallback(
            groqKey,
            fullSystemInstruction,
            messages,
            singleInput
          );
          if (!stream || engineId === 'ats') {
            return NextResponse.json({ text: fallbackText });
          }
          return new Response(fallbackText, {
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
        }
        throw geminiErr;
      }
    }

    if (groqKey) {
      const text = await runGroqFallback(groqKey, fullSystemInstruction, messages, singleInput);
      if (!stream || engineId === 'ats') {
        return NextResponse.json({ text });
      }
      return new Response(text, {
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }

    return NextResponse.json({ error: 'No AI provider configured.' }, { status: 500 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'AI Engine failed.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

 
