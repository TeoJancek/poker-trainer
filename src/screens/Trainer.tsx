import { useMemo } from 'react';
import { CheckupEntry } from '../components/checkup/CheckupEntry';
import { TrainerSession } from '../components/TrainerSession';
import { getLesson, lessonDrill } from '../learn/lessons';
import { drillFromParams } from '../poker/drill';
import { dealingForMode, drillForMode } from '../poker/modes';
import { useRoute } from '../router';
import { useSettings } from '../state/store';

/**
 * #/train                 → the current training mode (Beginner / Standard / Advanced / Custom)
 * #/train?type=squeeze    → one spot type   ·   #/train?spot=vsOpen:BTN:CO → one exact spot
 * #/train?lesson=rfi      → endless practice of a lesson's spots
 * The plain #/train route also shows a slim Checkup entry ("Resume checkup 23/60") above the trainer.
 */
export function TrainerScreen() {
  const { params } = useRoute();
  const settings = useSettings();
  const { mode, spotTypes, positions } = settings;

  const drill = useMemo(() => {
    const lesson = getLesson(params.get('lesson') ?? '');
    if (lesson) return lessonDrill(lesson);
    return drillFromParams(params) ?? drillForMode(mode, { spotTypes, positions });
  }, [params, mode, spotTypes, positions]);

  // URL drills use the dealing preference; modes may override it (Advanced = close decisions).
  const fromUrl = params.has('lesson') || params.has('type') || params.has('spot') || params.has('spots');
  const plain = [...params.keys()].length === 0;
  const dealing = fromUrl ? settings.dealing : dealingForMode(mode, settings.dealing);

  // Remount the session whenever the drill changes.
  const session = <TrainerSession key={JSON.stringify(drill)} drill={drill} dealing={dealing} fourColor={settings.fourColorDeck} />;
  if (!plain) return session;
  return (
    <>
      {/* Hidden on phone landscape: it would push the action buttons below the fold. */}
      <div className="flex pt-3 topnav:pt-5 short:hidden">
        <CheckupEntry className="w-full sm:w-auto" />
      </div>
      {session}
    </>
  );
}
