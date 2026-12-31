import type { Report } from './schemas';

export const demoText = `Northstar Labs is hiring a Product Design Intern in Bengaluru. Work mode: hybrid, 3 days in office. Stipend: ₹35,000 per month. Apply by 30 November 2026 at https://northstarlabs.example/careers/design-intern. Contact: careers@northstarlabs.example. No application fee is required. Applicants should have a portfolio and be comfortable with Figma.

Recruiter message: Hi, I am Maya from Northstar Labs. Please complete your application at northstarlabs.example/careers/design-intern. A refundable equipment deposit of ₹2,000 is requested before onboarding. Reply to maya.northstar.jobs@gmail.com if you have questions.`;

const date = '2026-12-26T14:20:00Z';
export const demoSampleReport: Report = {
  id: 'RP-DEMO-SAMPLE',
  created_at: date,
  updated_at: date,
  status: 'completed',
  stage: 'complete',
  scope: 'Fictional evidence for a guided review. No live company was contacted.',
  limitations: [
    'All names, documents and retrieval results are fictional.',
    'Check important details through an independently located official contact.',
  ],
  methodology_version: '0.1.0',
  source_count: 4,
  sources: [
    [
      'Northbridge_Intern_Brief.pdf',
      '',
      'supplied',
      'Northbridge Applied Labs — Junior Product Research Intern. Location: Toronto, ON. Interns complete an unpaid six-week trial before stipend review. A $145 refundable hardware deposit is due before onboarding. Apply at https://northbridge-apply.example/intern.',
    ],
    [
      'recruiter_outreach.txt',
      '',
      'supplied',
      'From: talent.northbridge@gmail.com. The role is remote in Canada. Selected interns receive a $2,400 monthly stipend from week one.',
    ],
    [
      '',
      'https://northbridge-apply.example/intern',
      'retrieved',
      'Applications are open for Junior Product Research Intern at Northbridge Applied Labs.',
    ],
    ['', 'https://northbridge.example/careers', 'failed', ''],
  ].map(([filename, url, status, excerpt], i) => ({
    id: String(i + 1),
    kind: url ? 'public_page' : 'uploaded_file',
    filename: filename || null,
    url: url || null,
    status,
    excerpt,
    retrieved_at: date,
    detail:
      status === 'failed'
        ? 'Simulated page timeout. No text was available.'
        : 'Fictional source for this sample report.',
    char_count: excerpt.length,
  })),
  claims: [
    ['Company', 'Northbridge Applied Labs', '1'],
    ['Role title', 'Junior Product Research Intern', '1'],
    ['Location / work mode', 'Remote / Toronto, ON', '2'],
    ['Compensation', '$2,400 per month vs. unpaid trial', '1'],
    ['Contact email', 'talent.northbridge@gmail.com', '2'],
    ['Application URL', 'https://northbridge-apply.example/intern', '1'],
    ['Payment / fee language', '$145 refundable hardware deposit', '1'],
  ].map(([label, value, artifact_id]) => ({ label, value, artifact_id })),
  findings: [
    [
      'R-CONFLICT-01',
      'conflict',
      'Compensation differs across supplied sources',
      'The brief describes an unpaid trial. The recruiter promises a stipend from the first week.',
      'unpaid six-week trial · $2,400 monthly stipend',
      '2',
    ],
    [
      'R-PAYMENT-01',
      'attention',
      'A payment or deposit is mentioned',
      'The brief asks for a refundable hardware deposit before work begins.',
      '$145 refundable hardware deposit',
      '1',
    ],
    [
      'R-DOMAIN-01',
      'attention',
      'Contact and application domains differ',
      'The recruiter uses Gmail while the application uses a separate domain.',
      'talent.northbridge@gmail.com · northbridge-apply.example',
      '2',
    ],
    [
      'R-AUTH-01',
      'open',
      'Recruiter authorization remains open',
      'The available materials do not confirm who represents the company.',
      'No independent confirmation.',
      '',
    ],
  ].map(([rule_id, state, title, explanation, evidence, source_id], i) => ({
    id: String(i),
    rule_id,
    state,
    severity: state === 'open' ? 'info' : 'medium',
    title,
    explanation,
    evidence,
    source_id: source_id || null,
  })),
  questions: [
    [
      'Organization',
      'Can the opportunity be confirmed through an independently located official company website?',
      '',
    ],
    ['Compensation', 'Does the monthly stipend begin in week one or after the six-week trial?', '0'],
    ['Recruiter', 'Who at the company can confirm the recruiter’s authorization?', '3'],
    ['Payment', 'Why is a $145 hardware deposit requested before onboarding?', '1'],
    ['Contact', 'Can you confirm the offer from a company email address?', '2'],
  ].map(([topic, text, finding_id]) => ({ topic, text, finding_id })),
};
