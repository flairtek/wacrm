import { describe, expect, it } from 'vitest';
import { estimateBroadcastCost } from './broadcast-cost';

describe('estimateBroadcastCost', () => {
  it('marketing: 1000 x 0.8631 + 18% GST', () => {
    const e = estimateBroadcastCost(1000, 'Marketing');
    expect(e.subtotal).toBe(863.1);
    expect(e.gst).toBe(155.36);
    expect(e.total).toBe(1018.46);
  });
  it('utility rate', () => {
    expect(estimateBroadcastCost(100, 'Utility').subtotal).toBe(11.5);
  });
  it('unknown category falls back to marketing (never understates)', () => {
    expect(estimateBroadcastCost(10, 'Whatever').perMessage).toBe(0.8631);
    expect(estimateBroadcastCost(10, null).category).toBe('Marketing');
  });
  it('zero/negative recipients cost zero', () => {
    expect(estimateBroadcastCost(0, 'Marketing').total).toBe(0);
    expect(estimateBroadcastCost(-5, 'Marketing').total).toBe(0);
  });
});
