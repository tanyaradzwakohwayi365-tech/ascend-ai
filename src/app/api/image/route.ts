import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { ASCENDAI_IMAGE_MODEL } from '@/lib/aiConfig';
import { evaluateUserBehaviorAndScope } from '@/lib/contentGuard';

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    const {
      action = 'generate',
      prompt = '',
      sourceImageBase64 = '',
      sourceMimeType = 'image/png',
    } = (await req.json()) as {
      action: 'generate' | 'edit';
      prompt: string;
      sourceImageBase64?: string;
      sourceMimeType?: string;
    };

    if (!prompt.trim()) {
      return NextResponse.json({ error: 'Please enter an image prompt.' }, { status: 400 });
    }

    const verdict = await evaluateUserBehaviorAndScope(apiKey || '', prompt, 'image');
    if (!verdict.allowed) {
      return NextResponse.json(
        { error: verdict.reason, blockedByGuard: true, category: verdict.category },
        { status: 403 }
      );
    }

    // 1. Try Google Imagen / Gemini first if key has active quota
    if (apiKey) {
      try {
        const ai = new GoogleGenAI({ apiKey });
        if (action === 'generate') {
          const response = await ai.models.generateImages({
            model: ASCENDAI_IMAGE_MODEL,
            prompt: prompt.trim(),
            config: {
              numberOfImages: 1,
              aspectRatio: '1:1',
            },
          });

          const generated = response.generatedImages?.[0]?.image?.imageBytes;
          if (generated) {
            return NextResponse.json({
              imageBase64: generated,
              mimeType: 'image/png',
            });
          }
        } else if (action === 'edit' && sourceImageBase64) {
          const response = await ai.models.generateContent({
            model: 'gemini-3.5-flash-lite',
            contents: [
              {
                role: 'user',
                parts: [
                  { inlineData: { mimeType: sourceMimeType, data: sourceImageBase64 } },
                  { text: `Edit this image cleanly: ${prompt.trim()}` },
                ],
              },
            ],
          });

          const parts = response.candidates?.[0]?.content?.parts || [];
          for (const part of parts) {
            if (part.inlineData?.data) {
              return NextResponse.json({
                imageBase64: part.inlineData.data,
                mimeType: part.inlineData.mimeType || 'image/png',
              });
            }
          }
        }
      } catch {
        // Fall through to client-side free image URL
      }
    }

    // 2. Return direct Pollinations URL for browser-side rendering (avoids Vercel server fetch block)
    const encodedPrompt = encodeURIComponent(prompt.trim());
    const directUrl = `https://pollinations.ai{encodedPrompt}?width=1024&height=1024&nologo=true&seed=${Date.now()}`;

    return NextResponse.json({
      imageUrl: directUrl,
      prompt: prompt.trim(),
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Image studio error.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

 
