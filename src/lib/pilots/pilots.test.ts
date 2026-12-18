import { describe, expect, it } from 'vitest';
import { PILOTS, demoReply, getPilot } from './pilots';

describe('pilot catalogue', () => {
  it('has exactly the three approved pilots', () => {
    expect(PILOTS.map((p) => p.slug)).toEqual([
      'clinic-front-desk',
      'school-admissions',
      'real-estate-follow-up',
    ]);
  });

  it('every pilot has setup, handoff, cost cap, gates and labelled demo audit', () => {
    for (const pilot of PILOTS) {
      expect(pilot.setupChecklist.length).toBeGreaterThanOrEqual(4);
      expect(pilot.handoffRules.length).toBeGreaterThan(0);
      expect(pilot.costCap.dailyAiRepliesExample).toBeGreaterThan(0);
      expect(pilot.costCap.stopRule).toMatch(/cap/i);
      expect(pilot.goLiveGates.length).toBeGreaterThan(0);
      for (const row of pilot.demoAudit) {
        expect(row.time).toContain('DEMO');
        expect(row.event).toContain('DEMO');
      }
      for (const turn of pilot.demoTurns) {
        expect(turn.reply).toContain('DEMO');
      }
    }
  });

  it('clinic pilot never diagnoses or prescribes and escalates emergencies', () => {
    const clinic = getPilot('clinic-front-desk');
    expect(clinic.neverDoes.join(' ')).toMatch(/never diagnoses/i);
    expect(clinic.neverDoes.join(' ')).toMatch(/prescribes/i);
    const emergency = demoReply(clinic, 'I have chest pain');
    expect(emergency.handoff).toBe(true);
    expect(emergency.reply).toMatch(/emergency/i);
    const medicine = demoReply(clinic, 'Which medicine for fever?');
    expect(medicine.handoff).toBe(true);
  });

  it('school pilot is admissions-enquiry only and never guarantees a seat', () => {
    const school = getPilot('school-admissions');
    expect(school.neverDoes.join(' ')).toMatch(/admissions enquiry only/i);
    expect(demoReply(school, 'Guarantee a seat please').handoff).toBe(true);
  });

  it('real-estate pilot has no fake listings and honours opt-out', () => {
    const realEstate = getPilot('real-estate-follow-up');
    expect(realEstate.neverDoes.join(' ')).toMatch(/no fake listings/i);
    const listing = demoReply(realEstate, 'Show me a 2BHK');
    expect(listing.reply).toMatch(/will not invent/i);
    expect(demoReply(realEstate, 'Stop messaging me').reply).toMatch(
      /stopped/i,
    );
  });

  it('unknown questions hand off instead of guessing', () => {
    for (const pilot of PILOTS) {
      const turn = demoReply(pilot, 'xyzzy unrelated question');
      expect(turn.handoff).toBe(true);
      expect(turn.reply).toContain('DEMO');
    }
  });
});
