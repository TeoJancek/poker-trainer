/**
 * #/checkup — intro (choose Full / Quick and the scope), the blind test (focus mode, no feedback),
 * then the reveal and the leak report. The run is saved after every answer: Pause / closing the app
 * keeps it, and a run that was closed at 60/60 is finished the next time this screen opens.
 */
import { useEffect, useRef, useState } from 'react';
import { isCheckupComplete } from '../coach/checkup';
import { CheckupIntro } from '../components/checkup/CheckupIntro';
import { CheckupAnalysing, CheckupReveal } from '../components/checkup/CheckupReveal';
import { CheckupRunView } from '../components/checkup/CheckupRunView';
import { useFocusMode } from '../components/focus';
import { navigate } from '../router';
import { finishCheckup, useAppData } from '../state/store';

export function CheckupScreen() {
  const data = useAppData();
  const run = data.checkup;
  const complete = run ? isCheckupComplete(run) : false;
  /** Set once the report was generated: the id to reveal (and then open). */
  const [revealId, setRevealId] = useState<string>();
  const finishing = useRef(false);

  // Every hand answered (just now, or when a finished run is reopened) → generate the report once.
  useEffect(() => {
    if (!run || !isCheckupComplete(run) || finishing.current) return;
    finishing.current = true;
    setRevealId(finishCheckup() ?? '');
  }, [run]);

  useFocusMode(Boolean(run) || revealId !== undefined);

  if (revealId !== undefined) {
    const report = data.reports.find((r) => r.id === revealId) ?? data.reports[data.reports.length - 1];
    if (!report) return <CheckupAnalysing hands={0} />;
    return <CheckupReveal report={report} onDone={() => navigate('/report', { id: report.id }, { replace: true })} />;
  }
  if (run && !complete) return <CheckupRunView run={run} fourColor={data.settings.fourColorDeck} />;
  if (run) return <CheckupAnalysing hands={run.items.length} />;
  return <CheckupIntro />;
}
