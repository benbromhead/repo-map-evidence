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
import type {
  ArmId,
  EvidenceReceipt,
  HighlightSpan,
  OutcomeType,
  ReplayPayload,
  ReportMode,
} from '../types';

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
        label: 'Correct Answer',
        classes: 'border-emerald-200 bg-emerald-50 text-emerald-800',
      };
    case 'correct_abstention':
      return {
        label: "Correct 'Not found'",
        classes: 'border-sky-200 bg-sky-50 text-sky-800',
      };
    case 'wrong_evidence_valid_span':
      return {
        label: 'Real quote, wrong file/line',
        classes: 'border-rose-200 bg-rose-50 text-rose-800',
      };
    case 'false_abstention':
      return {
        label: "Missed (said 'Not found')",
        classes: 'border-amber-200 bg-amber-50 text-amber-800',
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
    <section aria-label="Question-by-question answer inspector" className="space-y-4">
      <div>
        <h2 className="text-base font-bold tracking-tight text-slate-900">
          Question-by-Question Answer Inspector
        </h2>
        <p className="text-xs text-slate-600">
          Pick any of the 6 questions to see which files each approach opened, the exact lines it
          quoted, and whether those lines answered the question.
        </p>
      </div>

      {/* Question Picker Tabs */}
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
                Q{idx + 1}
              </span>
              {(CASE_SHORT_LABELS[c.case_id] ?? c.case_id).replace(/^Q\d:\s*/, '')}
            </button>
          );
        })}
      </div>

      {/* Selected Question + Reference Answer */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-indigo-700">
                {CASE_SHORT_LABELS[activeCase.case_id] ?? activeCase.case_id}
              </span>
              <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                {activeCase.category.replace(/_/g, ' ')}
              </span>
            </div>
            <p className="text-sm font-semibold text-slate-900">&ldquo;{activeCase.question}&rdquo;</p>
          </div>
          {selectorCase?.note && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900 lg:max-w-md">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>
                <strong>Offline sample note:</strong> {selectorCase.note}
              </span>
            </div>
          )}
        </div>

        {gold && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-white">
                <BookOpen className="h-3 w-3" />
                Reference Answer
              </span>
              <span className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-800">
                {gold.expected_status === 'abstain' ? "Should say 'Not found'" : 'Answerable'}
              </span>
              {gold.expected_answer ? (
                <span className="text-slate-700">{gold.expected_answer}</span>
              ) : (
                <span className="italic text-slate-600">
                  This feature does not exist in the codebase — setups should say &apos;Not found&apos;.
                </span>
              )}
            </div>
            {gold.decoy_paths.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                <span className="font-sans font-semibold text-rose-700">Trap files:</span>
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

      {/* 3-Column Approach Comparison */}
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
                {/* Approach header + outcome */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900">{meta.label}</h3>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      {row.model ? `Model: ${row.model}` : 'Local file lookup (no AI)'}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-bold ${badge.classes}`}
                  >
                    {badge.label}
                  </span>
                </div>

                {/* Plain-English status pills */}
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  <span
                    className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-medium ${
                      row.valid_span === true
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : row.valid_span === null
                          ? 'border-slate-200 bg-slate-50 text-slate-600'
                          : 'border-rose-200 bg-rose-50 text-rose-800'
                    }`}
                  >
                    {row.valid_span === true
                      ? 'Exact quote'
                      : row.valid_span === null
                        ? 'No quote returned'
                        : 'Quote mismatch'}
                  </span>
                  {row.abstained ? (
                    <span className="inline-flex items-center gap-1 rounded border border-sky-200 bg-sky-50 px-2 py-0.5 font-medium text-sky-800">
                      Said &apos;Not found&apos;
                    </span>
                  ) : (
                    <span
                      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-medium ${
                        row.right_evidence
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-rose-200 bg-rose-50 text-rose-800'
                      }`}
                    >
                      {row.right_evidence ? 'Answered question' : 'Wrong file/line'}
                    </span>
                  )}
                </div>

                {/* Per-question code volume */}
                <div className="space-y-1 rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Files opened</span>
                    <span className="font-mono font-semibold text-slate-900">
                      {row.additional_file_reads}{' '}
                      <span className="font-normal text-slate-400">({row.tool_calls} calls)</span>
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Code passed to LLM</span>
                    <span className="font-mono font-semibold text-slate-900">
                      {row.downstream_context_chars.toLocaleString()} chars
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-500">
                    <span>
                      Map {row.repo_map_chars.toLocaleString()} + Files {readOnlyChars.toLocaleString()}
                    </span>
                    <span>
                      Code sent to osp-gen1:{' '}
                      <strong className="font-mono text-amber-800">
                        {row.selector_input_chars !== null
                          ? `${row.selector_input_chars.toLocaleString()} ch`
                          : '—'}
                      </strong>
                    </span>
                  </div>
                </div>

                {/* Files opened */}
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

                {/* Quoted lines or Said 'Not found' */}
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
                              L{receipt.start_line}–L{receipt.end_line}
                            </span>
                          </div>
                          <pre className="mt-1.5 overflow-x-auto whitespace-pre-wrap break-words rounded border border-slate-200/80 bg-white p-2 font-mono text-[11px] leading-relaxed text-slate-800">
                            {receipt.quoted_text}
                          </pre>
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                              {browserCheck?.valid ? (
                                <>
                                  <ShieldCheck className="h-3.5 w-3.5" />
                                  Exact quote verified
                                </>
                              ) : (
                                <>
                                  <XCircle className="h-3.5 w-3.5 text-rose-600" />
                                  Quote mismatch
                                </>
                              )}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                openReceiptInExplorer(receipt, armId, row.right_evidence)
                              }
                              className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-indigo-700"
                            >
                              Show in File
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
                      <div className="font-semibold">Said &apos;Not found&apos; (no lines quoted)</div>
                      <p className="mt-0.5 text-[11px] text-sky-800">
                        {row.outcome === 'correct_abstention'
                          ? "Correctly said 'Not found' because this feature does not exist in the codebase."
                          : "Honest miss: returned 'Not found' even though the answer exists in the codebase."}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2 font-mono text-[10px] text-slate-500">
                <span>
                  tokens:{' '}
                  <strong className={row.selector_tokens !== null ? 'text-emerald-700' : 'text-slate-500'}>
                    {row.selector_tokens !== null ? row.selector_tokens : '—'}
                  </strong>{' '}
                  · cost:{' '}
                  <strong className={row.measured_cost !== null ? 'text-emerald-700' : 'text-slate-500'}>
                    {row.measured_cost !== null ? `$${row.measured_cost.toFixed(6)}` : '—'}
                  </strong>
                </span>
                <span className="inline-flex items-center gap-1">
                  {row.outcome === 'correct_evidence' || row.outcome === 'correct_abstention' ? (
                    <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                  ) : (
                    <XCircle className="h-3 w-3 text-rose-600" />
                  )}
                  {row.provider_latency_ms !== null
                    ? `${row.provider_latency_ms.toFixed(1)} ms API`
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
