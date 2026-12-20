import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  Gauge,
  ListChecks,
  ScrollText,
  ShieldAlert,
  UserRound,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { Pilot } from '@/lib/pilots/pilots';
import { PilotWorkingDemo } from './pilot-working-demo';

function Section({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          {icon}
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function BulletList({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2 text-sm">
      {items.map((item) => (
        <li key={item} className="flex gap-2">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

export function PilotDetail({ pilot }: { pilot: Pilot }) {
  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/pilots"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> All pilots
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold tracking-tight">{pilot.name}</h1>
          <Badge>PILOT</Badge>
          <Badge variant="outline">{pilot.audience}</Badge>
        </div>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          {pilot.tagline}
        </p>
        <p className="mt-2 max-w-3xl rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-400">
          Working DEMO: the assistant below replies with real AI from
          clearly labelled sample data. It does not send any WhatsApp
          message. A real pilot runs on your own WhatsApp number with
          your own Gemini API key (free tier to start) and your real
          approved data, after the go-live gates below are met.
        </p>
      </div>

      <PilotWorkingDemo pilot={pilot} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Section
          icon={<CheckCircle2 className="h-5 w-5 text-primary" />}
          title="What it does"
        >
          <BulletList items={pilot.does} />
        </Section>

        <Section
          icon={<ShieldAlert className="h-5 w-5 text-primary" />}
          title="Hard limits — what it never does"
        >
          <BulletList items={pilot.neverDoes} />
        </Section>

        <Section
          icon={<ListChecks className="h-5 w-5 text-primary" />}
          title="Setup checklist"
        >
          <ol className="space-y-3 text-sm">
            {pilot.setupChecklist.map((step, index) => (
              <li key={step.title} className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                  {index + 1}
                </span>
                <span>
                  <span className="font-medium">{step.title}.</span>{' '}
                  <span className="text-muted-foreground">{step.detail}</span>
                </span>
              </li>
            ))}
          </ol>
        </Section>

        <Section
          icon={<UserRound className="h-5 w-5 text-primary" />}
          title="Human handoff rules"
        >
          <BulletList items={pilot.handoffRules} />
        </Section>

        <Section
          icon={<Gauge className="h-5 w-5 text-primary" />}
          title="Daily cost cap & stop rule"
        >
          <p className="text-sm">
            Example starting cap:{' '}
            <span className="font-semibold">
              {pilot.costCap.dailyAiRepliesExample} AI replies/day
            </span>{' '}
            — an example only; the owner sets the real cap before go-live,
            starting on the free Gemini tier in their own account.
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            {pilot.costCap.stopRule}
          </p>
        </Section>

        <Section
          icon={<ListChecks className="h-5 w-5 text-primary" />}
          title="Go-live gates"
        >
          <BulletList items={pilot.goLiveGates} />
        </Section>
      </div>

      <Section
        icon={<ScrollText className="h-5 w-5 text-primary" />}
        title="Audit log — example rows"
      >
        <p className="mb-3 text-sm text-muted-foreground">
          Every AI reply, handoff, cap stop and template send is recorded
          here in a real pilot. Rows below are labelled DEMO examples — not
          real events.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b text-muted-foreground">
                <th className="py-2 pr-4 font-medium">Time</th>
                <th className="py-2 pr-4 font-medium">Event</th>
                <th className="py-2 font-medium">Actor</th>
              </tr>
            </thead>
            <tbody>
              {pilot.demoAudit.map((row) => (
                <tr key={`${row.time}-${row.event}`} className="border-b last:border-0">
                  <td className="whitespace-nowrap py-2 pr-4">
                    <Badge variant="secondary">{row.time}</Badge>
                  </td>
                  <td className="py-2 pr-4">{row.event}</td>
                  <td className="whitespace-nowrap py-2">{row.actor}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}
