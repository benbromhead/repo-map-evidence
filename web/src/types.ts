export type ArmId = 'grep_selective_read' | 'map_selective_read' | 'map_plus_selector';

export type ReportMode = 'live' | 'fixture';

export type OutcomeType =
  | 'correct_evidence'
  | 'correct_abstention'
  | 'wrong_evidence_valid_span'
  | 'invalid_span'
  | 'false_abstention'
  | 'missed_evidence'
  | 'error';

export interface EvidenceReceipt {
  source_id: string;
  repo: string;
  commit: string;
  path: string;
  submitted_text_sha256: string;
  start: number;
  end: number;
  start_line: number | null;
  end_line: number | null;
  quoted_text: string;
  status: string;
  valid_span: boolean;
  validation_error: string | null;
}

export interface MetricRow {
  case_id: string;
  arm: ArmId;
  mode: string;
  model: string | null;
  version: string | null;
  outcome: OutcomeType;
  valid_span: boolean | null;
  right_evidence: boolean;
  abstained: boolean;
  end_to_end_ms: number;
  tool_calls: number;
  input_uncached_tokens: number | null;
  input_cached_tokens: number | null;
  output_tokens: number | null;
  selector_tokens: number | null;
  measured_cost: number | null;
  provider_latency_ms: number | null;
  repo_map_sha256: string | null;
  repo_map_chars: number;
  files_read: string[];
  additional_file_reads: number;
  downstream_context_chars: number;
  selector_input_chars: number | null;
  receipts: EvidenceReceipt[];
  evidence_receipts?: EvidenceReceipt[];
  api_status?: string | null;
  diagnostics_note?: string | null;
  error_message: string | null;
}

export interface ArmSummary {
  arm: ArmId;
  uses_repo_map: boolean;
  repo_map_sha256: string | null;
  n_cases: number;
  cited_gold_cases: number;
  abstain_gold_cases: number;
  correct_evidence_count: number;
  correct_abstention_count: number;
  wrong_evidence_valid_span_count: number;
  invalid_span_count: number;
  false_abstention_count: number;
  error_count: number;
  overall_accuracy: number;
  evidence_recall: number;
  coverage: number;
  abstention_accuracy: number;
  total_tool_calls: number;
  total_additional_file_reads: number;
  mean_additional_file_reads: number;
  total_downstream_context_chars: number;
  total_selector_input_chars: number | null;
  total_measured_tokens: number | null;
  tokens_per_success: number | null;
  total_measured_cost_usd: number | null;
  local_end_to_end_ms_total: number;
  provider_latency_ms_total: number | null;
}

export interface ReplayPayload {
  variant: string;
  mode: string;
  replay_label: string;
  live_api_run: boolean;
  run_timestamp_utc: string;
  controlled_condition: string;
  fixture: {
    fixture_id: string;
    repo: string;
    commit: string;
    line_ending_policy: string;
    repo_map_path: string;
    repo_map_sha256: string;
    repo_map_chars: number;
    n_cases: number;
  };
  invariants: {
    shared_map_checksum_identical_across_map_arms: boolean;
    no_map_baseline_reported_separately: boolean;
  };
  arm_summaries: Record<ArmId, ArmSummary>;
  rows: MetricRow[];
}

export interface SourceManifestItem {
  source_id: string;
  path: string;
  commit: string;
  sha256: string;
  code_points: number;
  bytes: number;
  lines: number;
}

export interface TaskCase {
  case_id: string;
  category: string;
  question: string;
}

export interface TasksManifest {
  fixture_id: string;
  repo: string;
  commit: string;
  commit_note: string;
  encoding: string;
  line_ending_policy: string;
  repo_root: string;
  repo_map: {
    path: string;
    sha256: string;
    code_points: number;
    bytes: number;
  };
  sources: SourceManifestItem[];
  cases: TaskCase[];
}

export interface AcceptedEvidence {
  path: string;
  start: number;
  end: number;
  start_line: number;
  end_line: number;
  must_contain: string[];
  core_values?: string[];
}

export interface GoldLabel {
  expected_status: 'cited' | 'abstain';
  expected_answer: string | null;
  accepted_evidence: AcceptedEvidence[];
  decoy_paths: string[];
}

export interface GoldLabelsManifest {
  fixture_id: string;
  commit: string;
  note: string;
  labels: Record<string, GoldLabel>;
}

export interface SelectorReplayCase {
  status: string;
  uncertain: boolean;
  confidence: number;
  note?: string;
  spans: Array<{
    source_id: string;
    start: number;
    end: number;
    text: string;
    score: number;
  }>;
  billing: null;
  diagnostics: {
    latency_ms: number | null;
    windows: number;
    windows_left_out: number;
  };
}

export interface SelectorReplayManifest {
  replay_label: string;
  live_api_run: boolean;
  disclaimer: string;
  model: string;
  version: string;
  cases: Record<string, SelectorReplayCase>;
}

export interface SyntheticRepoFile extends SourceManifestItem {
  content: string;
  codePointCount: number;
  utf8ByteLength: number;
  nonAsciiChars: string[];
}

export interface HighlightSpan {
  id: string;
  label: string;
  path: string;
  start: number;
  end: number;
  startLine: number;
  endLine: number;
  quotedText: string;
  kind: 'correct' | 'decoy' | 'gold' | 'grep';
  caseId?: string;
  arm?: ArmId;
  verifiedInBrowser: boolean;
}

export interface GrepMatch {
  path: string;
  lineNumber: number;
  lineText: string;
  startCp: number;
  endCp: number;
  matchText: string;
}
