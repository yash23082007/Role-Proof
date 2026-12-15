export type Claim = {
  label: string;
  value: string;
  artifact_id: string;
  original_value?: string | null;
  edited_at?: string | null;
};
export type Source = {
  id: string;
  url: string | null;
  kind: string;
  status: string;
  retrieved_at: string;
  excerpt: string;
  detail: string;
  filename?: string | null;
  char_count?: number;
};
export type Finding = {
  id: string;
  rule_id: string;
  severity: string;
  state: string;
  title: string;
  explanation: string;
  evidence: string;
  source_id: string | null;
};
export type Report = {
  id: string;
  created_at: string;
  updated_at: string;
  status: string;
  stage: string;
  error?: string | null;
  scope: string;
  limitations: string[];
  claims: Claim[];
  sources: Source[];
  findings: Finding[];
  methodology_version: string;
  source_count: number;
};
export type CreateCheckInput = { text?: string; listing_url?: string; source_urls?: string[]; files?: File[] };
