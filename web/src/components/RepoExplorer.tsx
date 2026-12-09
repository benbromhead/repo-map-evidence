import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileCode2,
  FolderOpen,
  Map as MapIcon,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  FILES_BY_PATH,
  GOLD_LABELS_DATA,
  GREP_PRESETS,
  REPO_MAP_TEXT,
  SYNTHETIC_REPO_FILES,
  TASKS_DATA,
  getAllSpansForFile,
  getRowsForCase,
  runInBrowserGrep,
  verifyCodePointSpan,
} from '../data/benchmarkData';
import type { GrepMatch, HighlightSpan, ReplayPayload, SyntheticRepoFile } from '../types';

export const REPO_MAP_VIEW_ID = '__repo_map__';

interface RepoExplorerProps {
  data: ReplayPayload;
  selectedCaseId: string;
  activeView: string;
  activeSpan: HighlightSpan | null;
  onSelectView: (viewId: string) => void;
  onSelectSpan: (span: HighlightSpan | null) => void;
}

interface LineSegment {
  text: string;
  highlighted: boolean;
}

function splitLineWithCodePointHighlight(
  line: string,
  lineStartCp: number,
  spanStart: number | null,
  spanEnd: number | null,
): LineSegment[] {
  if (spanStart === null || spanEnd === null) {
    return [{ text: line, highlighted: false }];
  }
  const lineCps = Array.from(line);
  const lineEndCp = lineStartCp + lineCps.length;
  const ovStart = Math.max(spanStart, lineStartCp);
  const ovEnd = Math.min(spanEnd, lineEndCp);
  if (ovStart >= ovEnd) {
    return [{ text: line, highlighted: false }];
  }

  const localStart = ovStart - lineStartCp;
  const localEnd = ovEnd - lineStartCp;
  const segments: LineSegment[] = [];
  if (localStart > 0) {
    segments.push({ text: lineCps.slice(0, localStart).join(''), highlighted: false });
  }
  segments.push({
    text: lineCps.slice(localStart, localEnd).join(''),
    highlighted: true,
  });
  if (localEnd < lineCps.length) {
    segments.push({ text: lineCps.slice(localEnd).join(''), highlighted: false });
  }
  return segments;
}

export function RepoExplorer({
  data,
  selectedCaseId,
  activeView,
  activeSpan,
  onSelectView,
  onSelectSpan,
}: RepoExplorerProps) {
  const [grepQuery, setGrepQuery] = useState<string>('RetryPolicy');
  const [caseSensitive, setCaseSensitive] = useState<boolean>(false);
  const [useRegex, setUseRegex] = useState<boolean>(false);
  const [showGrepResults, setShowGrepResults] = useState<boolean>(true);
  const codeContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = codeContainerRef.current;
    if (!container || !activeSpan || activeSpan.path !== activeView) return;
    const targetRow = container.querySelector<HTMLElement>(
      `[data-line-number="${activeSpan.startLine}"]`,
    );
    if (targetRow) {
      const targetTop = targetRow.offsetTop;
      container.scrollTop = Math.max(0, targetTop - 110);
    }
  }, [activeSpan, activeView]);

  const grepResult = useMemo(
    () => runInBrowserGrep(grepQuery, { caseSensitive, useRegex }),
    [grepQuery, caseSensitive, useRegex],
  );

  const grepFileCount = useMemo(() => {
    const s = new Set<string>();
    for (const m of grepResult.matches) s.add(m.path);
    return s.size;
  }, [grepResult.matches]);

  const activeFile: SyntheticRepoFile | null =
    activeView === REPO_MAP_VIEW_ID ? null : (FILES_BY_PATH[activeView] ?? null);

  const fileSpans = useMemo(
    () => (activeFile ? getAllSpansForFile(activeFile.path, data) : []),
    [activeFile, data],
  );

  const activeCaseGold = GOLD_LABELS_DATA.labels[selectedCaseId];
  const activeCaseRows = getRowsForCase(selectedCaseId, data);
  const citedPathsInCase = useMemo(() => {
    const set = new Set<string>();
    for (const row of Object.values(activeCaseRows)) {
      for (const r of row.receipts) set.add(r.path);
    }
    return set;
  }, [activeCaseRows]);

  const groupedFiles = useMemo(() => {
    const groups: Array<{ dir: string; files: SyntheticRepoFile[] }> = [
      {
        dir: 'packages/ledger_engine',
        files: SYNTHETIC_REPO_FILES.filter((f) => f.path.startsWith('packages/ledger_engine/')),
      },
      {
        dir: 'packages/billing_core',
        files: SYNTHETIC_REPO_FILES.filter((f) => f.path.startsWith('packages/billing_core/')),
      },
      {
        dir: 'docs',
        files: SYNTHETIC_REPO_FILES.filter((f) => f.path.startsWith('docs/')),
      },
    ];
    return groups;
  }, []);

  const fileLinesWithOffsets = useMemo(() => {
    if (!activeFile) return [];
    const lines = activeFile.content.split('\n');
    const result: Array<{ lineNumber: number; text: string; startCp: number }> = [];
    let cpOffset = 0;
    for (let i = 0; i < lines.length; i++) {
      const text = lines[i] ?? '';
      result.push({ lineNumber: i + 1, text, startCp: cpOffset });
      cpOffset += Array.from(text).length + 1;
    }
    return result;
  }, [activeFile]);

  const activeSpanVerification = useMemo(() => {
    if (!activeFile || !activeSpan || activeSpan.path !== activeFile.path) return null;
    const verification = verifyCodePointSpan(
      activeFile.content,
      activeSpan.start,
      activeSpan.end,
      activeSpan.quotedText,
    );
    const prefixCps = Array.from(activeFile.content).slice(0, activeSpan.start).join('');
    const prefixUtf8Bytes = new TextEncoder().encode(prefixCps).length;
    return {
      ...verification,
      prefixUtf8Bytes,
      byteDrift: prefixUtf8Bytes - activeSpan.start,
    };
  }, [activeFile, activeSpan]);

  function handleGrepMatchClick(match: GrepMatch) {
    const span: HighlightSpan = {
      id: `grep:${match.path}:${match.startCp}:${match.endCp}`,
      label: `Grep hit "${match.matchText}" (L${match.lineNumber})`,
      path: match.path,
      start: match.startCp,
      end: match.endCp,
      startLine: match.lineNumber,
      endLine: match.lineNumber,
      quotedText: match.matchText,
      kind: 'grep',
      verifiedInBrowser: true,
    };
    onSelectView(match.path);
    onSelectSpan(span);
  }

  const spanHighlightClasses =
    activeSpan?.kind === 'decoy'
      ? 'bg-rose-200/90 text-rose-950 ring-1 ring-rose-400 rounded-sm px-0.5'
      : activeSpan?.kind === 'gold'
        ? 'bg-amber-200/90 text-amber-950 ring-1 ring-amber-400 rounded-sm px-0.5'
        : activeSpan?.kind === 'grep'
          ? 'bg-indigo-200/90 text-indigo-950 ring-1 ring-indigo-400 rounded-sm px-0.5'
          : 'bg-emerald-200/90 text-emerald-950 ring-1 ring-emerald-400 rounded-sm px-0.5';

  return (
    <section
      id="repo-explorer"
      aria-label="Synthetic repository, repo map, and live lexical grep explorer"
      className="space-y-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-base font-bold tracking-tight text-slate-900">
            4. Synthetic Repo, Shared Repo-Map &amp; Live Lexical Grep Explorer
          </h2>
          <p className="text-xs text-slate-600">
            Browse <code className="font-mono text-slate-800">repo_map.txt</code> and all 11
            synthetic repo files, inspect clickable code-point spans verified via{' '}
            <code className="font-mono text-slate-800">Array.from(text)</code>, or run live
            in-browser lexical grep.
          </p>
        </div>
      </div>

      {/* Live In-Browser Lexical Grep Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={grepQuery}
              onChange={(e) => {
                setGrepQuery(e.target.value);
                setShowGrepResults(true);
              }}
              placeholder="Live lexical grep across all 11 synthetic repo files (e.g. RetryPolicy, EUR (€), BOJ-NEXT, USDC)…"
              aria-label="Live lexical grep query"
              className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-9 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
            {grepQuery && (
              <button
                type="button"
                onClick={() => setGrepQuery('')}
                aria-label="Clear grep query"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCaseSensitive((v) => !v)}
              className={`rounded-md border px-2.5 py-1.5 font-mono text-xs font-semibold transition-colors ${
                caseSensitive
                  ? 'border-indigo-600 bg-indigo-50 text-indigo-800'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              Aa Case
            </button>
            <button
              type="button"
              onClick={() => setUseRegex((v) => !v)}
              className={`rounded-md border px-2.5 py-1.5 font-mono text-xs font-semibold transition-colors ${
                useRegex
                  ? 'border-indigo-600 bg-indigo-50 text-indigo-800'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              .* Regex
            </button>
            {grepQuery.trim() && (
              <button
                type="button"
                onClick={() => setShowGrepResults((v) => !v)}
                className="rounded-md border border-slate-200 bg-slate-100 px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-700 hover:bg-slate-200"
              >
                {grepResult.matches.length} hit{grepResult.matches.length === 1 ? '' : 's'} in{' '}
                {grepFileCount} file{grepFileCount === 1 ? '' : 's'}
                {showGrepResults ? ' ▾' : ' ▸'}
              </button>
            )}
          </div>
        </div>

        {/* Preset Query Chips */}
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-slate-500">Benchmark queries:</span>
          {GREP_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setGrepQuery(preset.query);
                setShowGrepResults(true);
              }}
              title={preset.note}
              className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] transition-colors ${
                grepQuery === preset.query
                  ? 'border-indigo-300 bg-indigo-50 font-semibold text-indigo-800'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* Live Grep Hit List */}
        {grepQuery.trim() && showGrepResults && (
          <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50/80">
            {grepResult.error ? (
              <div className="px-3 py-2 font-mono text-xs text-rose-700">
                Regex error: {grepResult.error}
              </div>
            ) : grepResult.matches.length === 0 ? (
              <div className="px-3 py-2.5 text-xs text-slate-600">
                <strong className="font-mono text-slate-800">0 lexical hits</strong> for{' '}
                <code className="rounded bg-slate-200 px-1 py-0.5 font-mono text-slate-900">
                  {grepQuery}
                </code>{' '}
                across all 11 synthetic repo files (notice how{' '}
                <code className="font-mono text-slate-800">USDC</code> triggers clean abstention).
              </div>
            ) : (
              <div className="code-scroll max-h-44 divide-y divide-slate-200/70 overflow-y-auto">
                {grepResult.matches.slice(0, 30).map((m, idx) => (
                  <button
                    key={`${m.path}-${m.startCp}-${idx}`}
                    type="button"
                    onClick={() => handleGrepMatchClick(m)}
                    className="flex w-full items-center gap-3 px-3 py-1.5 text-left font-mono text-[11px] hover:bg-indigo-50/70 transition-colors"
                  >
                    <span className="shrink-0 font-semibold text-indigo-700">{m.path}</span>
                    <span className="shrink-0 rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] text-slate-700">
                      L{m.lineNumber} · [{m.startCp}, {m.endCp})
                    </span>
                    <span className="truncate text-slate-700">{m.lineText.trim()}</span>
                  </button>
                ))}
                {grepResult.matches.length > 30 && (
                  <div className="px-3 py-1.5 text-[11px] text-slate-500">
                    Showing first 30 of {grepResult.matches.length} hits.
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Two-Pane Repo + Code Viewer */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left Sidebar: repo_map.txt + 11 Files */}
        <aside className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm lg:col-span-4 xl:col-span-3">
          <div className="space-y-3">
            {/* Pinned Shared Repo Map */}
            <div>
              <div className="mb-1.5 px-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Shared Token-Budgeted Map
              </div>
              <button
                type="button"
                onClick={() => {
                  onSelectView(REPO_MAP_VIEW_ID);
                  onSelectSpan(null);
                }}
                className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left transition-colors ${
                  activeView === REPO_MAP_VIEW_ID
                    ? 'border-indigo-300 bg-indigo-50 text-indigo-950'
                    : 'border-slate-200 bg-slate-50/70 text-slate-800 hover:bg-slate-100'
                }`}
              >
                <span className="inline-flex items-center gap-2 font-mono text-xs font-bold">
                  <MapIcon className="h-3.5 w-3.5 text-indigo-600" />
                  repo_map.txt
                </span>
                <span className="font-mono text-[10px] text-slate-500">
                  {TASKS_DATA.repo_map.code_points.toLocaleString()} cp
                </span>
              </button>
            </div>

            {/* 11 Synthetic Repo Files */}
            <div className="space-y-3">
              {groupedFiles.map((group) => (
                <div key={group.dir}>
                  <div className="mb-1 flex items-center gap-1.5 px-1 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <FolderOpen className="h-3 w-3 text-slate-400" />
                    {group.dir}/
                  </div>
                  <div className="space-y-1">
                    {group.files.map((file) => {
                      const isSelected = activeView === file.path;
                      const shortName = file.path.slice(group.dir.length + 1);
                      const isDecoy = activeCaseGold?.decoy_paths.includes(file.path) ?? false;
                      const isCited = citedPathsInCase.has(file.path);
                      const byteDelta = file.utf8ByteLength - file.codePointCount;

                      return (
                        <button
                          key={file.path}
                          type="button"
                          onClick={() => {
                            onSelectView(file.path);
                            const spans = getAllSpansForFile(file.path, data);
                            onSelectSpan(spans[0] ?? null);
                          }}
                          className={`flex w-full flex-col gap-0.5 rounded-lg border px-2.5 py-1.5 text-left transition-colors ${
                            isSelected
                              ? 'border-sky-300 bg-sky-50 text-sky-950'
                              : 'border-transparent hover:border-slate-200 hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="inline-flex items-center gap-1.5 truncate font-mono text-xs font-semibold">
                              <FileCode2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                              <span className="truncate">{shortName}</span>
                            </span>
                            <div className="flex shrink-0 items-center gap-1">
                              {isDecoy && (
                                <span className="rounded bg-rose-100 px-1 py-0.5 font-mono text-[9px] font-bold text-rose-800">
                                  decoy
                                </span>
                              )}
                              {isCited && !isDecoy && (
                                <span className="rounded bg-emerald-100 px-1 py-0.5 font-mono text-[9px] font-bold text-emerald-800">
                                  cited
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center justify-between pl-5 font-mono text-[10px] text-slate-500">
                            <span>
                              {file.lines}L · {file.codePointCount} cp
                            </span>
                            {byteDelta > 0 ? (
                              <span
                                className="rounded bg-violet-50 px-1 text-violet-700 font-semibold"
                                title={`UTF-8 bytes (${file.utf8ByteLength}) > Unicode code points (${file.codePointCount}): ${file.nonAsciiChars.join(' ')}`}
                              >
                                +{byteDelta}B UTF-8
                              </span>
                            ) : (
                              <span>ASCII</span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </aside>

        {/* Right Main Pane: Repo Map or Source File Code Viewer */}
        <div className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm lg:col-span-8 xl:col-span-9">
          {activeView === REPO_MAP_VIEW_ID ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/80 px-4 py-3">
                <div className="flex items-center gap-2">
                  <MapIcon className="h-4 w-4 text-indigo-600" />
                  <span className="font-mono text-xs font-bold text-slate-900">
                    fixtures/repo_map.txt
                  </span>
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-800">
                    sha256: {data.fixture.repo_map_sha256.slice(0, 16)}…
                  </span>
                </div>
                <div className="font-mono text-[11px] text-slate-500">
                  {TASKS_DATA.repo_map.code_points.toLocaleString()} code points ·{' '}
                  {TASKS_DATA.repo_map.bytes.toLocaleString()} UTF-8 bytes · Click any file path to
                  open
                </div>
              </div>

              <div className="code-scroll max-h-[540px] overflow-auto p-4 font-mono text-xs leading-6">
                {REPO_MAP_TEXT.split('\n').map((line, idx) => {
                  const trimmedPath = line.endsWith(':') && !line.startsWith('│') ? line.slice(0, -1).trim() : null;
                  const isKnownFile = trimmedPath !== null && Boolean(FILES_BY_PATH[trimmedPath]);

                  return (
                    <div key={idx} className="flex hover:bg-slate-50">
                      <span className="w-10 shrink-0 select-none pr-3 text-right text-[11px] text-slate-400">
                        {idx + 1}
                      </span>
                      {isKnownFile && trimmedPath ? (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectView(trimmedPath);
                            const spans = getAllSpansForFile(trimmedPath, data);
                            onSelectSpan(spans[0] ?? null);
                          }}
                          className="font-bold text-indigo-700 underline decoration-indigo-300 underline-offset-2 hover:text-indigo-900"
                        >
                          {line}
                        </button>
                      ) : line.startsWith('#') ? (
                        <span className="text-slate-500">{line}</span>
                      ) : (
                        <span className="whitespace-pre text-slate-800">{line || ' '}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          ) : activeFile ? (
            <>
              {/* Source File Header Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/80 px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <FileCode2 className="h-4 w-4 text-sky-600" />
                  <span className="font-mono text-xs font-bold text-slate-900">
                    {activeFile.path}
                  </span>
                  <span
                    className="rounded border border-slate-200 bg-white px-2 py-0.5 font-mono text-[10px] text-slate-600"
                    title={`Full SHA-256: ${activeFile.sha256}`}
                  >
                    sha256: {activeFile.sha256.slice(0, 14)}…
                  </span>
                  {activeFile.nonAsciiChars.length > 0 && (
                    <span className="rounded border border-violet-200 bg-violet-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-violet-800">
                      Unicode: {activeFile.nonAsciiChars.join(' ')} (+
                      {activeFile.utf8ByteLength - activeFile.codePointCount} B vs cp)
                    </span>
                  )}
                </div>
                <div className="font-mono text-[11px] text-slate-500">
                  {activeFile.lines} lines · {activeFile.codePointCount.toLocaleString()} cp ·{' '}
                  {activeFile.utf8ByteLength.toLocaleString()} B
                </div>
              </div>

              {/* Clickable Evidence Spans Bar */}
              {(fileSpans.length > 0 || (activeSpan && activeSpan.path === activeFile.path)) && (
                <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 bg-white px-4 py-2.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                    <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
                    Clickable Spans:
                  </span>
                  {fileSpans.map((sp) => {
                    const isSelected = activeSpan?.id === sp.id;
                    const pillTone =
                      sp.kind === 'decoy'
                        ? isSelected
                          ? 'border-rose-600 bg-rose-600 text-white'
                          : 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
                        : sp.kind === 'gold'
                          ? isSelected
                            ? 'border-amber-600 bg-amber-600 text-white'
                            : 'border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100'
                          : isSelected
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100';
                    return (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() => onSelectSpan(sp)}
                        className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold transition-colors ${pillTone}`}
                      >
                        {sp.label} [{sp.start}, {sp.end})
                      </button>
                    );
                  })}
                  {activeSpan && activeSpan.kind === 'grep' && activeSpan.path === activeFile.path && (
                    <span className="rounded-md border border-indigo-600 bg-indigo-600 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                      {activeSpan.label} [{activeSpan.start}, {activeSpan.end})
                    </span>
                  )}
                  {activeSpan && (
                    <button
                      type="button"
                      onClick={() => onSelectSpan(null)}
                      className="ml-auto font-mono text-[11px] text-slate-500 hover:text-slate-800"
                    >
                      Clear highlight
                    </button>
                  )}
                </div>
              )}

              {/* Live Array.from(text) Verification Strip */}
              {activeSpan && activeSpan.path === activeFile.path && activeSpanVerification && (
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 font-mono text-[11px] ${
                    activeSpan.kind === 'decoy'
                      ? 'border-rose-200 bg-rose-50/70 text-rose-900'
                      : 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                    <span className="font-bold">
                      Array.from(text).slice({activeSpan.start}, {activeSpan.end}).join(&apos;&apos;)
                      === quote:{' '}
                      {activeSpanVerification.valid ? 'PASS ✓' : 'FAIL'}
                    </span>
                    <span className="text-slate-600">
                      (L{activeSpanVerification.startLine}–L{activeSpanVerification.endLine})
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[10px]">
                    {activeSpanVerification.byteDrift > 0 ? (
                      <span className="rounded bg-violet-100 px-1.5 py-0.5 font-semibold text-violet-900">
                        UTF-8 byte start={activeSpanVerification.prefixUtf8Bytes} (+
                        {activeSpanVerification.byteDrift}B drift vs code_point {activeSpan.start})
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-emerald-800">
                        <CheckCircle2 className="h-3 w-3" />
                        Exact code-point match
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Line-Numbered Code Viewer (pure JSX elements) */}
              <div
                ref={codeContainerRef}
                className="code-scroll relative max-h-[500px] overflow-auto py-3 font-mono text-xs leading-6"
              >
                {fileLinesWithOffsets.map((line) => {
                  const highlightActive = activeSpan !== null && activeSpan.path === activeFile.path;
                  const segments = splitLineWithCodePointHighlight(
                    line.text,
                    line.startCp,
                    highlightActive ? activeSpan.start : null,
                    highlightActive ? activeSpan.end : null,
                  );
                  const lineHasHighlight = segments.some((s) => s.highlighted);

                  return (
                    <div
                      key={line.lineNumber}
                      data-line-number={line.lineNumber}
                      className={`flex px-4 ${
                        lineHasHighlight
                          ? activeSpan?.kind === 'decoy'
                            ? 'bg-rose-50/70'
                            : activeSpan?.kind === 'grep'
                              ? 'bg-indigo-50/60'
                              : 'bg-emerald-50/60'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <span className="w-10 shrink-0 select-none pr-4 text-right text-[11px] text-slate-400">
                        {line.lineNumber}
                      </span>
                      <span className="whitespace-pre text-slate-800">
                        {segments.map((seg, i) =>
                          seg.highlighted ? (
                            <mark key={i} className={spanHighlightClasses}>
                              {seg.text}
                            </mark>
                          ) : (
                            <span key={i}>{seg.text || (segments.length === 1 ? ' ' : '')}</span>
                          ),
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </section>
  );
}
