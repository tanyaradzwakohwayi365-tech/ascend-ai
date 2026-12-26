
import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { ASCENDAI_TEXT_MODEL, ASCENDAI_IMAGE_MODEL } from '@/lib/aiConfig';
import { evaluateUserBehaviorAndScope } from '@/lib/contentGuard';

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY is missing in .env.local' },
        { status: 500 }
      );
    }

    const body = await req.json();
    const {
      action = 'generate',
      prompt = '',
      sourceImageBase64 = '',
      sourceMimeType = 'image/png',
    } = body as {
      action: 'generate' | 'edit';
      prompt: string;
      sourceImageBase64?: string;
      sourceMimeType?: string;
    };

    if (!prompt.trim()) {
      return NextResponse.json({ error: 'Please enter an image prompt.' }, { status: 400 });
    }

    const verdict = await evaluateUserBehaviorAndScope(apiKey, prompt, 'image');
    if (!verdict.allowed) {
      return NextResponse.json(
        { error: verdict.reason, blockedByGuard: true, category: verdict.category },
        { status: 403 }
      );
    }

    const ai = new GoogleGenAI({ apiKey });

    let finalPrompt = prompt.trim();
    if (action === 'edit' && sourceImageBase64) {
      const visionSynthesis = await ai.models.generateContent({
        model: ASCENDAI_TEXT_MODEL,
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType: sourceMimeType,
                  data: sourceImageBase64,
                },
              },
              {
                text: `Describe the subject and composition of this image in detail, and seamlessly incorporate this requested edit: "${prompt.trim()}". Output ONLY a single, detailed image-generation prompt (max 90 words) with no conversational filler.`,
              },
            ],
          },
        ],
        config: { temperature: 0.3, thinkingConfig: { thinkingBudget: 0 } },
      });

      if (visionSynthesis.text?.trim()) {
        finalPrompt = visionSynthesis.text.trim();
      }
    }

    const imageResponse = await ai.models.generateImages({
      model: ASCENDAI_IMAGE_MODEL,
      prompt: finalPrompt,
      config: {
        numberOfImages: 1,
        outputMimeType: 'image/png',
        aspectRatio: '1:1',
      },
    });

    const generated = imageResponse.generatedImages?.[0]?.image?.imageBytes;
    if (!generated) {
      return NextResponse.json(
        { error: 'Image engine did not return an image. Try a clearer prompt.' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      imageBase64: generated,
      mimeType: 'image/png',
      appliedPrompt: finalPrompt,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'AI Image Engine failed.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

 
