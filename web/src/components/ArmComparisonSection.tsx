import {
  ArrowUpRight,
  CheckCircle2,
  Hash,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  ARM_META,
  ARM_ORDER,
  LIVE_SPOTLIGHT_ITEMS,
  SPOTLIGHT_ITEMS,
  type SpotlightItem,
} from '../data/benchmarkData';
import type { ArmId, ReplayPayload, ReportMode } from '../types';

interface ArmComparisonProps {
  data: ReplayPayload;
  reportMode: ReportMode;
}

interface SpotlightSectionProps {
  reportMode: ReportMode;
  selectedCaseId: string;
  onSelectSpotlight: (item: SpotlightItem) => void;
}

function formatPct(val: number): string {
  return `${Math.round(val * 100)}%`;
}

export function ArmComparisonSection({ data, reportMode }: ArmComparisonProps) {
  const isLive = reportMode === 'live';
  return (
    <section aria-label="Arm comparison and shared map integrity" className="space-y-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold tracking-tight text-slate-900">
            1. Controlled 3-Arm Comparison &amp; Shared-Map Integrity
          </h2>
          <p className="text-[11px] text-slate-600">
            Same pinned snapshot, 6 tasks, separate ground truth. Map arms share identical{' '}
            <code className="font-mono text-slate-800">repo_map.txt</code> SHA-256;{' '}
            <code className="font-mono text-slate-800">grep_selective_read</code> never loads it.
          </p>
        </div>
        <span className="font-mono text-[11px] text-slate-500">
          Shared map invariant:{' '}
          <strong className="text-emerald-700">
            {String(data.invariants.shared_map_checksum_identical_across_map_arms)}
          </strong>{' '}
          · No-map separate:{' '}
          <strong className="text-emerald-700">
            {String(data.invariants.no_map_baseline_reported_separately)}
          </strong>
        </span>
      </div>

      {/* 3 Arm Summary Cards */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        {ARM_ORDER.map((armId: ArmId) => {
          const summary = data.arm_summaries[armId];
          const meta = ARM_META[armId];
          const okCount = summary.correct_evidence_count + summary.correct_abstention_count;
          const mapCharsTotal = summary.uses_repo_map
            ? data.fixture.repo_map_chars * summary.n_cases
            : 0;
          const readOnlyChars = summary.total_downstream_context_chars - mapCharsTotal;
          const tokStr =
            summary.total_measured_tokens !== null
              ? `${summary.total_measured_tokens.toLocaleString()} tok`
              : 'null';
          const costStr =
            summary.total_measured_cost_usd !== null
              ? `$${summary.total_measured_cost_usd.toFixed(6)}`
              : 'null';

          return (
            <div
              key={armId}
              className={`flex flex-col justify-between rounded-xl border bg-white p-3 shadow-sm ${meta.borderClasses}`}
            >
              <div className="space-y-2">
                {/* Title + Map Checksum Integrity Badge */}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: meta.accentColor }}
                      />
                      <h3 className="font-mono text-xs font-bold text-slate-900">{meta.label}</h3>
                    </div>
                    <p className="text-[11px] text-slate-500">{meta.subtitle}</p>
                  </div>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-800">
                    {okCount}/{summary.n_cases} OK
                  </span>
                </div>

                {/* Integrity badge */}
                {summary.repo_map_sha256 ? (
                  <div
                    className="flex items-center justify-between gap-2 rounded-md border border-emerald-200 bg-emerald-50/80 px-2 py-1 font-mono text-[10px] text-emerald-900"
                    title={`Verified SHA-256: ${summary.repo_map_sha256}`}
                  >
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <ShieldCheck className="h-3 w-3 text-emerald-600" />
                      repo_map_sha256
                    </span>
                    <span>{summary.repo_map_sha256.slice(0, 16)}…</span>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-100/90 px-2 py-1 font-mono text-[10px] text-slate-700">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <Hash className="h-3 w-3 text-slate-500" />
                      repo_map_sha256
                    </span>
                    <span className="rounded bg-slate-200 px-1.5 py-0.5 font-semibold text-slate-800">
                      null (no map)
                    </span>
                  </div>
                )}

                {/* Core Metrics Grid */}
                <div className="grid grid-cols-4 gap-1.5">
                  <div className="rounded-md border border-slate-100 bg-slate-50 px-2 py-1">
                    <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-500">
                      Recall
                    </div>
                    <div className="font-mono text-sm font-bold tabular-nums text-slate-900">
                      {summary.evidence_recall.toFixed(2)}
                    </div>
                  </div>
                  <div className="rounded-md border border-slate-100 bg-slate-50 px-2 py-1">
                    <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-500">
                      Abstain
                    </div>
                    <div
                      className={`font-mono text-sm font-bold tabular-nums ${
                        summary.abstention_accuracy === 1 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {summary.abstention_accuracy.toFixed(2)}
                    </div>
                  </div>
                  <div className="rounded-md border border-slate-100 bg-slate-50 px-2 py-1">
                    <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-500">
                      Reads
                    </div>
                    <div className="font-mono text-sm font-bold tabular-nums text-slate-900">
                      {summary.total_additional_file_reads}
                    </div>
                  </div>
                  <div className="rounded-md border border-slate-100 bg-slate-50 px-2 py-1">
                    <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-500">
                      Cov
                    </div>
                    <div className="font-mono text-sm font-bold tabular-nums text-slate-900">
                      {formatPct(summary.coverage)}
                    </div>
                  </div>
                </div>

                {/* Character & Null Billing Accounting */}
                <div className="space-y-0.5 rounded-md border border-slate-200/80 bg-slate-50/50 px-2.5 py-1.5 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">
                      Downstream{' '}
                      <span className="font-mono text-[10px] text-slate-400">
                        ({mapCharsTotal.toLocaleString()}+{readOnlyChars.toLocaleString()})
                      </span>
                    </span>
                    <span className="font-mono font-bold tabular-nums text-slate-900">
                      {summary.total_downstream_context_chars.toLocaleString()} ch
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Lookup Input / Tokens / Cost</span>
                    <span className="font-mono tabular-nums text-slate-600">
                      <strong className="text-amber-800">
                        {summary.total_selector_input_chars !== null
                          ? `${summary.total_selector_input_chars.toLocaleString()} ch`
                          : '—'}
                      </strong>{' '}
                      ·{' '}
                      <strong className={isLive && summary.total_measured_tokens !== null ? 'text-emerald-700' : ''}>
                        {tokStr}
                      </strong>{' '}
                      ·{' '}
                      <strong className={isLive && summary.total_measured_cost_usd !== null ? 'text-emerald-700' : ''}>
                        {costStr}
                      </strong>
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-1.5 flex items-center justify-between border-t border-slate-100 pt-1.5 text-[10px] text-slate-600">
                <span>{summary.total_tool_calls} tool calls</span>
                <span className="inline-flex items-center gap-1">
                  {summary.wrong_evidence_valid_span_count > 0 ? (
                    <>
                      <XCircle className="h-3 w-3 text-rose-600" />
                      <strong className="font-mono text-rose-700">
                        {summary.wrong_evidence_valid_span_count}
                      </strong>{' '}
                      wrong citation{summary.wrong_evidence_valid_span_count > 1 ? 's' : ''}
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3 w-3 text-emerald-600" />0 wrong citations
                    </>
                  )}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function SpotlightSection({
  reportMode,
  selectedCaseId,
  onSelectSpotlight,
}: SpotlightSectionProps) {
  const items = reportMode === 'live' ? LIVE_SPOTLIGHT_ITEMS : SPOTLIGHT_ITEMS;
  return (
    <section aria-label="Spotlight findings where cheaper baselines win" className="space-y-2.5">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
        <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
        {reportMode === 'live'
          ? 'Live Findings: Where Grep & Mapped Reads Win vs. Where osp-gen1 Helps'
          : 'Spotlight Findings: Where Simple Baselines Win & Decoy Failure Modes'}
      </div>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        {items.map((item) => {
          const isSelected = selectedCaseId === item.caseId;
          const badgeStyle =
            item.tagStyle === 'emerald'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : item.tagStyle === 'rose'
                ? 'bg-rose-50 text-rose-800 border-rose-200'
                : 'bg-amber-50 text-amber-900 border-amber-200';
          const ringStyle = isSelected
            ? 'ring-2 ring-indigo-500 border-indigo-300'
            : 'border-slate-200 hover:border-slate-300 hover:shadow-md';

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSpotlight(item)}
              className={`group flex flex-col justify-between rounded-xl border bg-white px-3.5 py-3 text-left transition-all ${ringStyle}`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[9px] font-bold tracking-wide ${badgeStyle}`}
                  >
                    {item.tagStyle === 'rose' ? (
                      <ShieldAlert className="h-2.5 w-2.5" />
                    ) : (
                      <Sparkles className="h-2.5 w-2.5" />
                    )}
                    {item.tag}
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-indigo-600 group-hover:translate-x-0.5 transition-transform">
                    Inspect
                    <ArrowUpRight className="h-3 w-3" />
                  </span>
                </div>
                <h3 className="text-xs font-bold text-slate-900">{item.title}</h3>
                <p className="text-[11px] leading-snug text-slate-600">{item.summary}</p>
              </div>
              <div className="mt-2.5 rounded bg-slate-50 px-2.5 py-1 font-mono text-[10px] font-semibold text-slate-700">
                {item.metricHighlight}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
