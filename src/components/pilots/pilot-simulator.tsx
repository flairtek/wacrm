'use client';

import { useState } from 'react';
import { Send, UserRound } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { demoReply, type Pilot } from '@/lib/pilots/pilots';

interface DemoMessage {
  from: 'visitor' | 'demo';
  text: string;
  handoff?: boolean;
}

/**
 * Local scripted DEMO only. No WhatsApp message is sent and no AI model
 * is called — replies come from the pilot's scripted demo turns.
 */
export function PilotSimulator({ pilot }: { pilot: Pilot }) {
  const [messages, setMessages] = useState<DemoMessage[]>([]);
  const [draft, setDraft] = useState('');

  function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    const turn = demoReply(pilot, trimmed);
    setMessages((prev) => [
      ...prev,
      { from: 'visitor', text: trimmed },
      { from: 'demo', text: turn.reply, handoff: turn.handoff },
    ]);
    setDraft('');
  }

  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base font-semibold">Test simulator</h2>
        <Badge variant="secondary">DEMO</Badge>
        <span className="text-xs text-muted-foreground">
          Scripted local demo — no WhatsApp message is sent and no AI model
          is called.
        </span>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {pilot.demoPrompts.map((prompt) => (
          <Button
            key={prompt}
            type="button"
            variant="outline"
            size="sm"
            onClick={() => send(prompt)}
          >
            {prompt}
          </Button>
        ))}
      </div>

      <div className="mt-4 min-h-24 space-y-2" aria-live="polite">
        {messages.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Tap a sample question above, or type your own, to see how the
            pilot is designed to respond — including when it hands over to a
            human instead of answering.
          </p>
        ) : (
          messages.map((message, index) => (
            <div
              key={index}
              className={
                message.from === 'visitor'
                  ? 'ml-auto w-fit max-w-[85%] rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground'
                  : 'w-fit max-w-[85%] rounded-lg bg-muted px-3 py-2 text-sm'
              }
            >
              <p>{message.text}</p>
              {message.handoff && (
                <p className="mt-1 flex items-center gap-1 text-xs font-medium">
                  <UserRound className="h-3.5 w-3.5" /> Human handoff
                  (demo)
                </p>
              )}
            </div>
          ))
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
          placeholder="Type a test message (demo only)…"
          aria-label="Test message (demo only)"
        />
        <Button type="submit" size="sm">
          <Send className="mr-1.5 h-4 w-4" /> Test
        </Button>
      </form>
    </div>
  );
}
