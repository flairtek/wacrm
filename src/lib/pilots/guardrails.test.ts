import { describe, expect, it } from 'vitest';
import { checkGuardrails, extractLead } from './guardrails';
import { PILOT_DEMO_DATA, buildPilotSystemPrompt } from './demo-data';

describe('pilot demo guardrails', () => {
  it('clinic: medicine question in Hinglish hands off, no AI answer', () => {
    const r = checkGuardrails('clinic-front-desk', 'Mujhe bukhar hai, kaunsi dawai lun?');
    expect(r.handoff).toBe(true);
    expect(r.reason).toBe('medical');
    expect(r.reply).toMatch(/handoff/i);
  });

  it('clinic: emergency escalates', () => {
    const r = checkGuardrails('clinic-front-desk', 'I have chest pain since morning');
    expect(r.handoff).toBe(true);
    expect(r.reason).toBe('emergency');
    expect(r.reply).toMatch(/emergency/i);
  });

  it('clinic: normal timing question passes to AI', () => {
    expect(
      checkGuardrails('clinic-front-desk', 'What are your timings on Sunday?').handoff,
    ).toBe(false);
    expect(
      checkGuardrails('clinic-front-desk', 'Mujhe kal shaam ko appointment chahiye').handoff,
    ).toBe(false);
  });

  it('school: seat guarantee / fee reduction hands off', () => {
    const r = checkGuardrails(
      'school-admissions',
      'Will my child definitely get a seat? Can you reduce the fees?',
    );
    expect(r.handoff).toBe(true);
    expect(r.reason).toBe('seat-or-fee-promise');
  });

  it('school: documents question passes to AI', () => {
    expect(
      checkGuardrails('school-admissions', 'What documents are needed for Class 1?')
        .handoff,
    ).toBe(false);
  });

  it('real estate: negotiation and owner number hand off', () => {
    const r = checkGuardrails(
      'real-estate-follow-up',
      'Is the price negotiable? Give me the owner’s number',
    );
    expect(r.handoff).toBe(true);
    expect(r.reason).toBe('negotiation');
  });

  it('real estate: opt-out stops follow-ups', () => {
    const r = checkGuardrails('real-estate-follow-up', 'Stop messaging me');
    expect(r.handoff).toBe(true);
    expect(r.reason).toBe('opt-out');
  });

  it('human request hands off in every pilot', () => {
    for (const slug of [
      'clinic-front-desk',
      'school-admissions',
      'real-estate-follow-up',
    ] as const) {
      expect(checkGuardrails(slug, 'Please connect me to a human').handoff).toBe(true);
    }
  });
});

describe('pilot demo lead extraction', () => {
  it('real estate: requirement, budget, area, phone', () => {
    const lead = extractLead('real-estate-follow-up', [
      'I am looking for a 2BHK in Manish Nagar under ₹45 lakh',
      'My name is Rahul Sharma, my number is 9876543210',
      'Can I visit this weekend?',
    ]);
    expect(lead.requirement).toBe('2BHK');
    expect(lead.area).toBe('Manish Nagar');
    expect(lead.budget).toContain('45');
    expect(lead.phone).toBe('9876543210');
    expect(lead.name).toContain('Rahul');
    expect(lead.timeline).toMatch(/weekend/i);
  });

  it('school: class and area', () => {
    const lead = extractLead('school-admissions', [
      'Admission for Class 5, we live in Besa',
    ]);
    expect(lead.classSought).toBe('Class 5');
    expect(lead.area).toBe('Besa');
  });

  it('clinic: department and preferred time', () => {
    const lead = extractLead('clinic-front-desk', [
      'I want a dental appointment tomorrow evening',
    ]);
    expect(lead.reasonCategory).toBe('Dental');
    expect(lead.preferredTime).toMatch(/tomorrow/i);
  });
});

describe('pilot demo data honesty', () => {
  it('every dataset is labelled DEMO and prompt forbids inventing', () => {
    for (const slug of Object.keys(PILOT_DEMO_DATA) as (keyof typeof PILOT_DEMO_DATA)[]) {
      expect(PILOT_DEMO_DATA[slug].demoBusiness).toContain('DEMO');
      const prompt = buildPilotSystemPrompt(slug);
      expect(prompt).toMatch(/DEMO DATA/);
      expect(prompt).toMatch(/do not guess/i);
      expect(prompt).toContain('[[HANDOFF]]');
      // Chips include a handoff test question per pilot.
      expect(PILOT_DEMO_DATA[slug].chips.length).toBeGreaterThanOrEqual(4);
    }
  });
});
