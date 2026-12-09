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
    usesMap: boolean;
    accentColor: string;
    badgeClasses: string;
    borderClasses: string;
    description: string;
  }
> = {
  grep_selective_read: {
    id: 'grep_selective_read',
    label: 'grep_selective_read',
    shortLabel: 'No-Map Grep',
    subtitle: 'Local lexical grep + windowed reads',
    usesMap: false,
    accentColor: '#475569',
    badgeClasses: 'bg-slate-100 text-slate-800 border-slate-300',
    borderClasses: 'border-slate-300',
    description:
      'Never loads repo_map.txt (repo_map_sha256: null). Scans repository files lexically and reads top hit(s). Lowest total footprint; wins unique symbol and abstention cases, struggles on versioned/duplicated symbols.',
  },
  map_selective_read: {
    id: 'map_selective_read',
    label: 'map_selective_read',
    shortLabel: 'Map + Read',
    subtitle: 'Shared repo_map.txt + targeted file reads',
    usesMap: true,
    accentColor: '#0284c7',
    badgeClasses: 'bg-sky-50 text-sky-900 border-sky-200',
    borderClasses: 'border-sky-300',
    description:
      'Loads checked-in repo_map.txt (2,574 chars) and passes full shortlisted files downstream. Achieves 1.00 evidence recall (beats selector on legacy fee decoy), but fails to abstain on unanswerable USDC task.',
  },
  map_plus_selector: {
    id: 'map_plus_selector',
    label: 'map_plus_selector',
    shortLabel: 'Map + osp-gen1',
    subtitle: 'Shared repo_map.txt + extra osp-gen1 lookup step',
    usesMap: true,
    accentColor: '#4f46e5',
    badgeClasses: 'bg-indigo-50 text-indigo-900 border-indigo-200',
    borderClasses: 'border-indigo-300',
    description:
      'Uses identical repo_map.txt outline, then runs an extra osp-gen1 lookup pass on shortlisted files to narrow downstream context while tracking API tokens and cost separately.',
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
    tag: 'NO-MAP BASELINE WINS',
    tagStyle: 'emerald',
    title: 'case_01_unique_symbol: Grep beats both map arms',
    summary:
      'Unique symbol verify_journal_balance resolves in 1 file read with zero repo-map or selector overhead (1,114 chars vs 3,688 / 2,710+1,114).',
    metricHighlight: '1 read · 1,114 chars · 0 map overhead',
    targetFile: 'packages/ledger_engine/audit.py',
  },
  {
    id: 'spot-case-04',
    caseId: 'case_04_enterprise_fee_override',
    arm: 'map_plus_selector',
    tag: 'MAPPED READS BEAT DECOY',
    tagStyle: 'rose',
    title: 'case_04_enterprise_fee_override: Mapped read beats deprecated-file decoy',
    summary:
      'map_selective_read & grep retrieve the active v2 rule (25 bps in fees.py). The fixture replay quotes deprecated legacy_fees.py (15 bps) instead — a real quote from the wrong file.',
    metricHighlight: 'legacy_fees.py L8–L10 · decoy failure',
    targetFile: 'packages/billing_core/legacy_fees.py',
  },
  {
    id: 'spot-case-06',
    caseId: 'case_06_absent_usdc_rail',
    arm: 'grep_selective_read',
    tag: 'CHEAPER ABSTENTION WIN',
    tagStyle: 'amber',
    title: 'case_06_absent_usdc_rail: Grep abstains in 630 chars; Map+Read misfires',
    summary:
      'USDC stablecoin rail does not exist. grep_selective_read reads docs/changelog.md (630 chars) and abstains; map_selective_read falsely cites settlement.py; map_plus_selector abstains after 2,574 + 2,250 chars.',
    metricHighlight: 'Grep: 630 chars abstain · Map+Read: wrong_evidence',
    targetFile: 'docs/changelog.md',
  },
];

export const LIVE_SPOTLIGHT_ITEMS: SpotlightItem[] = [
  {
    id: 'live-spot-case-03',
    caseId: 'case_03_eur_settlement_cutoff',
    arm: 'map_plus_selector',
    tag: 'LIVE LOOKUP WIN (EUR v2)',
    tagStyle: 'emerald',
    title: 'case_03_eur_settlement_cutoff: osp-gen1 finds v2 cutoff where grep hits changelog',
    summary:
      'grep_selective_read cites docs/changelog.md (wrong lines). Live osp-gen1 pinpoints "16:00 UTC" on settlement.py L30 while trimming downstream context from 4,374 to 2,583 chars.',
    metricHighlight: 'settlement.py L30 · 494 tok · $0.000015',
    targetFile: 'packages/ledger_engine/settlement.py',
  },
  {
    id: 'live-spot-case-04',
    caseId: 'case_04_enterprise_fee_override',
    arm: 'map_plus_selector',
    tag: 'MAPPED READS WIN (HONEST MISS)',
    tagStyle: 'rose',
    title: 'case_04_enterprise_fee_override: Map+Read wins; osp-gen1 returns empty',
    summary:
      'Because v2 removed legacy enterprise overrides, live osp-gen1 returns empty (false abstention). Reading mapped files directly and grep both cite ACTIVE_ENTERPRISE_RULE.',
    metricHighlight: 'osp-gen1: false abstention · Map+Read: correct',
    targetFile: 'packages/billing_core/fees.py',
  },
  {
    id: 'live-spot-case-06',
    caseId: 'case_06_absent_usdc_rail',
    arm: 'map_plus_selector',
    tag: 'CLEAN ABSTENTION VS MAP+READ',
    tagStyle: 'amber',
    title: 'case_06_absent_usdc_rail: Grep & osp-gen1 abstain; Map+Read misfires',
    summary:
      'USDC stablecoin rail does not exist. map_selective_read falsely cites settlement.py; simple grep (630 chars) and live osp-gen1 (636 tok, $0.000019) both abstain cleanly.',
    metricHighlight: 'osp-gen1 & Grep: Abstain ✓ · Map+Read: wrong',
    targetFile: 'packages/ledger_engine/settlement.py',
  },
];

export const CASE_SHORT_LABELS: Record<string, string> = {
  case_01_unique_symbol: 'C1: Unique Symbol',
  case_02_duplicated_retry_policy: 'C2: Dup RetryPolicy',
  case_03_eur_settlement_cutoff: 'C3: EUR v2 Cutoff',
  case_04_enterprise_fee_override: 'C4: Legacy Fee Trap',
  case_05_jpy_holiday_unicode: 'C5: JPY Holiday',
  case_06_absent_usdc_rail: 'C6: Absent USDC',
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
        label: `Gold Ground Truth · ${CASE_SHORT_LABELS[caseId] ?? caseId}`,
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
