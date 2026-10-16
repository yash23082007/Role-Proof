import { describe, expect, it } from 'vitest';
import { findingTone, formatDate, stateLabel } from '../lib/formatters';

describe('report formatting', () => {
  it('keeps uncertainty states readable and visually distinct', () => {
    expect(stateLabel('open')).toBe('Open question');
    expect(findingTone('conflict')).toBe('attention');
    expect(findingTone('consistent')).toBe('positive');
  });

  it('handles invalid timestamps without throwing', () => {
    expect(formatDate('not-a-date')).toBe('Date unavailable');
  });
});
