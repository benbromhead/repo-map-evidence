import { useState } from 'react';
import { HeaderBanner } from './components/HeaderBanner';
import { OspExplainerCard } from './components/OspExplainerCard';
import { ArmComparisonSection, SpotlightSection } from './components/ArmComparisonSection';
import { ChartsSection } from './components/ChartsSection';
import { CaseComparator } from './components/CaseComparator';
import { RepoExplorer } from './components/RepoExplorer';
import {
  FIXTURE_REPLAY_DATA,
  LIVE_REPLAY_DATA,
  getAllSpansForFile,
  type SpotlightItem,
} from './data/benchmarkData';
import type { ArmId, HighlightSpan, ReplayPayload, ReportMode } from './types';

function getInitialSpan(data: ReplayPayload): HighlightSpan | null {
  const spans = getAllSpansForFile('packages/ledger_engine/settlement.py', data);
  return (
    spans.find((s) => s.caseId === 'case_03_eur_settlement_cutoff' && s.arm === 'map_plus_selector') ??
    spans[0] ??
    null
  );
}

export function App() {
  const [reportMode, setReportMode] = useState<ReportMode>('live');
  const [selectedCaseId, setSelectedCaseId] = useState<string>('case_03_eur_settlement_cutoff');
  const [selectedArm, setSelectedArm] = useState<ArmId>('map_plus_selector');
  const [activeView, setActiveView] = useState<string>('packages/ledger_engine/settlement.py');
  const [activeSpan, setActiveSpan] = useState<HighlightSpan | null>(() =>
    getInitialSpan(LIVE_REPLAY_DATA),
  );

  const activeData = reportMode === 'live' ? LIVE_REPLAY_DATA : FIXTURE_REPLAY_DATA;

  function handleChangeReportMode(nextMode: ReportMode) {
    setReportMode(nextMode);
    const nextData = nextMode === 'live' ? LIVE_REPLAY_DATA : FIXTURE_REPLAY_DATA;
    const spans = getAllSpansForFile(activeView, nextData);
    setActiveSpan(
      spans.find((s) => s.caseId === selectedCaseId && s.arm === selectedArm) ??
        spans[0] ??
        null,
    );
  }

  function scrollToExplorer() {
    const el = document.getElementById('repo-explorer');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function handleSelectCaseAndArm(caseId: string, arm: ArmId) {
    setSelectedCaseId(caseId);
    setSelectedArm(arm);
  }

  function handleInspectFile(path: string, span?: HighlightSpan) {
    setActiveView(path);
    if (span) {
      setActiveSpan(span);
    } else {
      const spans = getAllSpansForFile(path, activeData);
      const matchingCase = spans.find((s) => s.caseId === selectedCaseId);
      setActiveSpan(matchingCase ?? spans[0] ?? null);
    }
    scrollToExplorer();
  }

  function handleSelectSpotlight(item: SpotlightItem) {
    setSelectedCaseId(item.caseId);
    setSelectedArm(item.arm);
    setActiveView(item.targetFile);
    const spans = getAllSpansForFile(item.targetFile, activeData);
    const preferred =
      spans.find((s) => s.caseId === item.caseId && s.arm === item.arm) ??
      spans.find((s) => s.caseId === item.caseId) ??
      spans[0] ??
      null;
    setActiveSpan(preferred);
  }

  const isLive = reportMode === 'live';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <HeaderBanner
        data={activeData}
        reportMode={reportMode}
        onChangeReportMode={handleChangeReportMode}
      />

      <main className="mx-auto max-w-[1400px] space-y-5 px-4 py-4 sm:px-6 lg:px-8">
        <OspExplainerCard liveData={LIVE_REPLAY_DATA} />

        <ArmComparisonSection data={activeData} reportMode={reportMode} />

        <ChartsSection
          data={activeData}
          reportMode={reportMode}
          selectedCaseId={selectedCaseId}
          selectedArm={selectedArm}
          onSelectCaseAndArm={handleSelectCaseAndArm}
        />

        <SpotlightSection
          reportMode={reportMode}
          selectedCaseId={selectedCaseId}
          onSelectSpotlight={handleSelectSpotlight}
        />

        <CaseComparator
          data={activeData}
          reportMode={reportMode}
          selectedCaseId={selectedCaseId}
          selectedArm={selectedArm}
          onSelectCase={(caseId) => setSelectedCaseId(caseId)}
          onInspectFile={handleInspectFile}
        />

        <RepoExplorer
          data={activeData}
          selectedCaseId={selectedCaseId}
          activeView={activeView}
          activeSpan={activeSpan}
          onSelectView={(viewId) => setActiveView(viewId)}
          onSelectSpan={(span) => setActiveSpan(span)}
        />
      </main>

      <footer className="mt-10 border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1400px] flex-col gap-2 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div>
            <strong className="font-semibold text-slate-700">repo-map-evidence</strong> · Artifact:{' '}
            <code className="font-mono text-slate-700">
              {activeData.fixture.fixture_id} ({activeData.replay_label})
            </code>{' '}
            · Live API:{' '}
            <code className="font-mono text-slate-700">
              {isLive
                ? `osp-gen1 (${activeData.run_timestamp_utc.slice(0, 10)})`
                : 'not run'}
            </code>
          </div>
          <div>
            Static bundle · Code: MIT · Fixture data: CC0 1.0 · Inspired by Aider&apos;s
            repo-map writeup (independent experiment).
          </div>
        </div>
      </footer>
    </div>
  );
}

export default App;
