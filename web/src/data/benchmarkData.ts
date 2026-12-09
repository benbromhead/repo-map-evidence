import replayJson from '../../../examples/fixture-replay.json';
import liveReplayJson from '../../../examples/live_osp_gen1_report.json';
import tasksJson from '../../../fixtures/tasks.json';
import goldLabelsJson from '../../../fixtures/gold_labels.json';
import selectorReplayJson from '../../../fixtures/selector_replay.json';
import repoMapRaw from '../../../fixtures/repo_map.txt?raw';

import changelogRaw from '../../../fixtures/synthetic_repo/docs/changelog.md?raw';
import v1PolicyRaw from '../../../fixtures/synthetic_repo/docs/v1/settlement_policy.md?raw';
import v2PolicyRaw from '../../../fixtures/synthetic_repo/docs/v2/settlement_policy.md?raw';
import billingInitRaw from '../../../fixtures/synthetic_repo/packages/billing_core/__init__.py?raw';
import billingFeesRaw from '../../../fixtures/synthetic_repo/packages/billing_core/fees.py?raw';
import billingLegacyFeesRaw from '../../../fixtures/synthetic_repo/packages/billing_core/legacy_fees.py?raw';
import billingRetryRaw from '../../../fixtures/synthetic_repo/packages/billing_core/retry.py?raw';
import ledgerInitRaw from '../../../fixtures/synthetic_repo/packages/ledger_engine/__init__.py?raw';
import ledgerAuditRaw from '../../../fixtures/synthetic_repo/packages/ledger_engine/audit.py?raw';
import ledgerRetryRaw from '../../../fixtures/synthetic_repo/packages/ledger_engine/retry.py?raw';
import ledgerSettlementRaw from '../../../fixtures/synthetic_repo/packages/ledger_engine/settlement.py?raw';

import type {
  ArmId,
  GoldLabelsManifest,
  GrepMatch,
  HighlightSpan,
  MetricRow,
  ReplayPayload,
  SelectorReplayManifest,
  SyntheticRepoFile,
  TasksManifest,
} from '../types';

export const REPLAY_DATA = replayJson as unknown as ReplayPayload;
export const FIXTURE_REPLAY_DATA = REPLAY_DATA;
export const LIVE_REPLAY_DATA = liveReplayJson as unknown as ReplayPayload;
export const TASKS_DATA = tasksJson as unknown as TasksManifest;
export const GOLD_LABELS_DATA = goldLabelsJson as unknown as GoldLabelsManifest;
export const SELECTOR_REPLAY_DATA = selectorReplayJson as unknown as SelectorReplayManifest;
export const REPO_MAP_TEXT: string = repoMapRaw;

const RAW_FILES_BY_PATH: Record<string, string> = {
  'docs/changelog.md': changelogRaw,
  'docs/v1/settlement_policy.md': v1PolicyRaw,
  'docs/v2/settlement_policy.md': v2PolicyRaw,
  'packages/billing_core/__init__.py': billingInitRaw,
  'packages/billing_core/fees.py': billingFeesRaw,
  'packages/billing_core/legacy_fees.py': billingLegacyFeesRaw,
  'packages/billing_core/retry.py': billingRetryRaw,
  'packages/ledger_engine/__init__.py': ledgerInitRaw,
  'packages/ledger_engine/audit.py': ledgerAuditRaw,
  'packages/ledger_engine/retry.py': ledgerRetryRaw,
  'packages/ledger_engine/settlement.py': ledgerSettlementRaw,
};

const utf8Encoder = new TextEncoder();

export function utf8ByteLength(text: string): number {
  return utf8Encoder.encode(text).length;
}

export function codePointLength(text: string): number {
  return Array.from(text).length;
}

export function sliceByCodePoints(text: string, start: number, end: number): string {
  const cps = Array.from(text);
  if (start < 0 || end > cps.length || start >= end) {
    return '';
  }
  return cps.slice(start, end).join('');
}

export function deriveLineRangeFromCodePoints(
  text: string,
  start: number,
  end: number,
): { startLine: number; endLine: number } {
  const cps = Array.from(text);
  let startLine = 1;
  for (let i = 0; i < Math.min(start, cps.length); i++) {
    if (cps[i] === '\n') startLine += 1;
  }
  let endLine = startLine;
  for (let i = start; i < Math.min(Math.max(end - 1, start), cps.length); i++) {
    if (cps[i] === '\n') endLine += 1;
  }
  return { startLine, endLine };
}

export function verifyCodePointSpan(
  text: string,
  start: number,
  end: number,
  expectedQuoted: string,
): {
  valid: boolean;
  actualSlice: string;
  codePointCount: number;
  startLine: number;
  endLine: number;
} {
  const cps = Array.from(text);
  const inBounds = Number.isInteger(start) && Number.isInteger(end) && start >= 0 && start < end && end <= cps.length;
  if (!inBounds) {
    return {
      valid: false,
      actualSlice: '',
      codePointCount: cps.length,
      startLine: 1,
      endLine: 1,
    };
  }
  const actualSlice = cps.slice(start, end).join('');
  const { startLine, endLine } = deriveLineRangeFromCodePoints(text, start, end);
  return {
    valid: actualSlice === expectedQuoted,
    actualSlice,
    codePointCount: cps.length,
    startLine,
    endLine,
  };
}

export const SYNTHETIC_REPO_FILES: SyntheticRepoFile[] = TASKS_DATA.sources.map((src) => {
  const content = RAW_FILES_BY_PATH[src.path] ?? '';
  const cps = Array.from(content);
  const nonAsciiSet = new Set<string>();
  for (const ch of cps) {
    if ((ch.codePointAt(0) ?? 0) > 127) {
      nonAsciiSet.add(ch);
    }
  }
  return {
    ...src,
    content,
    codePointCount: cps.length,
    utf8ByteLength: utf8ByteLength(content),
    nonAsciiChars: Array.from(nonAsciiSet).sort(),
  };
});

export const FILES_BY_PATH: Record<string, SyntheticRepoFile> = Object.fromEntries(
  SYNTHETIC_REPO_FILES.map((f) => [f.path, f]),
);

export const ARM_ORDER: ArmId[] = [
  'grep_selective_read',
  'map_selective_read',
  'map_plus_selector',
];

export const ARM_META: Record<
  ArmId,
  {
    id: ArmId;
    label: string;
    shortLabel: string;
    subtitle: string;
    liveTakeaway: string;
    fixtureTakeaway: string;
    usesMap: boolean;
    accentColor: string;
    badgeClasses: string;
    borderClasses: string;
    description: string;
  }
> = {
  grep_selective_read: {
    id: 'grep_selective_read',
    label: 'Grep + read files',
    shortLabel: 'Grep + read files',
    subtitle: 'Plain text search and direct file reads (no repo map)',
    liveTakeaway:
      'Searches with grep and reads matching files directly — fast and cheap, wins on unique symbols and absent features → 4/6',
    fixtureTakeaway:
      'Searches with grep and reads matching files directly — fast and cheap, wins on unique symbols and absent features → 4/6',
    usesMap: false,
    accentColor: '#475569',
    badgeClasses: 'bg-slate-100 text-slate-800 border-slate-300',
    borderClasses: 'border-slate-300',
    description:
      'Searches with grep and reads matching files directly — fast and cheap, wins on unique symbols and absent features.',
  },
  map_selective_read: {
    id: 'map_selective_read',
    label: 'Repo map + read files',
    shortLabel: 'Repo map + read files',
    subtitle: 'Shared repo map + reading whole shortlisted files',
    liveTakeaway:
      'Uses the repo map to pick files and reads them whole — high recall, but passes more code and guesses on the missing feature → 5/6',
    fixtureTakeaway:
      'Uses the repo map to pick files and reads them whole — high recall, but passes more code and guesses on the missing feature → 5/6',
    usesMap: true,
    accentColor: '#0284c7',
    badgeClasses: 'bg-sky-50 text-sky-900 border-sky-200',
    borderClasses: 'border-sky-300',
    description:
      'Uses the repo map to pick files and reads them whole — high recall, but passes more code and guesses on the missing feature.',
  },
  map_plus_selector: {
    id: 'map_plus_selector',
    label: 'Repo map + osp-gen1 lookup',
    shortLabel: 'Repo map + osp-gen1',
    subtitle: 'Shared repo map + osp-gen1 pulls only relevant lines',
    liveTakeaway:
      "Uses the repo map to pick candidate files, then asks osp-gen1 to pull just the relevant lines — trims code passed onward and says 'Not found' cleanly, but honestly missed 3 cases live → 3/6",
    fixtureTakeaway:
      "Uses the repo map to pick candidate files, then extracts only relevant lines — trims code passed onward and says 'Not found' cleanly in offline sample data → 5/6",
    usesMap: true,
    accentColor: '#4f46e5',
    badgeClasses: 'bg-indigo-50 text-indigo-900 border-indigo-200',
    borderClasses: 'border-indigo-300',
    description:
      "Uses the repo map to pick candidate files, then asks osp-gen1 to pull just the relevant lines — trims code passed onward and says 'Not found' cleanly.",
  },
};

export interface SpotlightItem {
  id: string;
  caseId: string;
  arm: ArmId;
  tag: string;
  tagStyle: 'emerald' | 'rose' | 'amber';
  title: string;
  summary: string;
  metricHighlight: string;
  targetFile: string;
}

export const SPOTLIGHT_ITEMS: SpotlightItem[] = [
  {
    id: 'spot-case-01',
    caseId: 'case_01_unique_symbol',
    arm: 'grep_selective_read',
    tag: 'SIMPLE GREP WINS',
    tagStyle: 'emerald',
    title: 'Unique Symbol: Grep + read files beats both repo-map setups',
    summary:
      'The unique symbol verify_journal_balance is found in 1 file read with zero repo-map or extra lookup overhead (1,114 chars passed to LLM vs. 3,688 for Repo map + read files).',
    metricHighlight: '1 file read · 1,114 chars passed to LLM · 0 map overhead',
    targetFile: 'packages/ledger_engine/audit.py',
  },
  {
    id: 'spot-case-04',
    caseId: 'case_04_enterprise_fee_override',
    arm: 'map_plus_selector',
    tag: 'DIRECT READS BEAT OLD FILE TRAP',
    tagStyle: 'rose',
    title: 'Legacy Fee Trap: Direct reads find the active rule; offline sample hits deprecated file',
    summary:
      'Repo map + read files and Grep + read files find the active v2 rule (25 bps in fees.py). The offline sample lookup quotes deprecated legacy_fees.py (15 bps) instead — a real quote from the wrong file.',
    metricHighlight: 'legacy_fees.py L8–L10 · Real quote, wrong file/line',
    targetFile: 'packages/billing_core/legacy_fees.py',
  },
  {
    id: 'spot-case-06',
    caseId: 'case_06_absent_usdc_rail',
    arm: 'grep_selective_read',
    tag: "CLEAN 'NOT FOUND' WIN",
    tagStyle: 'amber',
    title: "Missing USDC Rail: Grep says 'Not found' in 630 chars; Repo map + read guesses",
    summary:
      "The USDC rail does not exist in this codebase. Grep + read files checks changelog.md (630 chars) and cleanly says 'Not found', while Repo map + read files guesses a real quote from settlement.py.",
    metricHighlight: "Grep: 630 chars ('Not found') · Repo map + read: wrong file/line",
    targetFile: 'docs/changelog.md',
  },
];

export const LIVE_SPOTLIGHT_ITEMS: SpotlightItem[] = [
  {
    id: 'live-spot-case-03',
    caseId: 'case_03_eur_settlement_cutoff',
    arm: 'map_plus_selector',
    tag: 'LIVE OSP-GEN1 WIN',
    tagStyle: 'emerald',
    title: 'EUR v2 Cutoff: osp-gen1 finds the exact v2 cutoff where Grep hits the changelog',
    summary:
      'Grep + read files quotes docs/changelog.md (real quote, wrong file/line). Live osp-gen1 pinpoints "16:00 UTC" on settlement.py L30 while trimming code passed to the LLM from 4,374 to 2,583 chars.',
    metricHighlight: 'settlement.py L30 · 494 tokens · $0.000015',
    targetFile: 'packages/ledger_engine/settlement.py',
  },
  {
    id: 'live-spot-case-04',
    caseId: 'case_04_enterprise_fee_override',
    arm: 'map_plus_selector',
    tag: 'HONEST LIVE MISS',
    tagStyle: 'rose',
    title: "Legacy Fee Trap: Repo map + read files wins; osp-gen1 misses (says 'Not found')",
    summary:
      "Because v2 removed legacy enterprise overrides, live osp-gen1 returned empty (missed / said 'Not found'). Both Repo map + read files and Grep + read files found ACTIVE_ENTERPRISE_RULE.",
    metricHighlight: "osp-gen1: Missed (said 'Not found') · Repo map + read: Correct",
    targetFile: 'packages/billing_core/fees.py',
  },
  {
    id: 'live-spot-case-06',
    caseId: 'case_06_absent_usdc_rail',
    arm: 'map_plus_selector',
    tag: "CLEAN 'NOT FOUND'",
    tagStyle: 'amber',
    title: "Missing USDC Rail: Grep & osp-gen1 say 'Not found'; Repo map + read guesses",
    summary:
      "The USDC rail does not exist in this codebase. Repo map + read files guesses an unrelated quote from settlement.py, while Grep (630 chars) and live osp-gen1 (636 tokens, $0.000019) both cleanly say 'Not found'.",
    metricHighlight: "Grep & osp-gen1: Correct 'Not found' · Repo map + read: wrong",
    targetFile: 'packages/ledger_engine/settlement.py',
  },
];

export const CASE_SHORT_LABELS: Record<string, string> = {
  case_01_unique_symbol: 'Q1: Unique Symbol',
  case_02_duplicated_retry_policy: 'Q2: Duplicate RetryPolicy',
  case_03_eur_settlement_cutoff: 'Q3: EUR v2 Cutoff',
  case_04_enterprise_fee_override: 'Q4: Legacy Fee Trap',
  case_05_jpy_holiday_unicode: 'Q5: JPY Holiday',
  case_06_absent_usdc_rail: 'Q6: Missing USDC Rail',
};

export function getRow(
  caseId: string,
  arm: ArmId,
  data: ReplayPayload = REPLAY_DATA,
): MetricRow | undefined {
  return data.rows.find((r) => r.case_id === caseId && r.arm === arm);
}

export function getRowsForCase(
  caseId: string,
  data: ReplayPayload = REPLAY_DATA,
): Record<ArmId, MetricRow> {
  const result = {} as Record<ArmId, MetricRow>;
  for (const arm of ARM_ORDER) {
    const row = getRow(caseId, arm, data);
    if (row) {
      result[arm] = row;
    }
  }
  return result;
}

export function getAllSpansForFile(
  path: string,
  data: ReplayPayload = REPLAY_DATA,
): HighlightSpan[] {
  const file = FILES_BY_PATH[path];
  if (!file) return [];

  const spans: HighlightSpan[] = [];
  const seenKey = new Set<string>();

  for (const row of data.rows) {
    for (const r of row.receipts) {
      if (r.path !== path) continue;
      const key = `receipt:${row.case_id}:${row.arm}:${r.start}:${r.end}`;
      if (seenKey.has(key)) continue;
      seenKey.add(key);

      const check = verifyCodePointSpan(file.content, r.start, r.end, r.quoted_text);
      spans.push({
        id: key,
        label: `${CASE_SHORT_LABELS[row.case_id] ?? row.case_id} · ${ARM_META[row.arm].shortLabel}`,
        path,
        start: r.start,
        end: r.end,
        startLine: r.start_line ?? check.startLine,
        endLine: r.end_line ?? check.endLine,
        quotedText: r.quoted_text,
        kind: row.right_evidence ? 'correct' : 'decoy',
        caseId: row.case_id,
        arm: row.arm,
        verifiedInBrowser: check.valid,
      });
    }
  }

  for (const [caseId, gold] of Object.entries(GOLD_LABELS_DATA.labels)) {
    for (const acc of gold.accepted_evidence) {
      if (acc.path !== path) continue;
      const key = `gold:${caseId}:${acc.start}:${acc.end}`;
      if (seenKey.has(key)) continue;
      seenKey.add(key);
      const sliced = sliceByCodePoints(file.content, acc.start, acc.end);
      spans.push({
        id: key,
        label: `Reference Answer · ${CASE_SHORT_LABELS[caseId] ?? caseId}`,
        path,
        start: acc.start,
        end: acc.end,
        startLine: acc.start_line,
        endLine: acc.end_line,
        quotedText: sliced,
        kind: 'gold',
        caseId,
        verifiedInBrowser: sliced.length > 0,
      });
    }
  }

  return spans;
}

/**
 * Pure TypeScript in-browser lexical grep across all 11 synthetic repository files.
 * Computes exact Unicode code-point offsets via Array.from(text) to stay 100% consistent
 * with Python's code-point evidence receipt contract.
 */
export function runInBrowserGrep(
  rawQuery: string,
  options: { caseSensitive: boolean; useRegex: boolean },
): { matches: GrepMatch[]; error: string | null } {
  const query = rawQuery.trim();
  if (!query) {
    return { matches: [], error: null };
  }

  let regex: RegExp;
  try {
    const flags = options.caseSensitive ? 'gu' : 'giu';
    if (options.useRegex) {
      regex = new RegExp(query, flags);
    } else {
      const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      regex = new RegExp(escaped, flags);
    }
  } catch (err) {
    return {
      matches: [],
      error: err instanceof Error ? err.message : 'Invalid regular expression',
    };
  }

  const matches: GrepMatch[] = [];
  for (const file of SYNTHETIC_REPO_FILES) {
    const lines = file.content.split('\n');
    let lineStartCp = 0;

    for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
      const line = lines[lineIdx] ?? '';
      const lineCps = Array.from(line);
      regex.lastIndex = 0;

      // Map UTF-16 index within line -> Unicode code-point offset within line
      const utf16ToCp: number[] = new Array<number>(line.length + 1);
      let utf16Pos = 0;
      for (let cpIdx = 0; cpIdx < lineCps.length; cpIdx++) {
        const ch = lineCps[cpIdx] ?? '';
        for (let k = 0; k < ch.length; k++) {
          utf16ToCp[utf16Pos + k] = cpIdx;
        }
        utf16Pos += ch.length;
      }
      utf16ToCp[line.length] = lineCps.length;

      let m: RegExpExecArray | null;
      let guard = 0;
      while ((m = regex.exec(line)) !== null && guard < 100) {
        guard += 1;
        if (m[0].length === 0) {
          regex.lastIndex += 1;
          continue;
        }
        const localStartCp = utf16ToCp[m.index] ?? 0;
        const localEndCp = utf16ToCp[m.index + m[0].length] ?? lineCps.length;
        matches.push({
          path: file.path,
          lineNumber: lineIdx + 1,
          lineText: line,
          startCp: lineStartCp + localStartCp,
          endCp: lineStartCp + localEndCp,
          matchText: m[0],
        });
      }

      lineStartCp += lineCps.length + 1; // +1 for '\n'
    }
  }

  return { matches, error: null };
}

export const GREP_PRESETS: Array<{ label: string; query: string; note: string }> = [
  { label: 'verify_journal_balance', query: 'verify_journal_balance', note: 'C1 unique symbol' },
  { label: 'RetryPolicy', query: 'RetryPolicy', note: 'C2 duplicated across 2 packages' },
  { label: 'EUR (€)', query: 'EUR (€)', note: 'C3 versioned v1 vs v2 docs' },
  { label: 'enterprise', query: 'enterprise', note: 'C4 active v2 vs legacy decoy' },
  { label: 'JPY (¥)', query: 'JPY (¥)', note: 'C5 holiday settlement calendar rule' },
  { label: 'USDC', query: 'USDC', note: 'C6 absent rail (0 hits)' },
];
