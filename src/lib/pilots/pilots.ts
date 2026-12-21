/**
 * Pilot catalogue — preview only.
 *
 * These are sellable pilot definitions shown inside WACRM. Nothing here
 * sends a WhatsApp message or touches the inbox / agent hot paths. The
 * working demo assistant (demo-data.ts + /api/pilots/chat) replies with
 * real AI from labelled sample data; real go-live
 * happens per client, on the client's own WhatsApp number and their own
 * Gemini API key, after the go-live gates below are met.
 */

export type PilotSlug =
  | 'clinic-front-desk'
  | 'school-admissions'
  | 'real-estate-follow-up';

export interface PilotStep {
  title: string;
  detail: string;
}

export interface PilotDemoTurn {
  /** Lowercase keywords that trigger this scripted reply in the DEMO. */
  match: string[];
  reply: string;
  /** True when the demo shows a human-handoff instead of an AI answer. */
  handoff?: boolean;
}

export interface Pilot {
  slug: PilotSlug;
  name: string;
  audience: string;
  tagline: string;
  /** What the pilot does, in plain words. */
  does: string[];
  /** Hard limits — shown on the page, never hidden. */
  neverDoes: string[];
  setupChecklist: PilotStep[];
  handoffRules: string[];
  /** Example starting values only — owner confirms before go-live. */
  costCap: { dailyAiRepliesExample: number; stopRule: string };
  goLiveGates: string[];
  demoPrompts: string[];
  demoTurns: PilotDemoTurn[];
  demoFallback: string;
  /** Labelled DEMO audit rows — not real events. */
  demoAudit: { time: string; event: string; actor: string }[];
}

const SHARED_SETUP: PilotStep[] = [
  {
    title: 'Your own WhatsApp number',
    detail:
      'A dedicated number for this pilot, connected through Meta WhatsApp Business Platform. One account + one number per client — never a shared or personal number.',
  },
  {
    title: 'Meta message templates approved',
    detail:
      'Outbound follow-ups use Meta-approved templates only. No template is sent until it is approved in your Meta account and you approve the exact wording and audience.',
  },
  {
    title: 'Gemini API key in your own account',
    detail:
      'Start on the free Gemini API tier in your own Google account, so usage and any future billing stay yours. Free-tier limits are set by Google and can change — we check your actual limits at setup.',
  },
  {
    title: 'Knowledge upload',
    detail:
      'You provide the real facts the assistant may use (timings, fees you publish, documents, locations). It answers only from this material — anything unknown goes to a human.',
  },
];

const SHARED_GATES: string[] = [
  'Test conversation reviewed and approved by the owner on a test number',
  'Human handoff tested end-to-end (a real staff member receives and replies)',
  'Daily cost cap set by the owner and stop rule verified',
  'Meta templates approved for any outbound message',
  'Owner approves exact wording and audience before the first real send',
];

function demoAudit(rows: [string, string][]): Pilot['demoAudit'] {
  return rows.map(([event, actor], i) => ({
    time: `DEMO 09:0${i}`,
    event,
    actor,
  }));
}

export const PILOTS: Pilot[] = [
  {
    slug: 'clinic-front-desk',
    name: 'AI Front-Desk — Clinics',
    audience: 'Clinics & small hospitals',
    tagline:
      'WhatsApp front desk for appointment requests, timings and directions — with a human always one step away.',
    does: [
      'Answers front-desk questions from your uploaded knowledge: timings, location, departments, what to bring',
      'Collects appointment requests (name, preferred day/time, department) for staff to confirm',
      'Sends approved-template reminders only after staff confirm the appointment',
      'Hands over to your staff whenever a person is needed',
    ],
    neverDoes: [
      'Never diagnoses, interprets symptoms or reports, or prescribes medicine',
      'Never gives medical advice — health questions go straight to your staff',
      'In an emergency it tells the patient to call emergency services / come in immediately and alerts staff — it does not assess the case',
    ],
    setupChecklist: SHARED_SETUP,
    handoffRules: [
      'Any symptom, pain, report or medicine question → immediate human handoff, no AI answer',
      'Words like emergency, chest pain, bleeding, accident, unconscious → emergency escalation message + staff alert',
      'Patient asks for a human, is upset, or the assistant is unsure → handoff with full chat history',
      'Staff can take over any conversation at any time; the AI stays silent after takeover',
    ],
    costCap: {
      dailyAiRepliesExample: 100,
      stopRule:
        'When the daily cap is reached, the AI stops replying and new chats queue for staff with a polite holding message. It never silently spends beyond the cap.',
    },
    goLiveGates: SHARED_GATES,
    demoPrompts: [
      'What are your clinic timings?',
      'I want an appointment tomorrow',
      'I have chest pain since morning',
      'Which medicine should I take for fever?',
    ],
    demoTurns: [
      {
        match: ['timing', 'open', 'close', 'hours'],
        reply:
          'DEMO reply: Our clinic is open Mon–Sat, 9 AM–8 PM (example timings — your real timings come from your knowledge upload). Would you like to request an appointment?',
      },
      {
        match: ['appointment', 'book', 'visit'],
        reply:
          'DEMO reply: Sure — please share your name, the department, and your preferred day and time. Our staff will confirm your appointment on this chat.',
      },
      {
        match: ['chest pain', 'emergency', 'bleeding', 'accident', 'unconscious', 'breath'],
        reply:
          'DEMO emergency escalation: This may be an emergency. Please call your local emergency number or come to the nearest hospital immediately. I have alerted our staff — a person will join this chat now.',
        handoff: true,
      },
      {
        match: ['medicine', 'fever', 'pain', 'symptom', 'report', 'tablet', 'dose'],
        reply:
          'DEMO handoff: I am not able to advise on symptoms or medicine. I have passed your message to our clinic staff — a person will reply here shortly.',
        handoff: true,
      },
    ],
    demoFallback:
      'DEMO reply: I do not have that information in the clinic knowledge provided, so I have handed this to staff rather than guessing.',
    demoAudit: demoAudit([
      ['DEMO: appointment request collected, awaiting staff confirmation', 'AI (demo)'],
      ['DEMO: symptom question handed to staff, no AI answer sent', 'System (demo)'],
      ['DEMO: emergency keyword escalation + staff alert', 'System (demo)'],
      ['DEMO: daily cap check passed (example 12/100 replies)', 'System (demo)'],
    ]),
  },
  {
    slug: 'school-admissions',
    name: 'AI Admissions — Schools',
    audience: 'Schools & coaching institutes',
    tagline:
      'WhatsApp admissions desk that answers enquiry questions and books campus visits — admissions decisions stay with your team.',
    does: [
      'Answers admissions enquiries from your uploaded knowledge: classes offered, documents needed, visit timings',
      'Collects enquiry details (parent name, class sought, phone) into your pipeline',
      'Books campus-visit requests for staff to confirm',
      'Sends approved-template follow-ups only to parents who enquired',
    ],
    neverDoes: [
      'Admissions enquiry only — never promises a seat, admission, scholarship or fee concession',
      'Never quotes fees that are not in your uploaded, owner-approved fee sheet',
      'Never messages parents who have not enquired or opted in',
    ],
    setupChecklist: SHARED_SETUP,
    handoffRules: [
      'Fee negotiation, scholarship or seat-availability pressure → human handoff',
      'Complaint, upset parent, or request for a person → handoff with full chat history',
      'Anything not in the uploaded knowledge → handoff instead of guessing',
      'Staff can take over any conversation at any time; the AI stays silent after takeover',
    ],
    costCap: {
      dailyAiRepliesExample: 100,
      stopRule:
        'When the daily cap is reached, the AI stops replying and new enquiries queue for staff with a polite holding message. It never silently spends beyond the cap.',
    },
    goLiveGates: SHARED_GATES,
    demoPrompts: [
      'Admission for Class 5 — what documents are needed?',
      'I want to visit the campus on Saturday',
      'Can you guarantee a seat and give a discount?',
      'What is the fee?',
    ],
    demoTurns: [
      {
        match: ['document', 'class', 'admission'],
        reply:
          'DEMO reply: For Class 5 admission you typically need the birth certificate, previous report card and transfer certificate (example list — your real list comes from your knowledge upload). Shall I note your enquiry for our admissions team?',
      },
      {
        match: ['visit', 'campus', 'tour', 'saturday'],
        reply:
          'DEMO reply: Campus visits run Mon–Sat, 10 AM–2 PM (example timings). Please share your name and preferred time — our team will confirm the visit.',
      },
      {
        match: ['guarantee', 'discount', 'scholarship', 'seat', 'concession'],
        reply:
          'DEMO handoff: Seat confirmation and any fee concession are decided by our admissions team, not by me. I have passed your message to them — a person will reply here.',
        handoff: true,
      },
      {
        match: ['fee', 'cost', 'price'],
        reply:
          'DEMO reply: I can share only the fee sheet the school has approved for sharing. If it is not uploaded yet, our team will share it directly — I will not guess a figure.',
      },
    ],
    demoFallback:
      'DEMO reply: That is not in the admissions knowledge provided, so I have handed this to the school team rather than guessing.',
    demoAudit: demoAudit([
      ['DEMO: Class 5 enquiry captured into pipeline', 'AI (demo)'],
      ['DEMO: campus-visit request awaiting staff confirmation', 'AI (demo)'],
      ['DEMO: discount request handed to admissions team', 'System (demo)'],
      ['DEMO: daily cap check passed (example 9/100 replies)', 'System (demo)'],
    ]),
  },
  {
    slug: 'real-estate-follow-up',
    name: 'AI Follow-Up — Real Estate',
    audience: 'Builders, brokers & property teams',
    tagline:
      'Polite WhatsApp follow-up for your own leads on a fixed cadence — your listings only, humans close the deal.',
    does: [
      'Follows up your own enquiries on an agreed cadence (for example day 1, day 3, day 7 — you set it)',
      'Answers questions only from your uploaded project/property details',
      'Qualifies basics (budget range, location, timeline) and books site-visit requests for your team',
      'Stops instantly on opt-out and hands hot leads to a human',
    ],
    neverDoes: [
      'No fake listings — it shares only properties you uploaded and confirmed as available',
      'Never invents price, availability, possession date or offers',
      'Never messages bought/scraped lists — only your own enquiries who opted in',
      'No pressure tactics; every follow-up offers an easy opt-out',
    ],
    setupChecklist: SHARED_SETUP,
    handoffRules: [
      'Price negotiation, booking amount, legal or loan questions → human handoff',
      'Lead asks for a human, says stop/not interested, or is upset → follow-ups stop, handoff if needed',
      'Anything not in your uploaded property details → handoff instead of guessing',
      'Staff can take over any conversation at any time; the AI stays silent after takeover',
    ],
    costCap: {
      dailyAiRepliesExample: 150,
      stopRule:
        'When the daily cap is reached, follow-ups pause until the next day and new replies queue for staff. It never silently spends beyond the cap.',
    },
    goLiveGates: SHARED_GATES,
    demoPrompts: [
      'What 2BHK options do you have?',
      'I want a site visit this Sunday',
      'What is your best final price? I will book today',
      'Stop messaging me',
    ],
    demoTurns: [
      {
        match: ['2bhk', '3bhk', 'flat', 'option', 'property', 'home'],
        reply:
          'DEMO reply: I can share only the properties your team uploaded and confirmed available (this demo has none loaded, so I will not invent one). Tell me your preferred area and budget and our team will share matching options.',
      },
      {
        match: ['visit', 'sunday', 'site'],
        reply:
          'DEMO reply: Site visits can be requested for Sunday (example). Please share your name and preferred time — our team will confirm before you travel.',
      },
      {
        match: ['final price', 'negotiat', 'book today', 'discount', 'best price'],
        reply:
          'DEMO handoff: Pricing and booking are handled by our sales team directly. I have passed your message to them — a person will reply here.',
        handoff: true,
      },
      {
        match: ['stop', 'not interested', 'unsubscribe'],
        reply:
          'DEMO reply: Understood — follow-ups are stopped for this number. Thank you for your time; message us anytime if you need help later.',
        handoff: true,
      },
    ],
    demoFallback:
      'DEMO reply: That detail is not in the property information provided, so I have handed this to the team rather than guessing.',
    demoAudit: demoAudit([
      ['DEMO: day-3 follow-up queued (approved template, opt-in lead)', 'System (demo)'],
      ['DEMO: site-visit request awaiting team confirmation', 'AI (demo)'],
      ['DEMO: negotiation handed to sales team', 'System (demo)'],
      ['DEMO: opt-out received — cadence stopped for this lead', 'System (demo)'],
    ]),
  },
];

export function getPilot(slug: PilotSlug): Pilot {
  const pilot = PILOTS.find((p) => p.slug === slug);
  if (!pilot) throw new Error(`Unknown pilot: ${slug}`);
  return pilot;
}

/** Local scripted DEMO reply. No network, no AI call, no WhatsApp send. */
export function demoReply(pilot: Pilot, message: string): PilotDemoTurn {
  const text = message.toLowerCase();
  const turn = pilot.demoTurns.find((t) =>
    t.match.some((keyword) => text.includes(keyword)),
  );
  return turn ?? { match: [], reply: pilot.demoFallback, handoff: true };
}
