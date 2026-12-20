import { NextResponse } from 'next/server';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { checkRateLimit, rateLimitResponse, RATE_LIMITS } from '@/lib/rate-limit';
import { loadAiConfig } from '@/lib/ai/config';
import { generateReply } from '@/lib/ai/generate';
import { AiError, type AiConfig, type ChatMessage } from '@/lib/ai/types';
import type { PilotSlug } from '@/lib/pilots/pilots';
import { buildPilotSystemPrompt } from '@/lib/pilots/demo-data';
import {
  checkGuardrails,
  extractLead,
  PILOT_DEMO_DAILY_CAP,
  PILOT_DEMO_INPUT_LIMIT,
  PILOT_DEMO_SESSION_LIMIT,
} from '@/lib/pilots/guardrails';

/**
 * POST /api/pilots/chat — working DEMO assistants (preview only).
 *
 * Isolated from the inbox/agent hot paths: no WhatsApp send, no
 * conversation rows, no knowledge-base reads. Authenticated users only.
 *
 * AI source, in order:
 *  1. Server env PILOTS_DEMO_GEMINI_API_KEY (Gemini free tier, demo only)
 *  2. The signed-in account's own configured AI key (BYOK, as in prod)
 *  3. Neither → honest "key not configured" reply; guardrail handoffs
 *     still work. We never fake an AI answer.
 *
 * Daily cap: per-user counter kept in server memory (resets on deploy /
 * instance recycle) and mirrored in the client's localStorage. That is
 * enough for a demo; a real pilot enforces the cap in the database.
 */

const SLUGS: PilotSlug[] = [
  'clinic-front-desk',
  'school-admissions',
  'real-estate-follow-up',
];

const GEMINI_OPENAI_BASE = 'https://generativelanguage.googleapis.com/v1beta/openai';
const DEFAULT_DEMO_MODEL = 'gemini-3.5-flash-lite';

// userId:yyyy-mm-dd -> AI calls today (demo cap counter).
const dailyCalls = new Map<string, number>();

function todayKey(userId: string): string {
  return `${userId}:${new Date().toISOString().slice(0, 10)}`;
}

export async function POST(request: Request) {
  try {
    const { supabase, accountId, userId } = await requireRole('agent');

    const limit = checkRateLimit(`pilots-demo:${userId}`, RATE_LIMITS.aiDraft);
    if (!limit.success) return rateLimitResponse(limit);

    const body = await request.json().catch(() => null);
    const slug = body?.slug as PilotSlug;
    if (!SLUGS.includes(slug)) {
      return NextResponse.json({ error: 'Unknown pilot' }, { status: 400 });
    }
    const rawMessages = Array.isArray(body?.messages) ? body.messages : null;
    if (!rawMessages) {
      return NextResponse.json({ error: 'messages required' }, { status: 400 });
    }
    const messages: ChatMessage[] = rawMessages
      .filter(
        (m: unknown): m is ChatMessage =>
          !!m &&
          typeof m === 'object' &&
          ((m as ChatMessage).role === 'user' ||
            (m as ChatMessage).role === 'assistant') &&
          typeof (m as ChatMessage).content === 'string' &&
          (m as ChatMessage).content.trim().length > 0,
      )
      .map((m: ChatMessage) => ({
        role: m.role,
        content: m.content.slice(0, PILOT_DEMO_INPUT_LIMIT),
      }))
      .slice(-PILOT_DEMO_SESSION_LIMIT * 2);

    const userMessages = messages.filter((m) => m.role === 'user').map((m) => m.content);
    const lastUser = userMessages[userMessages.length - 1];
    if (!lastUser) {
      return NextResponse.json({ error: 'No user message' }, { status: 400 });
    }
    const lead = extractLead(slug, userMessages);
    const used = dailyCalls.get(todayKey(userId)) ?? 0;
    const usage = { used, cap: PILOT_DEMO_DAILY_CAP };

    // 1) Deterministic guardrails first — handoff triggers never reach AI.
    const guardrail = checkGuardrails(slug, lastUser);
    if (guardrail.handoff) {
      return NextResponse.json({
        reply: guardrail.reply,
        handoff: true,
        handoffReason: guardrail.reason,
        source: 'guardrail',
        lead,
        usage,
      });
    }

    // 2) Session limit.
    if (userMessages.length > PILOT_DEMO_SESSION_LIMIT) {
      return NextResponse.json({
        reply:
          'DEMO session limit reached. Please reset the demo to start a fresh conversation — a human would take over from here in a real pilot.',
        handoff: true,
        handoffReason: 'session-limit',
        source: 'cap',
        lead,
        usage,
      });
    }

    // 3) Daily cost cap — enforced before any AI call.
    if (used >= PILOT_DEMO_DAILY_CAP) {
      return NextResponse.json({
        reply:
          'DEMO daily AI cap reached, so the assistant has stopped replying and handed this chat to a human. This is the cost-cap stop rule working as designed.',
        handoff: true,
        handoffReason: 'daily-cap',
        source: 'cap',
        lead,
        usage,
      });
    }

    // 4) Resolve AI config: demo env key first, then account BYOK.
    let config: AiConfig | null = null;
    const demoKey = process.env.PILOTS_DEMO_GEMINI_API_KEY;
    if (demoKey) {
      config = {
        provider: 'openai_compatible',
        model: process.env.PILOTS_DEMO_GEMINI_MODEL || DEFAULT_DEMO_MODEL,
        baseUrl: GEMINI_OPENAI_BASE,
        apiKey: demoKey,
        systemPrompt: null,
        isActive: true,
        autoReplyEnabled: false,
        autoReplyMaxPerConversation: 0,
        handoffAgentId: null,
        embeddingsApiKey: null,
      };
    } else {
      config = await loadAiConfig(supabase, accountId, {
        requireActive: false,
      }).catch(() => null);
    }

    if (!config) {
      return NextResponse.json({
        reply:
          'DEMO setup pending: no AI key is configured for this demo yet, so I cannot answer with real AI. Add PILOTS_DEMO_GEMINI_API_KEY in Vercel (Preview) or configure your account AI key, then try again. Handoff questions above still work.',
        handoff: false,
        source: 'key-missing',
        lead,
        usage,
      });
    }

    const { text, handoff } = await generateReply({
      config,
      systemPrompt: buildPilotSystemPrompt(slug),
      messages,
    });
    const nextUsed = used + 1;
    dailyCalls.set(todayKey(userId), nextUsed);

    return NextResponse.json({
      reply: text || 'Hello! Could you please repeat that? (DEMO)',
      handoff,
      handoffReason: handoff ? 'ai-unsure' : undefined,
      source: 'ai',
      lead,
      usage: { used: nextUsed, cap: PILOT_DEMO_DAILY_CAP },
    });
  } catch (err) {
    if (err instanceof AiError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status },
      );
    }
    return toErrorResponse(err);
  }
}
