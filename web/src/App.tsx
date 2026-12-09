import { useState } from 'react';
import { HeaderBanner } from './components/HeaderBanner';
import { ArmComparisonSection, SpotlightSection } from './components/ArmComparisonSection';
import { ChartsSection } from './components/ChartsSection';
import { CaseComparator } from './components/CaseComparator';
import { RepoExplorer } from './components/RepoExplorer';
import {
  REPLAY_DATA,
  getAllSpansForFile,
  type SpotlightItem,
} from './data/benchmarkData';
import type { ArmId, HighlightSpan } from './types';

function getInitialSpan(): HighlightSpan | null {
  const spans = getAllSpansForFile('packages/ledger_engine/settlement.py');
  return (
    spans.find((s) => s.caseId === 'case_05_jpy_holiday_unicode' && s.arm === 'map_plus_selector') ??
    spans[0] ??
    null
  );
}

export function App() {
  const [selectedCaseId, setSelectedCaseId] = useState<string>('case_04_enterprise_fee_override');
  const [selectedArm, setSelectedArm] = useState<ArmId>('map_plus_selector');
  const [activeView, setActiveView] = useState<string>('packages/ledger_engine/settlement.py');
  const [activeSpan, setActiveSpan] = useState<HighlightSpan | null>(getInitialSpan);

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
      const spans = getAllSpansForFile(path);
      const matchingCase = spans.find((s) => s.caseId === selectedCaseId);
      setActiveSpan(matchingCase ?? spans[0] ?? null);
    }
    scrollToExplorer();
  }

  function handleSelectSpotlight(item: SpotlightItem) {
    setSelectedCaseId(item.caseId);
    setSelectedArm(item.arm);
    setActiveView(item.targetFile);
    const spans = getAllSpansForFile(item.targetFile);
    const preferred =
      spans.find((s) => s.caseId === item.caseId && s.arm === item.arm) ??
      spans.find((s) => s.caseId === item.caseId) ??
      spans[0] ??
      null;
    setActiveSpan(preferred);
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <HeaderBanner />

      <main className="mx-auto max-w-[1400px] space-y-5 px-4 py-4 sm:px-6 lg:px-8">
        <ArmComparisonSection />

        <ChartsSection
          selectedCaseId={selectedCaseId}
          selectedArm={selectedArm}
          onSelectCaseAndArm={handleSelectCaseAndArm}
        />

        <SpotlightSection
          selectedCaseId={selectedCaseId}
          onSelectSpotlight={handleSelectSpotlight}
        />

        <CaseComparator
          selectedCaseId={selectedCaseId}
          selectedArm={selectedArm}
          onSelectCase={(caseId) => setSelectedCaseId(caseId)}
          onInspectFile={handleInspectFile}
        />

        <RepoExplorer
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
            <strong className="font-semibold text-slate-700">repo-map-evidence</strong> · Replay
            artifact:{' '}
            <code className="font-mono text-slate-700">
              {REPLAY_DATA.fixture.fixture_id} ({REPLAY_DATA.replay_label})
            </code>{' '}
            · Live API: <code className="font-mono text-slate-700">not run</code>
          </div>
          <div>
            100% static offline bundle · Code: MIT · Fixture data: CC0 1.0 · Inspired by Aider&apos;s
            repo-map writeup (independent experiment).
          </div>
        </div>
      </footer>
    </div>
  );
}

export default App;
