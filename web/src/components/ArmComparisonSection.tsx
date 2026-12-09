import {
  ArrowUpRight,
  CheckCircle2,
  ShieldAlert,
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
    <section aria-label="What we are comparing" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                isLive
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-amber-200 bg-amber-50 text-amber-800'
              }`}
            >
              {isLive ? 'Real Live Results' : 'Offline Sample Data'}
            </span>
            <h2 className="text-base font-bold tracking-tight text-slate-900">
              What we&apos;re comparing
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-600">
            All three setups answer the same 6 questions on the same codebase snapshot. Both repo-map
            setups share the exact same <code className="font-mono text-slate-800">repo_map.txt</code>;
            Grep never loads it.
          </p>
        </div>
      </div>

      {/* 3 Plain-English Approach Cards */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-3">
        {ARM_ORDER.map((armId: ArmId) => {
          const summary = data.arm_summaries[armId];
          const meta = ARM_META[armId];
          const okCount = summary.correct_evidence_count + summary.correct_abstention_count;
          const mapCharsTotal = summary.uses_repo_map
            ? data.fixture.repo_map_chars * summary.n_cases
            : 0;
          const readOnlyChars = summary.total_downstream_context_chars - mapCharsTotal;
          const takeaway = isLive ? meta.liveTakeaway : meta.fixtureTakeaway;

          return (
            <div
              key={armId}
              className={`flex flex-col justify-between rounded-xl border bg-white p-4 shadow-sm ${meta.borderClasses}`}
            >
              <div className="space-y-3">
                {/* Plain Name + Score */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: meta.accentColor }}
                    />
                    <h3 className="text-sm font-bold text-slate-900">{meta.label}</h3>
                  </div>
                  <span className="shrink-0 rounded-lg bg-slate-900 px-2.5 py-0.5 font-mono text-xs font-bold text-white">
                    {okCount}/{summary.n_cases} correct
                  </span>
                </div>

                {/* Plain 1-sentence description + takeaway */}
                <p className="text-xs leading-relaxed text-slate-700">{takeaway}</p>

                {/* Plain-English Metrics Grid */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1.5">
                    <div className="text-[10px] font-medium text-slate-500">Found right code</div>
                    <div className="font-mono text-sm font-bold tabular-nums text-slate-900">
                      {formatPct(summary.evidence_recall)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1.5">
                    <div className="text-[10px] font-medium text-slate-500">
                      Correct &apos;Not found&apos;
                    </div>
                    <div
                      className={`font-mono text-sm font-bold tabular-nums ${
                        summary.abstention_accuracy === 1 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {formatPct(summary.abstention_accuracy)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1.5">
                    <div className="text-[10px] font-medium text-slate-500">Files opened</div>
                    <div className="font-mono text-sm font-bold tabular-nums text-slate-900">
                      {summary.total_additional_file_reads}
                    </div>
                  </div>
                </div>

                {/* Code Volume & Cost Breakdown */}
                <div className="space-y-1 rounded-lg border border-slate-200/80 bg-slate-50/60 px-3 py-2 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600">
                      Code passed to LLM{' '}
                      <span className="font-mono text-[10px] text-slate-400">
                        ({mapCharsTotal.toLocaleString()} map + {readOnlyChars.toLocaleString()} files)
                      </span>
                    </span>
                    <span className="font-mono font-bold tabular-nums text-slate-900">
                      {summary.total_downstream_context_chars.toLocaleString()} chars
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600">Code sent to osp-gen1</span>
                    <span className="font-mono tabular-nums text-slate-700">
                      {summary.total_selector_input_chars !== null ? (
                        <>
                          <strong className="text-amber-800">
                            {summary.total_selector_input_chars.toLocaleString()} chars
                          </strong>
                          {isLive && summary.total_measured_tokens !== null && (
                            <span className="text-emerald-700">
                              {' '}
                              · {summary.total_measured_tokens.toLocaleString()} tok · $
                              {summary.total_measured_cost_usd?.toFixed(6)}
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-slate-400">None (local only)</span>
                      )}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] text-slate-600">
                <span>{summary.total_tool_calls} tool calls total</span>
                <span className="inline-flex items-center gap-1">
                  {summary.wrong_evidence_valid_span_count > 0 ? (
                    <>
                      <XCircle className="h-3.5 w-3.5 text-rose-600" />
                      <strong className="font-mono text-rose-700">
                        {summary.wrong_evidence_valid_span_count}
                      </strong>{' '}
                      real quote, wrong file/line
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />0 wrong file/line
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
    <section aria-label="Key takeaways" className="space-y-2.5">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
        <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
        {reportMode === 'live'
          ? 'Key Takeaways: Where Grep & Mapped Reads Win vs. Where osp-gen1 Helps'
          : 'Key Takeaways (Offline Sample Data)'}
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
              className={`group flex flex-col justify-between rounded-xl border bg-white px-4 py-3 text-left transition-all ${ringStyle}`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wide ${badgeStyle}`}
                  >
                    {item.tagStyle === 'rose' ? (
                      <ShieldAlert className="h-3 w-3" />
                    ) : (
                      <Sparkles className="h-3 w-3" />
                    )}
                    {item.tag}
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-indigo-600 transition-transform group-hover:translate-x-0.5">
                    Inspect
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </span>
                </div>
                <h3 className="text-xs font-bold text-slate-900">{item.title}</h3>
                <p className="text-xs leading-relaxed text-slate-600">{item.summary}</p>
              </div>
              <div className="mt-2.5 rounded-md bg-slate-50 px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-700">
                {item.metricHighlight}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
