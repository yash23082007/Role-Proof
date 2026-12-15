import { describe, expect, it } from 'vitest';
import { demoSampleReport } from '../lib/demo-data';
import { diffFindings, findingTone, formatDate, redactSensitiveText, reportToMarkdown, ruleMeta, stateLabel } from '../lib/formatters';

describe('report formatting', () => {
  it('keeps uncertainty states readable and visually distinct', () => {
    expect(stateLabel('open')).toBe('Open question');
    expect(findingTone('conflict')).toBe('attention');
    expect(findingTone('consistent')).toBe('positive');
  });

  it('handles invalid timestamps without throwing', () => {
    expect(formatDate('not-a-date')).toBe('Date unavailable');
  });

  it('redacts email and phone details while preserving domain and structure', () => {
    const redacted = redactSensitiveText('Reply to maya.northstar@gmail.com or +91 98765 43210');
    expect(redacted).not.toContain('maya.northstar@gmail.com');
    expect(redacted).toContain('m***@gmail.com');
    expect(redacted).toContain('[redacted-phone]');
  });

  it('produces readable markdown and finding diffs', () => {
    const md = reportToMarkdown(demoSampleReport, { redact: true });
    expect(md).toContain('# RoleProof Evidence Review (RP-DEMO-SAMPLE)');
    expect(md).toContain('Structured review — not a fraud verdict.');
    expect(md).not.toContain('maya.northstar.jobs@gmail.com');
    expect(ruleMeta('R-PAYMENT-01').doesNotImply).toContain('Does not prove');

    const prev = [{ id: '1', rule_id: 'R-PAYMENT-01', severity: 'info', state: 'consistent', title: 'Fee', explanation: '', evidence: '', source_id: null }];
    const next = [{ id: '2', rule_id: 'R-PAYMENT-01', severity: 'medium', state: 'attention', title: 'Fee', explanation: '', evidence: '', source_id: null }];
    expect(diffFindings(prev, next)[0]).toContain('moved from Consistent statement to Review carefully');
  });
});
