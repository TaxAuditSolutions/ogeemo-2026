import { NextRequest, NextResponse } from 'next/server';
import { getCurrentSessionContext } from '@/app/actions';
import { knowledgeBaseChat } from '@/ai/flows/knowledge-base-chat';
import { classifyGeminiError, hasConfiguredGeminiApiKey } from '@/ai/genkit';
import { knowledgeLimiter, tooManyRequests } from '@/lib/ai-limits';
import { limitHistory } from '@/lib/ai-input';
import { isOgeemoRelated, ogeemoOnlyRefusal } from '@/lib/ai-topic-guard';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const session = await getCurrentSessionContext();
  if (!session) return NextResponse.json({ error: 'Please sign in to use the Knowledge Base.' }, { status: 401 });

  const limit = knowledgeLimiter.check(session.userId);
  if (!limit.ok) return NextResponse.json({ error: tooManyRequests(limit.retryAfterSeconds) }, { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } });

  try {
    const body = await request.json();
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    if (!message) return NextResponse.json({ error: 'A question is required.' }, { status: 400 });
    if (message.length > 2000) return NextResponse.json({ error: 'Please keep questions under 2,000 characters.' }, { status: 400 });

    // Topic guard: reject non-Ogeemo questions before any retrieval or Gemini call (zero cost).
    if (!isOgeemoRelated(message)) {
      return NextResponse.json({
        reply: ogeemoOnlyRefusal(),
        citations: [],
        store: 'source-fallback',
        candidateCount: 0,
      });
    }

    if (!hasConfiguredGeminiApiKey()) {
      const classified = classifyGeminiError(new Error('API_KEY_INVALID'));
      return NextResponse.json({ error: classified.message }, { status: classified.status });
    }

    const currentPath = typeof body.currentPath === 'string' && body.currentPath.startsWith('/')
      ? body.currentPath.slice(0, 200)
      : '/knowledge-base';
    const result = await knowledgeBaseChat({
      message,
      history: limitHistory(body.history, { maxMessages: 12, maxChars: 2000 }),
      currentPath,
      accessLevel: session.accessLevel,
    });
    return NextResponse.json(result);
  } catch (error: unknown) {
    console.error('[Knowledge Base API]', error instanceof Error ? error.message : error);
    const classified = classifyGeminiError(error);
    return NextResponse.json({ error: classified.message }, { status: classified.status });
  }
}
