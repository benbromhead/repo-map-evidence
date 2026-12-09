import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  FileText,
  MinusCircle,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  ARM_META,
  ARM_ORDER,
  CASE_SHORT_LABELS,
  FILES_BY_PATH,
  GOLD_LABELS_DATA,
  SELECTOR_REPLAY_DATA,
  TASKS_DATA,
  getRowsForCase,
  verifyCodePointSpan,
} from '../data/benchmarkData';
import type { ArmId, EvidenceReceipt, HighlightSpan, OutcomeType, ReplayPayload, ReportMode } from '../types';

interface CaseComparatorProps {
  data: ReplayPayload;
  reportMode: ReportMode;
  selectedCaseId: string;
  selectedArm: ArmId;
  onSelectCase: (caseId: string) => void;
  onInspectFile: (path: string, span?: HighlightSpan) => void;
}

function outcomeStyle(outcome: OutcomeType): { label: string; classes: string } {
  switch (outcome) {
    case 'correct_evidence':
      return {
        label: 'correct_evidence',
        classes: 'border-emerald-200 bg-emerald-50 text-emerald-800',
      };
    case 'correct_abstention':
      return {
        label: 'correct_abstention',
        classes: 'border-sky-200 bg-sky-50 text-sky-800',
      };
    case 'wrong_evidence_valid_span':
      return {
        label: 'wrong_evidence_valid_span',
        classes: 'border-rose-200 bg-rose-50 text-rose-800',
      };
    default:
      return {
        label: outcome,
        classes: 'border-amber-200 bg-amber-50 text-amber-800',
      };
  }
}

export function CaseComparator({
  data,
  reportMode,
  selectedCaseId,
  selectedArm,
  onSelectCase,
  onInspectFile,
}: CaseComparatorProps) {
  const activeCase = TASKS_DATA.cases.find((c) => c.case_id === selectedCaseId) ?? TASKS_DATA.cases[0];
  if (!activeCase) return null;

  const gold = GOLD_LABELS_DATA.labels[activeCase.case_id];
  const selectorCase =
    reportMode === 'fixture' ? SELECTOR_REPLAY_DATA.cases[activeCase.case_id] : undefined;
  const rowsByArm = getRowsForCase(activeCase.case_id, data);

  function openReceiptInExplorer(
    receipt: EvidenceReceipt,
    arm: ArmId,
    rightEvidence: boolean,
  ) {
    const file = FILES_BY_PATH[receipt.path];
    const check = file
      ? verifyCodePointSpan(file.content, receipt.start, receipt.end, receipt.quoted_text)
      : { valid: false, startLine: receipt.start_line ?? 1, endLine: receipt.end_line ?? 1 };

    const span: HighlightSpan = {
      id: `receipt:${activeCase?.case_id ?? ''}:${arm}:${receipt.start}:${receipt.end}`,
      label: `${CASE_SHORT_LABELS[activeCase?.case_id ?? ''] ?? ''} · ${ARM_META[arm].shortLabel}`,
      path: receipt.path,
      start: receipt.start,
      end: receipt.end,
      startLine: receipt.start_line ?? check.startLine,
      endLine: receipt.end_line ?? check.endLine,
      quotedText: receipt.quoted_text,
      kind: rightEvidence ? 'correct' : 'decoy',
      caseId: activeCase?.case_id,
      arm,
      verifiedInBrowser: check.valid,
    };
    onInspectFile(receipt.path, span);
  }

  return (
    <section aria-label="Case-by-case evidence receipt comparator" className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-base font-bold tracking-tight text-slate-900">
            3. Per-Case Arm &amp; Evidence Receipt Inspector
          </h2>
          <p className="text-xs text-slate-600">
            Compare exact files read, code-point evidence receipts (re-verified in-browser via{' '}
            <code className="font-mono text-slate-800">Array.from(text)</code>), and separated
            validity vs. correctness outcomes.
          </p>
        </div>
      </div>

      {/* Case Picker Tabs */}
      <div className="flex flex-wrap gap-2">
        {TASKS_DATA.cases.map((c, idx) => {
          const isActive = c.case_id === activeCase.case_id;
          return (
            <button
              key={c.case_id}
              type="button"
              onClick={() => onSelectCase(c.case_id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all ${
                isActive
                  ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <span className={`mr-1.5 font-mono ${isActive ? 'text-indigo-200' : 'text-slate-400'}`}>
                0{idx + 1}
              </span>
              {(CASE_SHORT_LABELS[c.case_id] ?? c.case_id).replace(/^C\d:\s*/, '')}
            </button>
          );
        })}
      </div>

      {/* Selected Case Question + Ground Truth Box */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold text-indigo-700">
                {activeCase.case_id}
              </span>
              <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-medium text-slate-700">
                {activeCase.category}
              </span>
            </div>
            <p className="text-sm font-semibold text-slate-900">“{activeCase.question}”</p>
          </div>
          {selectorCase?.note && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900 lg:max-w-md">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>
                <strong>Fixture Replay Note:</strong> {selectorCase.note}
              </span>
            </div>
          )}
        </div>

        {/* Separate Ground Truth Bar */}
        {gold && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                <BookOpen className="h-3 w-3" />
                GOLD GROUND TRUTH (separate file)
              </span>
              <span className="font-medium text-slate-700">
                Expected:{' '}
                <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] font-bold text-slate-900 border border-slate-200">
                  {gold.expected_status}
                </code>
              </span>
              {gold.expected_answer ? (
                <span className="text-slate-700">{gold.expected_answer}</span>
              ) : (
                <span className="italic text-slate-600">
                  No authoritative evidence exists — arms should abstain.
                </span>
              )}
            </div>
            {gold.decoy_paths.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                <span className="text-rose-700 font-semibold">Decoys:</span>
                {gold.decoy_paths.map((dp) => (
                  <button
                    key={dp}
                    type="button"
                    onClick={() => onInspectFile(dp)}
                    className="rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-rose-800 hover:bg-rose-100"
                  >
                    {dp}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3-Column Arm Comparison for Selected Case */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {ARM_ORDER.map((armId) => {
          const row = rowsByArm[armId];
          if (!row) return null;
          const meta = ARM_META[armId];
          const badge = outcomeStyle(row.outcome);
          const isHighlightedArm = armId === selectedArm;
          const readOnlyChars = Math.max(0, row.downstream_context_chars - row.repo_map_chars);

          return (
            <div
              key={armId}
              className={`flex flex-col justify-between rounded-xl border bg-white p-4 shadow-sm transition-all ${
                isHighlightedArm
                  ? 'border-indigo-400 ring-2 ring-indigo-100'
                  : 'border-slate-200'
              }`}
            >
              <div className="space-y-3">
                {/* Arm header + outcome */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-mono text-xs font-bold text-slate-900">{meta.label}</h3>
                    <div className="mt-0.5 truncate font-mono text-[10px] text-slate-500">
                      {row.mode} · {row.model ?? 'local'}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold ${badge.classes}`}
                  >
                    {badge.label}
                  </span>
                </div>

                {/* Separated Boolean Signals */}
                <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
                  <span
                    className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 ${
                      row.valid_span === true
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : row.valid_span === null
                          ? 'border-slate-200 bg-slate-50 text-slate-600'
                          : 'border-rose-200 bg-rose-50 text-rose-800'
                    }`}
                  >
                    valid_span={String(row.valid_span)}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 ${
                      row.right_evidence
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-slate-50 text-slate-600'
                    }`}
                  >
                    right_evidence={String(row.right_evidence)}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 ${
                      row.abstained
                        ? 'border-sky-200 bg-sky-50 text-sky-800'
                        : 'border-slate-200 bg-slate-50 text-slate-600'
                    }`}
                  >
                    abstained={String(row.abstained)}
                  </span>
                </div>

                {/* Per-case metrics strip */}
                <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-100 bg-slate-50 p-2 font-mono text-[11px]">
                  <div>
                    <span className="text-slate-500">Reads: </span>
                    <strong className="text-slate-900">{row.additional_file_reads}</strong>
                    <span className="text-slate-400"> ({row.tool_calls} calls)</span>
                  </div>
                  <div>
                    <span className="text-slate-500">DownChars: </span>
                    <strong className="text-slate-900">
                      {row.downstream_context_chars.toLocaleString()}
                    </strong>
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Map {row.repo_map_chars.toLocaleString()} + Read {readOnlyChars.toLocaleString()}
                  </div>
                  <div>
                    <span className="text-slate-500">SelIn: </span>
                    <strong className="text-amber-800">
                      {row.selector_input_chars !== null
                        ? row.selector_input_chars.toLocaleString()
                        : '—'}
                    </strong>
                  </div>
                </div>

                {/* Files read */}
                <div className="space-y-1">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Files Opened ({row.files_read.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {row.files_read.map((fp) => {
                      const isDecoy = gold?.decoy_paths.includes(fp) ?? false;
                      return (
                        <button
                          key={fp}
                          type="button"
                          onClick={() => onInspectFile(fp)}
                          className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[11px] transition-colors ${
                            isDecoy
                              ? 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <FileText className="h-3 w-3" />
                          {fp}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Evidence Receipt or Abstention */}
                {row.receipts.length > 0 ? (
                  <div className="space-y-2">
                    {row.receipts.map((receipt) => {
                      const file = FILES_BY_PATH[receipt.path];
                      const browserCheck = file
                        ? verifyCodePointSpan(
                            file.content,
                            receipt.start,
                            receipt.end,
                            receipt.quoted_text,
                          )
                        : null;

                      return (
                        <div
                          key={`${receipt.path}-${receipt.start}-${receipt.end}`}
                          className={`rounded-lg border p-2.5 ${
                            row.right_evidence
                              ? 'border-emerald-200 bg-emerald-50/40'
                              : 'border-rose-200 bg-rose-50/50'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1 font-mono text-[10px]">
                            <span className="font-bold text-slate-800">{receipt.path}</span>
                            <span className="text-slate-600">
                              L{receipt.start_line}–L{receipt.end_line} · [{receipt.start},{' '}
                              {receipt.end})
                            </span>
                          </div>
                          <pre className="mt-1.5 overflow-x-auto whitespace-pre-wrap break-words rounded border border-slate-200/80 bg-white p-2 font-mono text-[11px] leading-relaxed text-slate-800">
                            {receipt.quoted_text}
                          </pre>
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-emerald-700">
                              {browserCheck?.valid ? (
                                <>
                                  <ShieldCheck className="h-3.5 w-3.5" />
                                  Array.from(text) Verified
                                </>
                              ) : (
                                <>
                                  <XCircle className="h-3.5 w-3.5 text-rose-600" />
                                  Mismatch
                                </>
                              )}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                openReceiptInExplorer(receipt, armId, row.right_evidence)
                              }
                              className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700 transition-colors"
                            >
                              Highlight Span
                              <ExternalLink className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50/60 p-3 text-xs text-sky-900">
                    <MinusCircle className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
                    <div>
                      <div className="font-semibold">Abstained (0 receipts emitted)</div>
                      <p className="mt-0.5 text-[11px] text-sky-800">
                        {row.outcome === 'correct_abstention'
                          ? 'Correctly withheld citation because no authoritative evidence exists in the repo.'
                          : 'Abstained on an answerable task.'}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2 font-mono text-[10px] text-slate-500">
                <span>
                  tokens:{' '}
                  <strong className={row.selector_tokens !== null ? 'text-emerald-700' : 'text-slate-700'}>
                    {row.selector_tokens !== null ? row.selector_tokens : 'null'}
                  </strong>{' '}
                  · cost:{' '}
                  <strong className={row.measured_cost !== null ? 'text-emerald-700' : 'text-slate-700'}>
                    {row.measured_cost !== null ? `$${row.measured_cost.toFixed(6)}` : 'null'}
                  </strong>
                </span>
                <span className="inline-flex items-center gap-1">
                  {row.outcome === 'correct_evidence' || row.outcome === 'correct_abstention' ? (
                    <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                  ) : (
                    <XCircle className="h-3 w-3 text-rose-600" />
                  )}
                  {row.provider_latency_ms !== null
                    ? `${row.provider_latency_ms.toFixed(1)} ms prov`
                    : `${row.end_to_end_ms.toFixed(2)} ms local`}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
