import { describe, expect, it, vi } from 'vitest';
import { AiError } from '@/lib/ai/types';
import {
  detectPilotLanguage,
  isTransientAiError,
  languageInstruction,
  replyMatchesLanguage,
  withTransientRetry,
} from './reliability';
import { cleanLeadName, extractLead } from './guardrails';

const noSleep = () => Promise.resolve();

describe('pilot demo retry', () => {
  it('retries 503 twice then succeeds', async () => {
    let calls = 0;
    const fn = vi.fn(async () => {
      calls += 1;
      if (calls < 3) {
        throw new AiError('provider busy', { code: 'provider_error', status: 503 });
      }
      return 'ok';
    });
    await expect(withTransientRetry(fn, noSleep)).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('retries 429 and timeout errors', async () => {
    for (const err of [
      new AiError('slow down', { code: 'rate_limited', status: 429 }),
      new AiError('timed out', { code: 'timeout', status: 504 }),
      new Error('fetch failed'),
    ]) {
      let calls = 0;
      const fn = async () => {
        calls += 1;
        if (calls === 1) throw err;
        return 'ok';
      };
      await expect(withTransientRetry(fn, noSleep)).resolves.toBe('ok');
      expect(calls).toBe(2);
    }
  });

  it('gives up after 2 retries on persistent 503', async () => {
    const fn = vi.fn(async () => {
      throw new AiError('provider busy', { code: 'provider_error', status: 503 });
    });
    await expect(withTransientRetry(fn, noSleep)).rejects.toMatchObject({
      status: 503,
    });
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('does not retry non-transient errors (bad key)', async () => {
    const fn = vi.fn(async () => {
      throw new AiError('bad key', { code: 'invalid_key', status: 401 });
    });
    await expect(withTransientRetry(fn, noSleep)).rejects.toMatchObject({
      status: 401,
    });
    expect(fn).toHaveBeenCalledTimes(1);
    expect(isTransientAiError(new AiError('x', { status: 401 }))).toBe(false);
  });

  it('backs off 800ms then 1600ms', async () => {
    const delays: number[] = [];
    const fn = async () => {
      throw new AiError('busy', { status: 503 });
    };
    await expect(
      withTransientRetry(fn, async (ms) => {
        delays.push(ms);
      }),
    ).rejects.toBeTruthy();
    expect(delays).toEqual([800, 1600]);
  });
});

describe('pilot demo language detection', () => {
  it('real-estate Hinglish question is detected as hinglish', () => {
    expect(detectPilotLanguage('Mujhe is weekend site visit karna hai')).toBe(
      'hinglish',
    );
    expect(languageInstruction('hinglish')).toMatch(/Hinglish only/);
    expect(languageInstruction('hinglish')).toMatch(/Do NOT reply in pure English/);
  });

  it('detects english, hindi and marathi', () => {
    expect(detectPilotLanguage('What are your timings on Sunday?')).toBe('english');
    expect(detectPilotLanguage('मुझे कल अपॉइंटमेंट चाहिए')).toBe('hindi');
    expect(detectPilotLanguage('मला उद्या भेटायचं आहे')).toBe('marathi');
    expect(detectPilotLanguage('Mala udya bhetaycha ahe')).toBe('marathi');
    expect(detectPilotLanguage('Meri beti 6 saal ki hai')).toBe('hinglish');
  });

  it('flags pure-English reply to a Hinglish question for correction', () => {
    expect(
      replyMatchesLanguage(
        'hinglish',
        'Sure, you can visit this weekend. Which day suits you?',
      ),
    ).toBe(false);
    expect(
      replyMatchesLanguage(
        'hinglish',
        'Bilkul, is weekend site visit ho sakta hai. Aapko kaunsa din suit karega?',
      ),
    ).toBe(true);
    expect(replyMatchesLanguage('english', 'Any reply is fine')).toBe(true);
  });
});

describe('pilot demo lead name parsing', () => {
  it('"mera naam Rahul hai" captures Rahul, not "Rahul hai"', () => {
    expect(cleanLeadName('Rahul hai')).toBe('Rahul');
    expect(cleanLeadName('Rahul Sharma hai')).toBe('Rahul Sharma');
    expect(cleanLeadName('Rahul hoon')).toBe('Rahul');
    const lead = extractLead('clinic-front-desk', [
      'Kal shaam appointment chahiye, mera naam Rahul hai',
    ]);
    expect(lead.name).toBe('Rahul');
  });

  it('keeps normal names untouched', () => {
    expect(cleanLeadName('Rahul Sharma')).toBe('Rahul Sharma');
    const lead = extractLead('real-estate-follow-up', [
      'My name is Rahul Sharma, my number is 9876543210',
    ]);
    expect(lead.name).toBe('Rahul Sharma');
  });
});
