import { AlertTriangle, FileCode2, GitCommit, Radio } from 'lucide-react';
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
  const runDate = data.run_timestamp_utc.slice(0, 10);
  const isLive = reportMode === 'live';

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto max-w-[1400px] px-4 py-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-2.5 py-1 font-mono text-xs font-semibold tracking-tight text-white">
                <FileCode2 className="h-3.5 w-3.5 text-sky-400" />
                repo-map-evidence
              </span>
              {isLive ? (
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-900"
                  data-testid="honest-status-badge"
                >
                  <Radio className="h-3.5 w-3.5 text-emerald-600" />
                  Live osp-gen1 run · {runDate}
                </span>
              ) : (
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900"
                  data-testid="honest-status-badge"
                >
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                  Offline sample data · No API calls
                </span>
              )}
              <div
                role="group"
                aria-label="Choose dataset"
                className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-medium"
              >
                <button
                  type="button"
                  onClick={() => onChangeReportMode('live')}
                  className={`rounded-md px-3 py-1 transition ${
                    isLive
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Live osp-gen1 run
                </button>
                <button
                  type="button"
                  onClick={() => onChangeReportMode('fixture')}
                  className={`rounded-md px-3 py-1 transition ${
                    !isLive
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Offline sample data
                </button>
              </div>
            </div>

            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Does an Extra <code className="font-mono text-indigo-700">osp-gen1</code> Lookup Beat Grep or Reading Mapped Files?
            </h1>
          </div>

          <div
            className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs text-slate-700"
            title={`Pinned repo commit ${shortCommit} · Shared repo_map.txt SHA-256 ${data.fixture.repo_map_sha256}`}
          >
            <GitCommit className="h-3.5 w-3.5 text-slate-500" />
            <span className="font-semibold text-slate-900">{data.fixture.repo}</span>
            <span className="text-slate-300">|</span>
            <span>{TASKS_DATA.sources.length} files · {data.fixture.n_cases} questions</span>
          </div>
        </div>

        {/* Plain-English Story Lead */}
        <div className="mt-3.5 rounded-xl border border-indigo-100 bg-indigo-50/50 px-4 py-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-800">
            What this demo is testing
          </div>
          <p className="mt-1 max-w-4xl text-sm leading-relaxed text-slate-800">
            Many coding agents already get a compact repo map of file paths and symbol names.
            Across 6 codebase questions (5 answerable + 1 feature that doesn&apos;t exist), we test
            whether adding an extra <code className="font-mono font-semibold text-indigo-900">osp-gen1</code>{' '}
            lookup step actually helps—or whether simple <code className="font-mono font-semibold text-slate-900">grep</code>{' '}
            or reading mapped files directly works better.
          </p>
        </div>
      </div>
    </header>
  );
}
