'use client';

import { useEffect, useRef, useState } from 'react';
import { Gauge, RotateCcw, ScrollText, Send, UserRound } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { Pilot } from '@/lib/pilots/pilots';
import { PILOT_DEMO_DATA } from '@/lib/pilots/demo-data';
import {
  PILOT_DEMO_DAILY_CAP,
  PILOT_DEMO_INPUT_LIMIT,
  type LeadData,
} from '@/lib/pilots/guardrails';

interface DemoMessage {
  from: 'visitor' | 'assistant';
  text: string;
  handoff?: boolean;
  source?: string;
}

interface AuditRow {
  time: string;
  event: string;
}

interface StoredState {
  messages: DemoMessage[];
  lead: LeadData;
  audit: AuditRow[];
  handoff: boolean;
  capDate: string;
  capUsed: number;
}

const today = () => new Date().toISOString().slice(0, 10);
/** Shared across all three pilots — the server cap is per user, not per pilot. */
const CAP_STORAGE_KEY = 'pilots-demo:cap';

function readStoredCap(): number {
  try {
    const raw = localStorage.getItem(CAP_STORAGE_KEY);
    if (raw) {
      const s = JSON.parse(raw) as { capDate?: string; capUsed?: number };
      if (s.capDate === today()) return s.capUsed ?? 0;
    }
  } catch {
    // ignore corrupt state
  }
  return 0;
}

function readLegacyCap(storageKey: string): number {
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const s = JSON.parse(raw) as StoredState;
      if (s.capDate === today()) return s.capUsed ?? 0;
    }
  } catch {
    // ignore corrupt state
  }
  return 0;
}
const nowTime = () =>
  new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

/**
 * Working DEMO assistant: real AI replies from labelled demo data via
 * /api/pilots/chat. No WhatsApp message is sent. Lead/audit/cap state
 * persists in this browser (localStorage) for the preview — a real
 * pilot stores these in the database (see docs/pilots-demo-persistence).
 */
export function PilotWorkingDemo({ pilot }: { pilot: Pilot }) {
  const data = PILOT_DEMO_DATA[pilot.slug];
  const storageKey = `pilots-demo:${pilot.slug}`;
  const [messages, setMessages] = useState<DemoMessage[]>([]);
  const [lead, setLead] = useState<LeadData>({});
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [handoff, setHandoff] = useState(false);
  const [capUsed, setCapUsed] = useState(0);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const s = JSON.parse(raw) as StoredState;
        // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage restore after mount; reading it during render/initializer would hydration-mismatch and break the loaded-gate that prevents overwriting stored demo state
        setMessages(s.messages ?? []);
        setLead(s.lead ?? {});
        setAudit(s.audit ?? []);
        setHandoff(Boolean(s.handoff));
      }
    } catch {
      // Corrupt demo state — start fresh.
    }
    // Cap is shared across pilots; fall back to this pilot's stored
    // count for state saved before the shared key existed.
    setCapUsed(Math.max(readStoredCap(), readLegacyCap(storageKey)));
    setLoaded(true);
  }, [storageKey]);

  useEffect(() => {
    if (!loaded) return;
    const state: StoredState = {
      messages,
      lead,
      audit,
      handoff,
      capDate: today(),
      capUsed,
    };
    localStorage.setItem(storageKey, JSON.stringify(state));
    localStorage.setItem(
      CAP_STORAGE_KEY,
      JSON.stringify({ capDate: today(), capUsed }),
    );
  }, [loaded, messages, lead, audit, handoff, capUsed, storageKey]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages, busy]);

  function log(event: string) {
    setAudit((prev) => [...prev.slice(-29), { time: nowTime(), event }]);
  }

  async function send(text: string) {
    const trimmed = text.trim().slice(0, PILOT_DEMO_INPUT_LIMIT);
    if (!trimmed || busy || handoff) return;
    const nextMessages: DemoMessage[] = [
      ...messages,
      { from: 'visitor', text: trimmed },
    ];
    setMessages(nextMessages);
    setDraft('');
    setBusy(true);
    log(`Visitor message received (${pilot.slug})`);
    try {
      const res = await fetch('/api/pilots/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: pilot.slug,
          messages: nextMessages.map((m) => ({
            role: m.from === 'visitor' ? 'user' : 'assistant',
            content: m.text,
          })),
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.reply) {
        throw new Error(json?.error || `Request failed (${res.status})`);
      }
      setMessages((prev) => [
        ...prev,
        {
          from: 'assistant',
          text: json.reply,
          handoff: Boolean(json.handoff),
          source: json.source,
        },
      ]);
      if (json.lead) setLead(json.lead);
      if (json.usage) setCapUsed(json.usage.used);
      if (json.handoff) {
        setHandoff(true);
        log(`Human handoff triggered (${json.handoffReason ?? 'handoff'}) — AI stopped`);
      } else if (json.source === 'ai') {
        log('AI reply sent from DEMO data');
      } else if (json.source === 'key-missing') {
        log('AI key not configured — setup message shown, no fake reply');
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Something went wrong';
      setMessages((prev) => [
        ...prev,
        {
          from: 'assistant',
          text: `DEMO error: ${message}. Please try again — a human would take over here in a real pilot.`,
          handoff: true,
        },
      ]);
      setHandoff(true);
      log(`Error — handed to human (${message})`);
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setMessages([]);
    setLead({});
    setHandoff(false);
    setAudit([{ time: nowTime(), event: 'Demo reset by user' }]);
  }

  const leadEntries = data.leadFields.filter((f) => lead[f.key]);

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <div className="rounded-xl border bg-card p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-semibold">Working AI assistant</h2>
          <Badge variant="secondary">DEMO DATA</Badge>
          <span className="text-xs text-muted-foreground">
            {data.demoBusiness} · Real AI replies from sample data. No
            WhatsApp message is sent.
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="ml-auto"
            onClick={reset}
          >
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Reset demo
          </Button>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {data.chips.map((chip) => (
            <Button
              key={chip}
              type="button"
              variant="outline"
              size="sm"
              disabled={busy || handoff}
              onClick={() => send(chip)}
            >
              {chip}
            </Button>
          ))}
        </div>

        <div
          ref={scrollRef}
          className="mt-4 max-h-96 min-h-40 space-y-2 overflow-y-auto pr-1"
          aria-live="polite"
        >
          <div className="w-fit max-w-[85%] rounded-lg bg-muted px-3 py-2 text-sm">
            <p>{data.greeting}</p>
          </div>
          {messages.map((message, index) => (
            <div
              key={index}
              className={
                message.from === 'visitor'
                  ? 'ml-auto w-fit max-w-[85%] rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground'
                  : 'w-fit max-w-[85%] rounded-lg bg-muted px-3 py-2 text-sm'
              }
            >
              <p className="whitespace-pre-wrap">{message.text}</p>
              {message.handoff && (
                <p className="mt-1 flex items-center gap-1 text-xs font-medium">
                  <UserRound className="h-3.5 w-3.5" /> Human handoff — AI
                  stopped. Reset the demo to chat again.
                </p>
              )}
            </div>
          ))}
          {busy && (
            <div className="w-fit rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
              Assistant is typing…
            </div>
          )}
        </div>

        <form
          className="mt-4 flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            send(draft);
          }}
        >
          <Input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={
              handoff
                ? 'Handed to a human — reset demo to continue'
                : 'Type in English, Hindi, Marathi or Hinglish (demo)…'
            }
            aria-label="Demo chat message"
            maxLength={PILOT_DEMO_INPUT_LIMIT}
            disabled={handoff}
          />
          <Button type="submit" size="sm" disabled={busy || handoff}>
            <Send className="mr-1.5 h-4 w-4" /> Send
          </Button>
        </form>
        <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
          <Gauge className="h-3.5 w-3.5" /> Daily AI cap (demo):{' '}
          {loaded ? capUsed : '…'}/{PILOT_DEMO_DAILY_CAP} replies used
          today. At the cap, AI stops and hands to a human.
        </p>
      </div>

      <div className="space-y-4">
        <div className="rounded-xl border bg-card p-4">
          <h3 className="text-sm font-semibold">Lead captured (DEMO)</h3>
          {leadEntries.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">
              Details the visitor shares will appear here live — name,
              phone and requirement.
            </p>
          ) : (
            <dl className="mt-2 space-y-1.5 text-sm">
              {leadEntries.map((field) => (
                <div key={field.key} className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">{field.label}</dt>
                  <dd className="text-right font-medium">{lead[field.key]}</dd>
                </div>
              ))}
            </dl>
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            Saved in this browser for the preview. A real pilot saves leads
            to your CRM pipeline.
          </p>
        </div>

        <div className="rounded-xl border bg-card p-4">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold">
            <ScrollText className="h-4 w-4" /> Audit log (demo session)
          </h3>
          {audit.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">
              Every reply, handoff and cap event in this session is
              recorded here.
            </p>
          ) : (
            <ul className="mt-2 max-h-48 space-y-1.5 overflow-y-auto text-xs">
              {audit.map((row, index) => (
                <li key={index} className="flex gap-2">
                  <span className="shrink-0 text-muted-foreground">
                    {row.time}
                  </span>
                  <span>{row.event}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
