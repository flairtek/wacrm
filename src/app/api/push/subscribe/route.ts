// ============================================================
// /api/push/subscribe — register/unregister this device for Web
// Push alerts (new inbound WhatsApp messages, app closed).
//
// Session-authenticated; account_id/user_id are stamped from the
// session, never trusted from the body. Writes use the
// service-role client (RLS on push_subscriptions is the guard for
// direct dashboard reads). Endpoint is unique per device, so POST
// upserts — re-enabling on the same device refreshes the row and
// re-homes it if a different member signed in on that device.
// ============================================================

import { NextResponse } from 'next/server';

import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { supabaseAdmin } from '@/lib/automations/admin-client';

function parseSubscription(body: unknown): {
  endpoint: string;
  p256dh: string;
  auth: string;
} | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  const endpoint = typeof b.endpoint === 'string' ? b.endpoint : '';
  const keys = (b.keys ?? {}) as Record<string, unknown>;
  const p256dh = typeof keys.p256dh === 'string' ? keys.p256dh : '';
  const auth = typeof keys.auth === 'string' ? keys.auth : '';
  // Push endpoints are always https URLs from the push service.
  if (!endpoint.startsWith('https://') || !p256dh || !auth) return null;
  return { endpoint, p256dh, auth };
}

export async function POST(request: Request) {
  let ctx;
  try {
    ctx = await requireRole('viewer');
  } catch (err) {
    return toErrorResponse(err);
  }

  const body = await request.json().catch(() => null);
  const sub = parseSubscription(body);
  if (!sub) {
    return NextResponse.json(
      { error: 'Invalid push subscription' },
      { status: 400 }
    );
  }

  const { error } = await supabaseAdmin()
    .from('push_subscriptions')
    .upsert(
      {
        account_id: ctx.accountId,
        user_id: ctx.userId,
        endpoint: sub.endpoint,
        p256dh: sub.p256dh,
        auth: sub.auth,
        user_agent: request.headers.get('user-agent'),
        last_seen_at: new Date().toISOString(),
      },
      { onConflict: 'endpoint' }
    );
  if (error) {
    console.error('[push] subscribe failed:', error.message);
    return NextResponse.json(
      { error: 'Failed to save subscription' },
      { status: 500 }
    );
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  let ctx;
  try {
    ctx = await requireRole('viewer');
  } catch (err) {
    return toErrorResponse(err);
  }

  const body = await request.json().catch(() => null);
  const endpoint =
    body && typeof body === 'object'
      ? (body as Record<string, unknown>).endpoint
      : null;
  if (typeof endpoint !== 'string' || !endpoint) {
    return NextResponse.json({ error: 'Missing endpoint' }, { status: 400 });
  }

  // Scoped to the caller's own rows — one member can't unregister
  // another member's device by guessing its endpoint.
  const { error } = await supabaseAdmin()
    .from('push_subscriptions')
    .delete()
    .eq('endpoint', endpoint)
    .eq('user_id', ctx.userId)
    .eq('account_id', ctx.accountId);
  if (error) {
    console.error('[push] unsubscribe failed:', error.message);
    return NextResponse.json(
      { error: 'Failed to remove subscription' },
      { status: 500 }
    );
  }
  return NextResponse.json({ ok: true });
}
