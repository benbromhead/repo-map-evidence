import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CheckCircle2, Info, MinusCircle, XCircle } from 'lucide-react';
import {
  ARM_META,
  ARM_ORDER,
  CASE_SHORT_LABELS,
  TASKS_DATA,
  getRow,
} from '../data/benchmarkData';
import type { ArmId, OutcomeType, ReplayPayload, ReportMode } from '../types';

interface ChartsSectionProps {
  data: ReplayPayload;
  reportMode: ReportMode;
  selectedCaseId: string;
  selectedArm: ArmId;
  onSelectCaseAndArm: (caseId: string, arm: ArmId) => void;
}

interface FootprintDatum {
  armLabel: string;
  armId: ArmId;
  repoMapChars: number;
  downstreamReadChars: number;
  selectorInputChars: number;
  downstreamTotal: number;
}

function outcomeBadge(outcome: OutcomeType) {
  if (outcome === 'correct_evidence') {
    return {
      label: 'Correct',
      classes: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      icon: <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />,
    };
  }
  if (outcome === 'correct_abstention') {
    return {
      label: 'Abstain ✓',
      classes: 'bg-sky-50 text-sky-800 border-sky-200',
      icon: <MinusCircle className="h-3.5 w-3.5 text-sky-600" />,
    };
  }
  if (outcome === 'false_abstention') {
    return {
      label: 'False Abst.',
      classes: 'bg-amber-50 text-amber-900 border-amber-300',
      icon: <MinusCircle className="h-3.5 w-3.5 text-amber-600" />,
    };
  }
  return {
    label: 'Wrong Lines',
    classes: 'bg-rose-50 text-rose-800 border-rose-200',
    icon: <XCircle className="h-3.5 w-3.5 text-rose-600" />,
  };
}

export function ChartsSection({
  data,
  reportMode,
  selectedCaseId,
  selectedArm,
  onSelectCaseAndArm,
}: ChartsSectionProps) {
  const [footprintScope, setFootprintScope] = useState<'aggregate' | 'selected_case'>('aggregate');
  const selSummary = data.arm_summaries.map_plus_selector;
  const mapSummary = data.arm_summaries.map_selective_read;

  const footprintData: FootprintDatum[] = ARM_ORDER.map((armId) => {
    if (footprintScope === 'aggregate') {
      const s = data.arm_summaries[armId];
      const repoMapChars = s.uses_repo_map ? data.fixture.repo_map_chars * s.n_cases : 0;
      const downstreamReadChars = Math.max(0, s.total_downstream_context_chars - repoMapChars);
      return {
        armLabel: ARM_META[armId].shortLabel,
        armId,
        repoMapChars,
        downstreamReadChars,
        selectorInputChars: s.total_selector_input_chars ?? 0,
        downstreamTotal: s.total_downstream_context_chars,
      };
    }

    const row = getRow(selectedCaseId, armId, data);
    const repoMapChars = row?.repo_map_chars ?? 0;
    const downstreamTotal = row?.downstream_context_chars ?? 0;
    const downstreamReadChars = Math.max(0, downstreamTotal - repoMapChars);
    return {
      armLabel: ARM_META[armId].shortLabel,
      armId,
      repoMapChars,
      downstreamReadChars,
      selectorInputChars: row?.selector_input_chars ?? 0,
      downstreamTotal,
    };
  });

  const readsData = TASKS_DATA.cases.map((c, idx) => {
    const g = getRow(c.case_id, 'grep_selective_read', data);
    const m = getRow(c.case_id, 'map_selective_read', data);
    const s = getRow(c.case_id, 'map_plus_selector', data);
    return {
      caseKey: `C${idx + 1}`,
      caseId: c.case_id,
      fullLabel: CASE_SHORT_LABELS[c.case_id] ?? c.case_id,
      grepReads: g?.additional_file_reads ?? 0,
      mapReads: m?.additional_file_reads ?? 0,
      selectorReads: s?.additional_file_reads ?? 0,
    };
  });

  return (
    <section aria-label="Interactive benchmark visualizations" className="space-y-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold tracking-tight text-slate-900">
            2. Context Footprint &amp; Per-Case Outcomes
          </h2>
          <p className="text-[11px] text-slate-600">
            Downstream reads, shared repo map overhead, and extra lookup inputs are plotted
            separately in characters (never equated to billed tokens).
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* Chart 1: Context Footprint Breakdown */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
              <div>
                <h3 className="text-xs font-bold text-slate-900">
                  Context Footprint Breakdown (Characters)
                </h3>
                <p className="text-[11px] text-slate-500">
                  {footprintScope === 'aggregate'
                    ? 'Summed across all 6 benchmark cases'
                    : `Showing ${CASE_SHORT_LABELS[selectedCaseId] ?? selectedCaseId}`}
                </p>
              </div>
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setFootprintScope('aggregate')}
                  className={`rounded-md px-2 py-0.5 font-medium transition-colors ${
                    footprintScope === 'aggregate'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All 6 Cases
                </button>
                <button
                  type="button"
                  onClick={() => setFootprintScope('selected_case')}
                  className={`rounded-md px-2 py-0.5 font-medium transition-colors ${
                    footprintScope === 'selected_case'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Selected Case
                </button>
              </div>
            </div>

            <div className="h-[225px] w-full">
              <ResponsiveContainer width="100%" height={225}>
                <BarChart
                  data={footprintData}
                  margin={{ top: 10, right: 16, left: 6, bottom: 4 }}
                  barGap={6}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="armLabel"
                    tick={{ fill: '#334155', fontSize: 12, fontWeight: 600 }}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: '#64748b', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v: number) =>
                      v >= 1000 ? `${(v / 1000).toFixed(v % 1000 === 0 ? 0 : 1)}k` : String(v)
                    }
                  />
                  <Tooltip
                    cursor={{ fill: '#f8fafc' }}
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#cbd5e1',
                      borderRadius: '8px',
                      fontSize: '12px',
                      boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
                    }}
                    formatter={(value: number, name: string) => [
                      `${value.toLocaleString()} chars`,
                      name,
                    ]}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }}
                    iconType="square"
                  />
                  <Bar
                    dataKey="repoMapChars"
                    name="Repo Map Chars"
                    stackId="downstream"
                    fill="#6366f1"
                    radius={[0, 0, 0, 0]}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="downstreamReadChars"
                    name="Downstream Read Chars"
                    stackId="downstream"
                    fill="#0284c7"
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="selectorInputChars"
                    name="osp-gen1 Input Chars"
                    stackId="selector"
                    fill="#f59e0b"
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="mt-3 flex items-start gap-2 rounded-lg border border-slate-200/80 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
            <span>
              <strong>Accounting note:</strong> In{' '}
              <code className="font-mono text-slate-800">map_plus_selector</code>, downstream
              context shrinks from {mapSummary.total_downstream_context_chars.toLocaleString()} to{' '}
              {selSummary.total_downstream_context_chars.toLocaleString()} chars, while the extra{' '}
              <code className="font-mono text-slate-800">osp-gen1</code> lookup step reads{' '}
              {selSummary.total_selector_input_chars?.toLocaleString() ?? '0'} input chars.{' '}
              {reportMode === 'live' && selSummary.total_measured_tokens !== null ? (
                <>
                  Measured live usage:{' '}
                  <code className="font-mono text-emerald-800">
                    {selSummary.total_measured_tokens.toLocaleString()} tokens ($
                    {selSummary.total_measured_cost_usd?.toFixed(6)})
                  </code>
                  .
                </>
              ) : (
                <>
                  Live provider tokens &amp; USD cost remain{' '}
                  <code className="font-mono text-slate-800">null</code>.
                </>
              )}
            </span>
          </div>
        </div>

        {/* Chart 2: Per-Case File Reads + Interactive Outcome Matrix */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5">
              <div>
                <h3 className="text-xs font-bold text-slate-900">
                  Per-Case File Reads &amp; Outcome Matrix
                </h3>
                <p className="text-[11px] text-slate-500">
                  Additional files opened per case (bar) and graded outcomes (click any cell to
                  inspect)
                </p>
              </div>
            </div>

            <div className="h-[130px] w-full">
              <ResponsiveContainer width="100%" height={130}>
                <BarChart
                  data={readsData}
                  margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                  barGap={3}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="caseKey"
                    tick={{ fill: '#334155', fontSize: 11, fontWeight: 600 }}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 3]}
                    ticks={[0, 1, 2, 3]}
                    allowDecimals={false}
                    tick={{ fill: '#64748b', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: '#f8fafc' }}
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#cbd5e1',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                    labelFormatter={(_label: string, payload) => {
                      const item = payload?.[0]?.payload as { fullLabel?: string } | undefined;
                      return item?.fullLabel ?? _label;
                    }}
                    formatter={(value: number, name: string) => [`${value} file(s)`, name]}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} iconType="circle" />
                  <Bar
                    dataKey="grepReads"
                    name="No-Map Grep"
                    fill="#475569"
                    radius={[3, 3, 0, 0]}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="mapReads"
                    name="Map + Read"
                    fill="#0284c7"
                    radius={[3, 3, 0, 0]}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="selectorReads"
                    name="Map + osp-gen1"
                    fill="#4f46e5"
                    radius={[3, 3, 0, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Interactive 6x3 Outcome Matrix */}
            <div className="mt-3 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                    <th className="py-1.5 pr-2 font-semibold">Case</th>
                    {ARM_ORDER.map((armId) => (
                      <th key={armId} className="px-1.5 py-1.5 text-center font-semibold">
                        {ARM_META[armId].shortLabel}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {TASKS_DATA.cases.map((c, idx) => {
                    const isRowSelected = c.case_id === selectedCaseId;
                    return (
                      <tr
                        key={c.case_id}
                        className={isRowSelected ? 'bg-indigo-50/50' : 'hover:bg-slate-50'}
                      >
                        <td className="py-1.5 pr-2 font-medium text-slate-800 whitespace-nowrap">
                          <span className="mr-1.5 font-mono text-[11px] font-bold text-slate-500">
                            C{idx + 1}
                          </span>
                          <span className="text-[11px]">
                            {(CASE_SHORT_LABELS[c.case_id] ?? c.case_id).replace(/^C\d:\s*/, '')}
                          </span>
                        </td>
                        {ARM_ORDER.map((armId) => {
                          const row = getRow(c.case_id, armId, data);
                          if (!row) return <td key={armId} />;
                          const badge = outcomeBadge(row.outcome);
                          const isCellSelected = isRowSelected && selectedArm === armId;
                          return (
                            <td key={armId} className="px-1 py-1 text-center">
                              <button
                                type="button"
                                onClick={() => onSelectCaseAndArm(c.case_id, armId)}
                                className={`inline-flex w-full items-center justify-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-all ${
                                  badge.classes
                                } ${
                                  isCellSelected
                                    ? 'ring-2 ring-indigo-500 ring-offset-1'
                                    : 'opacity-90 hover:opacity-100'
                                }`}
                                title={`${c.case_id} · ${armId}: ${row.outcome} (${row.additional_file_reads} reads, ${row.downstream_context_chars} downstream chars)`}
                              >
                                {badge.icon}
                                <span className="truncate">{badge.label}</span>
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
