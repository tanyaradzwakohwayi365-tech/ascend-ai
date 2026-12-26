
import { NextRequest, NextResponse } from 'next/server';
import { isUnsafeUrlTarget } from '@/lib/contentGuard';

export async function POST(req: NextRequest) {
  try {
    const { url } = (await req.json()) as { url?: string };
    if (!url || !url.trim()) {
      return NextResponse.json({ error: 'Please provide a valid URL.' }, { status: 400 });
    }

    if (isUnsafeUrlTarget(url.trim())) {
      return NextResponse.json(
        { error: 'AI Security Guard: Restricted or invalid network URL blocked.' },
        { status: 403 }
      );
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(url.trim().startsWith('http') ? url.trim() : `https://${url.trim()}`);
    } catch {
      return NextResponse.json({ error: 'Invalid URL format.' }, { status: 400 });
    }

    if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
      return NextResponse.json({ error: 'Only HTTP/HTTPS links are supported.' }, { status: 400 });
    }

    const response = await fetch(parsedUrl.toString(), {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; AscendAIBot/1.0; +https://ascendai.app)',
        Accept: 'text/html,application/xhtml+xml,text/plain,application/json',
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      return NextResponse.json(
        { error: `Unable to read link (HTTP ${response.status}). Copy-paste text if site blocks bots.` },
        { status: 422 }
      );
    }

    const rawHtml = await response.text();
    const titleMatch = rawHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const pageTitle = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : parsedUrl.hostname;

    const cleanText = rawHtml
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 14000);

    if (!cleanText) {
      return NextResponse.json({ error: 'No readable text found at that URL.' }, { status: 422 });
    }

    return NextResponse.json({
      url: parsedUrl.toString(),
      title: pageTitle,
      content: cleanText,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch link content.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

 
