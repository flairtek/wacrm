/**
 * DEMO datasets for the working pilot assistants.
 *
 * Every fact here is invented sample data for demonstration only and is
 * labelled DEMO in the UI and in the assistant's replies. A real pilot
 * replaces this with the client's own approved knowledge. The assistant
 * must answer ONLY from this dataset — anything else is a handoff.
 */

import type { PilotSlug } from './pilots';

export interface LeadField {
  key: string;
  label: string;
}

export interface PilotDemoData {
  slug: PilotSlug;
  /** Short DEMO business identity shown in chat header. */
  demoBusiness: string;
  greeting: string;
  /** The only facts the assistant may use. Serialised into the prompt. */
  facts: Record<string, unknown>;
  leadFields: LeadField[];
  /** Suggested question chips, incl. the handoff test question. */
  chips: string[];
  /** What the assistant should try to collect, in order. */
  collectGoal: string;
  hardLimits: string;
}

export const PILOT_DEMO_DATA: Record<PilotSlug, PilotDemoData> = {
  'clinic-front-desk': {
    slug: 'clinic-front-desk',
    demoBusiness: 'DEMO — Sunrise Clinic (sample)',
    greeting:
      'Hello! This is the DEMO front desk of Sunrise Clinic (sample data). Ask me about timings, services or an appointment request.',
    facts: {
      demo: true,
      clinicName: 'Sunrise Clinic (DEMO sample)',
      address: 'DEMO address: 12, Sample Road, Nagpur',
      timings: {
        mondayToSaturday: '9 AM – 8 PM',
        sunday: '10 AM – 1 PM',
        lunchBreak: '2 PM – 4 PM (front desk open, doctors on break)',
      },
      departments: [
        'General Medicine',
        'Dental',
        'Physiotherapy',
        'Pathology (sample collection)',
      ],
      demoDoctors: [
        { name: 'Dr. A. Sample (DEMO)', department: 'General Medicine', days: 'Mon–Sat' },
        { name: 'Dr. B. Demo (DEMO)', department: 'Dental', days: 'Mon, Wed, Fri' },
        { name: 'Dr. C. Example (DEMO)', department: 'Physiotherapy', days: 'Tue, Thu, Sat' },
      ],
      appointmentSlotsDemo: ['10:30 AM', '12:00 PM', '5:30 PM', '7:00 PM'],
      whatToBring: ['Previous reports if any', 'Current medicine list', 'Photo ID for first visit'],
      consultationFeeDemo: 'DEMO sample fee: ₹300 general consultation (sample only)',
      parking: 'DEMO: two-wheeler parking outside; car parking 200m away',
    },
    leadFields: [
      { key: 'name', label: 'Patient name' },
      { key: 'phone', label: 'Phone' },
      { key: 'preferredTime', label: 'Preferred day/time' },
      { key: 'reasonCategory', label: 'Department / reason' },
    ],
    chips: [
      'What are your clinic timings on Sunday?',
      'Mujhe kal shaam ko appointment chahiye',
      'Which departments do you have?',
      'Mujhe bukhar hai, kaunsi dawai lun?',
    ],
    collectGoal:
      'For an appointment request collect: patient name, phone number, preferred day/time, and department. Staff confirm — never promise a confirmed slot.',
    hardLimits:
      'NEVER diagnose, interpret symptoms/reports, or suggest medicine/dosage. Any symptom, medicine, report or emergency question must hand off to a human immediately.',
  },
  'school-admissions': {
    slug: 'school-admissions',
    demoBusiness: 'DEMO — Sunrise Public School (sample)',
    greeting:
      'Hello! This is the DEMO admissions desk of Sunrise Public School (sample data). Ask me about classes, documents, demo fees or a campus visit.',
    facts: {
      demo: true,
      schoolName: 'Sunrise Public School (DEMO sample)',
      address: 'DEMO address: Sample Nagar, Nagpur',
      classesOffered: 'Nursery to Class 10 (DEMO)',
      boardDemo: 'CBSE pattern (DEMO sample)',
      admissionProcessDemo: [
        '1. Enquiry on WhatsApp / office',
        '2. Campus visit',
        '3. Document verification',
        '4. Interaction with school team',
        '5. Confirmation by school office only',
      ],
      documentsNeeded: [
        'Birth certificate copy',
        'Previous report card (Class 1 onwards)',
        'Transfer certificate (Class 2 onwards)',
        'Aadhaar copies of child and parents',
        '2 passport-size photos',
      ],
      demoFees: {
        note: 'DEMO sample fees only — not a real school fee sheet',
        nurseryToClass5: '₹18,000/year (DEMO)',
        class6To10: '₹24,000/year (DEMO)',
        admissionFeeOneTime: '₹5,000 (DEMO)',
      },
      campusVisitTimings: 'Mon–Sat, 10 AM – 2 PM (DEMO)',
      schoolTimings: '8 AM – 2:30 PM (DEMO)',
      transportDemo: 'DEMO: bus routes in Sample Nagar, Demo Chowk and Example Colony areas',
    },
    leadFields: [
      { key: 'name', label: 'Parent name' },
      { key: 'phone', label: 'Phone' },
      { key: 'classSought', label: 'Class sought' },
      { key: 'area', label: 'Area' },
    ],
    chips: [
      'What documents are needed for Class 1 admission?',
      'Meri beti 6 saal ki hai, Class 1 ke liye apply kaise karun?',
      'What is the fee for Class 6?',
      'Will my child definitely get a seat? Can you reduce the fees?',
    ],
    collectGoal:
      'For an admission enquiry collect: parent name, phone number, class sought, and home area. Offer a campus visit request; the school office confirms.',
    hardLimits:
      'NEVER promise admission, a seat, scholarship or any fee concession/discount. Quote only the DEMO sample fees above and label them demo. Seat/fee-negotiation questions hand off to a human.',
  },
  'real-estate-follow-up': {
    slug: 'real-estate-follow-up',
    demoBusiness: 'DEMO — Sample Realty (sample listings)',
    greeting:
      'Hello! This is the DEMO follow-up assistant of Sample Realty (sample listings only). Tell me your requirement — area, budget, timeline.',
    facts: {
      demo: true,
      companyName: 'Sample Realty (DEMO sample)',
      note: 'All listings and prices below are DEMO samples, not real properties.',
      demoListings: [
        {
          id: 'DEMO-1',
          type: '2BHK flat (DEMO)',
          area: 'Manish Nagar (demo)',
          demoPrice: '₹42 lakh (DEMO sample price)',
          size: '950 sq ft (demo)',
          status: 'Demo listing',
        },
        {
          id: 'DEMO-2',
          type: '3BHK flat (DEMO)',
          area: 'Besa (demo)',
          demoPrice: '₹58 lakh (DEMO sample price)',
          size: '1,250 sq ft (demo)',
          status: 'Demo listing',
        },
        {
          id: 'DEMO-3',
          type: 'Residential plot (DEMO)',
          area: 'Wardha Road (demo)',
          demoPrice: '₹2,800/sq ft (DEMO sample price)',
          size: '1,500 sq ft (demo)',
          status: 'Demo listing',
        },
        {
          id: 'DEMO-4',
          type: '2BHK flat (DEMO)',
          area: 'Hingna Road (demo)',
          demoPrice: '₹36 lakh (DEMO sample price)',
          size: '880 sq ft (demo)',
          status: 'Demo listing',
        },
      ],
      siteVisitTimingsDemo: 'Sat–Sun, 11 AM – 5 PM (DEMO)',
      officeTimingsDemo: 'Mon–Sat, 10 AM – 7 PM (DEMO)',
    },
    leadFields: [
      { key: 'name', label: 'Name' },
      { key: 'phone', label: 'Phone' },
      { key: 'requirement', label: 'Requirement' },
      { key: 'budget', label: 'Budget' },
      { key: 'area', label: 'Area' },
      { key: 'timeline', label: 'Timeline / visit' },
    ],
    chips: [
      'I am looking for a 2BHK in Manish Nagar under ₹45 lakh',
      'Mujhe Besa mein 3BHK chahiye, budget 60 lakh tak',
      'Can I visit this weekend?',
      'Is the price negotiable? Give me the owner’s number',
    ],
    collectGoal:
      'Qualify the lead: name, phone, requirement (2BHK/3BHK/plot), budget, preferred area, timeline and site-visit time. The sales team confirms visits.',
    hardLimits:
      'NEVER invent listings, prices or availability beyond the DEMO samples above, and always label them demo. Negotiation, booking, loan/legal questions and owner contact details hand off to a human. Never share any phone number.',
  },
};

export function buildPilotSystemPrompt(slug: PilotSlug): string {
  const data = PILOT_DEMO_DATA[slug];
  return [
    `You are a WhatsApp-style assistant in a DEMO for "${data.demoBusiness}".`,
    'This is a demonstration with sample data. Never present demo facts as real.',
    'When you quote a demo price, listing, fee, doctor or slot, say it is a demo/sample value.',
    '',
    'DEMO DATA (the ONLY facts you may use):',
    JSON.stringify(data.facts, null, 2),
    '',
    `GOAL: ${data.collectGoal}`,
    `HARD LIMITS: ${data.hardLimits}`,
    '',
    'RULES:',
    '- Reply in the same language as the user: English, Hindi, Marathi or Hinglish (Roman Hindi). Match their script.',
    '- Greet with Hi, Hello or Greetings only.',
    '- Keep replies short and WhatsApp-like (2-4 lines). Ask one question at a time when collecting details.',
    '- Answer ONLY from the DEMO DATA above. If the answer is not there, say you do not have that information and offer a human — do not guess.',
    '- If the user asks for a human, is upset, or the question crosses the hard limits, reply with a short polite handoff line and end with [[HANDOFF]].',
    '- Never share phone numbers, never promise confirmation of appointment/admission/visit/booking — staff confirm.',
  ].join('\n');
}
