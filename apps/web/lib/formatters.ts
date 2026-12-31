import type { Finding, Report } from './schemas';

export function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export function stateLabel(state: string) {
  return (
    (
      {
        attention: 'Review carefully',
        conflict: 'Inconsistency',
        consistent: 'Consistent statement',
        open: 'Open question',
      } as Record<string, string>
    )[state] || state
  );
}

export function findingTone(state: string) {
  if (state === 'attention' || state === 'conflict') return 'attention';
  if (state === 'consistent') return 'positive';
  return 'neutral';
}

export function ruleMeta(ruleId: string): { trigger: string; doesNotImply: string } {
  const catalog: Record<string, { trigger: string; doesNotImply: string }> = {
    'R-PAYMENT-01': {
      trigger: 'Payment / fee language claim',
      doesNotImply:
        'Does not prove a fee is illegitimate; verify any fee or deposit independently before paying.',
    },
    'R-DOMAIN-01': {
      trigger: 'Contact email & Application URL domains',
      doesNotImply:
        'Does not establish impersonation; agencies and ATS platforms routinely use separate domains.',
    },
    'R-EMAIL-01': {
      trigger: 'Contact email domain',
      doesNotImply: 'Does not prove fraud; verify the recruiter through an official company channel.',
    },
    'R-PROMISE-01': {
      trigger: 'Major promise claim',
      doesNotImply:
        'Does not establish bad faith; ask for specific, written terms before relying on broad guarantees.',
    },
    'R-SOURCE-01': {
      trigger: 'Company claim',
      doesNotImply:
        'Does not verify company registration or whether the sender represents that employer.',
    },
    'R-SCOPE-01': {
      trigger: 'No deterministic rule matched',
      doesNotImply:
        'Does not establish that the opportunity is safe; review is limited to supplied material.',
    },
    'R-AUTH-01': {
      trigger: 'Authorization check (always open)',
      doesNotImply:
        'Does not imply unauthorized recruiting; authorization cannot be confirmed from supplied text alone.',
    },
    'R-CONFLICT-01': {
      trigger: 'Cross-source claim comparison',
      doesNotImply: 'Does not show which source is wrong or outdated; confirm which detail is current.',
    },
  };
  return (
    catalog[ruleId] || {
      trigger: 'Deterministic review rule',
      doesNotImply: 'Does not establish fraud or safety on its own.',
    }
  );
}

export function redactSensitiveText(text: string): string {
  return text
    .replace(/\b([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/g, '$1***@$2')
    .replace(/\+?\d[\d\s().-]{7,}\d/g, '[redacted-phone]');
}

export function diffFindings(previous: Finding[], next: Finding[]): string[] {
  const prevMap = new Map(previous.map((item) => [`${item.rule_id}::${item.title}`, item]));
  const nextMap = new Map(next.map((item) => [`${item.rule_id}::${item.title}`, item]));
  const changes: string[] = [];

  for (const [key, item] of nextMap) {
    const oldItem = prevMap.get(key);
    if (!oldItem) {
      changes.push(`${item.rule_id} added (${stateLabel(item.state)})`);
    } else if (oldItem.state !== item.state) {
      changes.push(
        `${item.rule_id} moved from ${stateLabel(oldItem.state)} to ${stateLabel(item.state)}`,
      );
    }
  }
  for (const [key, item] of prevMap) {
    if (!nextMap.has(key)) {
      changes.push(`${item.rule_id} cleared (was ${stateLabel(item.state)})`);
    }
  }
  return changes;
}

export function reportToMarkdown(report: Report, options: { redact?: boolean } = {}): string {
  const clean = (value: string) => (options.redact ? redactSensitiveText(value) : value);
  const lines: string[] = [
    `# RoleProof Evidence Review (${report.id})`,
    '',
    `- **Created:** ${formatDate(report.created_at)}`,
    `- **Status:** ${report.status} (${report.methodology_version} method)`,
    `- **Scope:** ${report.scope}`,
    '- **Notice:** Structured review — not a fraud verdict.',
    '',
    '## Extracted Claims',
    ...report.claims.map((claim) => `- **${claim.label}:** ${clean(claim.value)}`),
    '',
    '## Findings & Open Questions',
    ...report.findings.map(
      (item) =>
        `- **[${stateLabel(item.state)}] ${item.title}** (\`${item.rule_id}\`): ${clean(item.explanation)} — *Evidence:* ${clean(item.evidence)}`,
    ),
    '',
    '## Follow-up questions',
    ...report.questions.map((q) => '- ' + q.text),
    '',
    '## Source Trail',
    ...report.sources.map(
      (src) =>
        `- **${clean(src.filename || src.url || 'Supplied text')}** (${src.status}): ${clean(src.detail)}`,
    ),
    '',
    '## Scope Limits',
    ...report.limitations.map((lim) => `- ${lim}`),
  ];
  return lines.join('\n');
}
