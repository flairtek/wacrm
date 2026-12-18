import Link from 'next/link';
import { ArrowRight, FlaskConical } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PILOTS } from '@/lib/pilots/pilots';

/**
 * Pilot catalogue (preview). Static definitions only — no WhatsApp
 * sends, no AI calls, no database access, nothing on the inbox/agent
 * hot paths.
 */
export default function PilotsPage() {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <FlaskConical className="h-6 w-6 text-primary" />
        <h1 className="text-2xl font-bold tracking-tight">Pilots</h1>
        <Badge>PILOT PREVIEW</Badge>
      </div>
      <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
        Three ready-to-pilot WhatsApp assistants. Each pilot runs on the
        client&apos;s own WhatsApp number with their own Gemini API key
        (free tier to start), a human handoff, a daily cost cap and an
        audit log. These preview pages send nothing and call no AI model —
        try the labelled DEMO simulator on each pilot.
      </p>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        {PILOTS.map((pilot) => (
          <Card key={pilot.slug} className="flex flex-col">
            <CardHeader>
              <div className="flex flex-wrap items-center gap-2">
                <Badge>PILOT</Badge>
                <Badge variant="outline">{pilot.audience}</Badge>
              </div>
              <CardTitle className="text-lg">{pilot.name}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col">
              <p className="flex-1 text-sm text-muted-foreground">
                {pilot.tagline}
              </p>
              <Link
                href={`/pilots/${pilot.slug}`}
                className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
              >
                View pilot & DEMO simulator{' '}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </CardContent>
          </Card>
        ))}
      </div>

      <p className="mt-6 max-w-3xl text-sm text-muted-foreground">
        How a pilot starts: pick a pilot, connect your own WhatsApp number,
        approve Meta templates, add your free-tier Gemini key, upload your
        real knowledge, review the test conversation, then approve the
        exact wording and audience before anything is sent to a real
        customer.
      </p>
    </div>
  );
}
