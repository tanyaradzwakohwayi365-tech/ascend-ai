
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

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY is missing in environment variables.' },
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

    const latestText =
      singleInput?.trim() || messages[messages.length - 1]?.content || '';

    const verdict = await evaluateUserBehaviorAndScope(
      apiKey,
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
    const ai = new GoogleGenAI({ apiKey });

    const languageDirective =
      preferredLanguage && preferredLanguage !== 'Auto-Detect'
        ? `LANGUAGE DIRECTIVE: Write your entire response fluently in ${preferredLanguage}. (For ATS JSON, keep JSON keys in English while translating values into ${preferredLanguage}).`
        : `LANGUAGE DIRECTIVE: Automatically detect the language used by the user and respond fluently in that exact same language.`;

    const contextParts: string[] = [languageDirective];

    if (customSystemOverride?.trim()) {
      contextParts.push(`FOUNDER LIVE SYSTEM DIRECTIVE:\n${customSystemOverride.trim()}`);
    }

    // Isolate General Assistant from career resume/job context so chats never mix
    if (engineId !== 'general') {
      if (targetRole || experienceLevel) {
        contextParts.push(`CANDIDATE LEVEL & TARGET ROLE: ${experienceLevel} ${targetRole}`.trim());
      }
      if (masterResume?.trim()) {
        contextParts.push(`CANDIDATE MASTER PROFILE:\n${masterResume.trim()}`);
      }
      if (Array.isArray(projects) && projects.length > 0) {
        const formattedProjects = projects
          .map(
            (p, i) =>
              `${i + 1}. ${p.title}${p.techStack ? ` [${p.techStack}]` : ''}${p.link ? ` (${p.link})` : ''}: ${p.description}`
          )
          .join('\n');
        contextParts.push(`CANDIDATE PORTFOLIO PROJECTS:\n${formattedProjects}`);
      }
      if (jobDescription?.trim()) {
        contextParts.push(`TARGET JOB DESCRIPTION:\n${jobDescription.trim()}`);
      }
    }

    if (Array.isArray(aiMemories) && aiMemories.length > 0 && engineId !== 'memory-distiller') {
      contextParts.push(
        `LONG-TERM MEMORY ABOUT THIS USER:\n${aiMemories.map((f) => `- ${f}`).join('\n')}`
      );
    }

    if (attachments.some((a) => a.type === 'document' || a.type === 'link')) {
      contextParts.push(
        `FAST HIGH-QUALITY DOCUMENT DIRECTIVE: Extract and process the attached document(s)/link(s) accurately. Deliver clean, well-structured Markdown output immediately without introductory filler.`
      );
    }

    const fullSystemInstruction = `${engine.systemInstruction}\n\n--- CONTEXT ---\n${contextParts.join('\n\n')}`;

    const buildLatestParts = (textPrompt: string) => {
      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
      for (const att of attachments) {
        if ((att.type === 'link' || att.textContent) && att.textContent) {
          parts.push({
            text: `--- ATTACHED ${att.type.toUpperCase()}: ${att.name || 'Source'} ---\n${att.textContent}`,
          });
        } else if (att.base64Data && att.mimeType) {
          parts.push({
            inlineData: {
              mimeType: att.mimeType,
              data: att.base64Data,
            },
          });
        }
      }
      if (textPrompt.trim() && attachments.length > 0) {
        parts.push({
          text: `USER COMMAND FOR THE ATTACHED FILE(S)/MEDIA:\n${textPrompt.trim()}\n\nExecute this exact command thoroughly on the attached file(s) and output clean, well-structured results.`,
        });
      } else if (textPrompt.trim()) {
        parts.push({ text: textPrompt.trim() });
      } else if (attachments.length > 0) {
        parts.push({
          text: 'Read and analyze all attached file(s)/media thoroughly, verify relevance, and deliver a clean, structured result.',
        });
      }
      return parts;
    };

    let formattedContents: Array<{
      role: string;
      parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }>;
    }> = [];

    if (singleInput && singleInput.trim().length > 0) {
      formattedContents = [{ role: 'user', parts: buildLatestParts(singleInput) }];
    } else if (messages.length > 0) {
      formattedContents = messages.map((m, idx) => {
        const isLastUserMsg = idx === messages.length - 1 && m.role === 'user';
        return {
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: isLastUserMsg ? buildLatestParts(m.content) : [{ text: m.content }],
        };
      });
    } else if (attachments.length > 0) {
      formattedContents = [{ role: 'user', parts: buildLatestParts('') }];
    }

    const activeModel = modelOverride?.trim() || ASCENDAI_TEXT_MODEL;
    const useGoogleSearch = engineId === 'research' || engineId === 'general' || deepResearch;

    const modelConfig: Record<string, unknown> = {
      systemInstruction: fullSystemInstruction,
      temperature: engine.temperature,
      ...(useGoogleSearch
        ? { tools: [{ googleSearch: {} }] }
        : { thinkingConfig: { thinkingBudget: 0 } }),
    };

    if (!stream || engineId === 'ats' || engineId === 'memory-distiller') {
      const response = await ai.models.generateContent({
        model: activeModel,
        contents: formattedContents,
        config: modelConfig,
      });

      return NextResponse.json({
        text: response.text || 'No response generated.',
        engineName: engine.name,
        engineBadge: engine.badge,
      });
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
            const chunkText = chunk.text || '';
            if (chunkText) {
              controller.enqueue(encoder.encode(chunkText));
            }
          }
        } catch (err) {
          controller.error(err);
        } finally {
          controller.close();
        }
      },
    });

    return new Response(readable, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'AI Engine execution failed.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

 
