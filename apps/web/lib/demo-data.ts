import type { Report } from './schemas';

export const demoText = `Northstar Labs is hiring a Product Design Intern in Bengaluru. Work mode: hybrid, 3 days in office. Stipend: ₹35,000 per month. Apply by 30 November 2026 at https://northstarlabs.example/careers/design-intern. Contact: careers@northstarlabs.example. No application fee is required. Applicants should have a portfolio and be comfortable with Figma.

Recruiter message: Hi, I am Maya from Northstar Labs. Please complete your application at northstarlabs.example/careers/design-intern. A refundable equipment deposit of ₹2,000 is requested before onboarding. Reply to maya.northstar.jobs@gmail.com if you have questions.`;

export const demoSampleReport: Report = {
  id: 'RP-DEMO-SAMPLE',
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:02Z',
  status: 'completed',
  stage: 'complete',
  scope: 'Fictional synthetic sample showing how RoleProof links findings, editable claims, and source excerpts.',
  limitations: [
    'This is a synthetic sample report using fictional Northstar Labs details.',
    'No fraud verdict or probability score.',
    'Confirm important facts through an independently found official channel.',
  ],
  methodology_version: '0.1.0',
  source_count: 1,
  sources: [
    {
      id: 'demo-src-1',
      url: null,
      kind: 'user_supplied',
      status: 'supplied',
      retrieved_at: '2026-12-01T10:00:00Z',
      excerpt: demoText,
      detail: 'Excerpt from fictional synthetic sample text.',
      filename: 'northstar-sample.txt',
      char_count: demoText.length,
    },
  ],
  claims: [
    { label: 'Company', value: 'Northstar Labs', artifact_id: 'demo-src-1' },
    { label: 'Role title', value: 'Product Design Intern in Bengaluru', artifact_id: 'demo-src-1' },
    { label: 'Location / work mode', value: 'Bengaluru · hybrid', artifact_id: 'demo-src-1' },
    { label: 'Compensation', value: '₹35,000 per month', artifact_id: 'demo-src-1' },
    { label: 'Application deadline', value: '30 November 2026', artifact_id: 'demo-src-1' },
    { label: 'Application URL', value: 'https://northstarlabs.example/careers/design-intern', artifact_id: 'demo-src-1' },
    { label: 'Contact email', value: 'careers@northstarlabs.example; maya.northstar.jobs@gmail.com', artifact_id: 'demo-src-1' },
    { label: 'Payment / fee language', value: 'No application fee is required · A refundable equipment deposit of ₹2,000 is requested before onboarding', artifact_id: 'demo-src-1' },
  ],
  findings: [
    {
      id: 'demo-f-1',
      rule_id: 'R-PAYMENT-01',
      severity: 'medium',
      state: 'attention',
      title: 'A payment or deposit is mentioned',
      explanation: 'The supplied text includes a payment-related request. Verify any fee through an independently found official channel before paying.',
      evidence: 'A refundable equipment deposit of ₹2,000 is requested before onboarding',
      source_id: 'demo-src-1',
    },
    {
      id: 'demo-f-2',
      rule_id: 'R-DOMAIN-01',
      severity: 'medium',
      state: 'attention',
      title: 'Contact and application domains differ',
      explanation: 'The supplied contact email and application URL use different domains. Recruiters may use an agency or separate system; confirm authorization with the employer.',
      evidence: 'Email domains: northstarlabs.example, gmail.com · Application domain: northstarlabs.example',
      source_id: 'demo-src-1',
    },
    {
      id: 'demo-f-3',
      rule_id: 'R-AUTH-01',
      severity: 'info',
      state: 'open',
      title: 'Recruiter authorization remains open',
      explanation: 'The available evidence does not establish whether the recruiter is authorized. Find a trusted company contact independently.',
      evidence: 'No independent authorization source was checked.',
      source_id: null,
    },
  ],
};
