import { useMemo } from 'react';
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
  const fromUrl = params.has('lesson') || params.has('type') || params.has('spot');
  const dealing = fromUrl ? settings.dealing : dealingForMode(mode, settings.dealing);

  // Remount the session whenever the drill changes.
  return <TrainerSession key={JSON.stringify(drill)} drill={drill} dealing={dealing} fourColor={settings.fourColorDeck} />;
}
