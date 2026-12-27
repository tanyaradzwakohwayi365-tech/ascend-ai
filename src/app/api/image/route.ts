import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { ASCENDAI_IMAGE_MODEL } from '@/lib/aiConfig';
import { evaluateUserBehaviorAndScope } from '@/lib/contentGuard';

const AI_HORDE_BASE = ['https://stablehorde', 'net/api/v2'].join('.');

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

    // 1. Try Google Imagen / Gemini if key has active quota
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
        // Fall through to 100% free AI Horde (no credit card required)
      }
    }

    // 2. 100% Free AI Horde Community Stable Diffusion (Zero Credit Card / Anonymous Key)
    const submitRes = await fetch(`${AI_HORDE_BASE}/generate/async`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: '0000000000',
        'Client-Agent': 'AscendAI:1.0:founder@ascendai.app',
      },
      body: JSON.stringify({
        prompt: prompt.trim(),
        params: {
          width: 512,
          height: 512,
          steps: 20,
          n: 1,
        },
        nsfw: false,
        censor_nsfw: true,
        r2: false,
      }),
    });

    if (!submitRes.ok) {
      const errText = await submitRes.text();
      return NextResponse.json(
        { error: `Image queue busy (${submitRes.status}): ${errText.slice(0, 120)}` },
        { status: 502 }
      );
    }

    const { id } = (await submitRes.json()) as { id?: string };
    if (!id) {
      return NextResponse.json({ error: 'Could not queue image job.' }, { status: 502 });
    }

    // Poll up to ~25 seconds for the free worker to finish rendering
    for (let i = 0; i < 24; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      const statusRes = await fetch(`${AI_HORDE_BASE}/generate/status/${id}`, {
        headers: { 'Client-Agent': 'AscendAI:1.0:founder@ascendai.app' },
      });
      if (!statusRes.ok) continue;

      const statusData = (await statusRes.json()) as {
        done?: boolean;
        faulted?: boolean;
        generations?: Array<{ img?: string }>;
      };

      if (statusData.faulted) {
        return NextResponse.json({ error: 'Worker faulted—please try again.' }, { status: 502 });
      }

      if (statusData.done && statusData.generations?.[0]?.img) {
        return NextResponse.json({
          imageBase64: statusData.generations[0].img,
          mimeType: 'image/webp',
        });
      }
    }

    return NextResponse.json(
      { error: 'Free image workers are busy—please click Create Image with AI again in a few seconds.' },
      { status: 504 }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Image studio error.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

 
