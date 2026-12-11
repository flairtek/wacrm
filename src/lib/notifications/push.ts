// ============================================================
// Web Push sender — alerts account members' devices (installed
// PWA / browser) about new inbound WhatsApp messages, even when
// the app is closed. Subscriptions live in `push_subscriptions`
// (migration 049), created via POST /api/push/subscribe.
//
// Env (Vercel): NEXT_PUBLIC_VAPID_PUBLIC_KEY (also read as
// VAPID_PUBLIC_KEY), VAPID_PRIVATE_KEY, VAPID_SUBJECT
// (mailto: or https: URL). When unset, sending is a silent no-op
// so self-hosters without push configured see no errors.
//
// Contract: NEVER throws. The WhatsApp webhook awaits this inside
// its after() block; a push failure must not affect message
// processing or Meta's ack.
// ============================================================

import { sendNotification, setVapidDetails } from 'web-push';

import { supabaseAdmin } from '@/lib/automations/admin-client';

export interface InboundPushPayload {
  /** Sender display name or phone, used as the notification title. */
  title: string;
  /** Message preview (already truncated by caller or here). */
  body: string;
  conversationId: string;
}

const SEND_TIMEOUT_MS = 5_000;

let vapidConfigured: boolean | null = null;

function configureVapid(): boolean {
  if (vapidConfigured !== null) return vapidConfigured;
  const publicKey =
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || 'mailto:admin@example.com';
  if (!publicKey || !privateKey) {
    vapidConfigured = false;
    return false;
  }
  try {
    setVapidDetails(subject, publicKey, privateKey);
    vapidConfigured = true;
  } catch (err) {
    console.error('[push] invalid VAPID configuration:', err);
    vapidConfigured = false;
  }
  return vapidConfigured;
}

interface SubscriptionRow {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

/**
 * Send a push alert to every subscribed device of the account.
 * Prunes subscriptions the push service reports as gone (404/410).
 */
export async function sendInboundPush(
  accountId: string,
  payload: InboundPushPayload
): Promise<void> {
  try {
    if (!configureVapid()) return;

    const { data, error } = await supabaseAdmin()
      .from('push_subscriptions')
      .select('id, endpoint, p256dh, auth')
      .eq('account_id', accountId);
    if (error) {
      // Table missing (migration 049 not run yet) lands here too —
      // log once per message, never break the webhook.
      console.error('[push] subscription lookup failed:', error.message);
      return;
    }
    const subs = (data ?? []) as SubscriptionRow[];
    if (subs.length === 0) return;

    const body =
      payload.body.length > 140
        ? `${payload.body.slice(0, 137)}…`
        : payload.body;
    const message = JSON.stringify({
      title: payload.title,
      body,
      conversation_id: payload.conversationId,
      url: `/inbox?c=${payload.conversationId}`,
    });

    const goneIds: string[] = [];
    await Promise.allSettled(
      subs.map(async (sub) => {
        try {
          await Promise.race([
            sendNotification(
              {
                endpoint: sub.endpoint,
                keys: { p256dh: sub.p256dh, auth: sub.auth },
              },
              message,
              { TTL: 3600, urgency: 'high' }
            ),
            new Promise((_, reject) =>
              setTimeout(
                () => reject(new Error('push send timeout')),
                SEND_TIMEOUT_MS
              )
            ),
          ]);
        } catch (err) {
          const status = (err as { statusCode?: number })?.statusCode;
          if (status === 404 || status === 410) {
            goneIds.push(sub.id);
          } else {
            console.error('[push] send failed:', status ?? err);
          }
        }
      })
    );

    if (goneIds.length > 0) {
      await supabaseAdmin()
        .from('push_subscriptions')
        .delete()
        .in('id', goneIds);
    }
  } catch (err) {
    console.error('[push] unexpected failure:', err);
  }
}
