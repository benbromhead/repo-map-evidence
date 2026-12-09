import { AlertTriangle, CheckCircle2, FileCode2, GitCommit, Radio, ShieldCheck } from 'lucide-react';
import { TASKS_DATA } from '../data/benchmarkData';
import type { ReplayPayload, ReportMode } from '../types';

interface HeaderBannerProps {
  data: ReplayPayload;
  reportMode: ReportMode;
  onChangeReportMode: (mode: ReportMode) => void;
}

export function HeaderBanner({
  data,
  reportMode,
  onChangeReportMode,
}: HeaderBannerProps) {
  const shortCommit = data.fixture.commit.slice(0, 12);
  const shortMapSha = data.fixture.repo_map_sha256.slice(0, 16);
  const runDate = data.run_timestamp_utc.slice(0, 10);
  const isLive = reportMode === 'live';
  const selSummary = data.arm_summaries.map_plus_selector;

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto max-w-[1400px] px-4 py-3.5 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-2.5 py-1 font-mono text-xs font-semibold tracking-tight text-white">
                <FileCode2 className="h-3.5 w-3.5 text-sky-400" />
                repo-map-evidence
              </span>
              {isLive ? (
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1 font-mono text-[11px] font-bold tracking-wide text-emerald-900"
                  data-testid="honest-status-badge"
                >
                  <Radio className="h-3.5 w-3.5 text-emerald-600" />
                  LIVE RUN · osp-gen1 · {runDate}
                </span>
              ) : (
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 font-mono text-[11px] font-bold tracking-wide text-amber-900"
                  data-testid="honest-status-badge"
                >
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                  SYNTHETIC FIXTURE REPLAY · EXPERIMENT · LIVE NOT RUN
                </span>
              )}
              <div
                role="group"
                aria-label="Benchmark dataset source"
                className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-medium"
              >
                <button
                  type="button"
                  onClick={() => onChangeReportMode('live')}
                  className={`rounded-md px-2.5 py-0.5 transition ${
                    isLive
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Live osp-gen1 (2026-12-09)
                </button>
                <button
                  type="button"
                  onClick={() => onChangeReportMode('fixture')}
                  className={`rounded-md px-2.5 py-0.5 transition ${
                    !isLive
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Synthetic Fixture
                </button>
              </div>
            </div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Does an Extra <code className="font-mono text-indigo-700">osp-gen1</code> Lookup Beat Grep or Mapped File Reads?
            </h1>
            <p className="max-w-3xl text-sm text-slate-600">
              A practical coding-agent benchmark: if your agent already holds a compact repo map,
              does adding an extra <code className="font-mono text-slate-800">osp-gen1</code>{' '}
              lookup step save file reads or improve answers — or do simple{' '}
              <code className="font-mono text-slate-800">grep</code> and reading mapped files
              directly already win?
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:flex-col lg:items-end">
            <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs text-slate-700">
              <GitCommit className="h-3.5 w-3.5 text-slate-500" />
              <span className="font-semibold text-slate-900">{data.fixture.repo}</span>
              <span className="text-slate-400">@</span>
              <span>{shortCommit}</span>
              <span className="text-slate-300">|</span>
              <span>{TASKS_DATA.sources.length} files · {data.fixture.n_cases} cases · LF</span>
            </div>
            <div
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-mono text-xs text-emerald-900"
              title={`Full SHA-256: ${data.fixture.repo_map_sha256}`}
            >
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              <span>shared repo_map_sha256:</span>
              <span className="font-semibold">{shortMapSha}…</span>
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-1.5 text-xs text-slate-600">
          {isLive ? (
            <span>
              <strong className="font-semibold text-slate-800">Live Lanius Run (N = 6):</strong>{' '}
              <code className="rounded bg-emerald-100 px-1 py-0.5 font-mono text-[11px] font-semibold text-emerald-900">
                {selSummary.total_measured_tokens?.toLocaleString() ?? '—'} tokens · $
                {selSummary.total_measured_cost_usd?.toFixed(6) ?? '—'} ·{' '}
                {selSummary.provider_latency_ms_total?.toFixed(1) ?? '—'} ms provider
              </code>{' '}
              (honest 3/6 on extra lookup vs 4/6 grep &amp; 5/6 map+read).
            </span>
          ) : (
            <span>
              <strong className="font-semibold text-slate-800">Honest Scope (N = 6):</strong>{' '}
              Offline synthetic fixture replay only. Provider tokens and USD costs are{' '}
              <code className="rounded bg-slate-200/80 px-1 py-0.5 font-mono text-[11px] text-slate-900">
                null
              </code>
              .
            </span>
          )}
          <span>
            <strong className="font-semibold text-slate-800">Chars ≠ Billed Tokens:</strong>{' '}
            Context sizes count raw characters passed downstream, never provider billing.
          </span>
          <span>
            <strong className="font-semibold text-slate-800">Honest Baselines:</strong>{' '}
            Simple grep and direct mapped reads win several tasks with zero API calls.
          </span>
        </div>
      </div>
    </header>
  );
}
