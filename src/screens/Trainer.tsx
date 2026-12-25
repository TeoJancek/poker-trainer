import { useMemo } from 'react';
import { CheckupEntry } from '../components/checkup/CheckupEntry';
import { ClipboardIcon, PlayTriangleIcon } from '../components/icons';
import { StreetSwitch } from '../components/postflop/StreetSwitch';
import { TrainerSession } from '../components/TrainerSession';
import { getLesson, lessonDrill } from '../learn/lessons';
import { drillFromParams } from '../poker/drill';
import { dealingForMode, drillForMode } from '../poker/modes';
import { href, useRoute } from '../router';
import { useAppData, useSettings } from '../state/store';

/**
 * #/train                 → the current training mode (Beginner / Standard / Advanced / Custom)
 * #/train?type=squeeze    → one spot type   ·   #/train?spot=vsOpen:BTN:CO → one exact spot
 * #/train?lesson=rfi      → endless practice of a lesson's spots
 * Above the trainer: the Preflop | Postflop switch and, on the plain #/train route, a slim Checkup entry.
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

  return (
    <>
      {/* One row, so the action buttons stay on screen. Hidden on phone landscape for the same reason. */}
      <div className="flex items-center gap-2 pt-3 topnav:pt-5 short:hidden">
        <StreetSwitch value="preflop" className="flex-1 sm:max-w-64" />
        {plain && (
          <>
            <CheckupPill />
            <div className="hidden sm:block">
              <CheckupEntry />
            </div>
          </>
        )}
      </div>
      {/* Remount the session whenever the drill changes. */}
      <TrainerSession key={JSON.stringify(drill)} drill={drill} dealing={dealing} fourColor={settings.fourColorDeck} />
    </>
  );
}

/** Phones: the Checkup entry, short enough to share a row with the switch. */
function CheckupPill() {
  const { checkup } = useAppData();
  const at = checkup && `${Math.min(checkup.answers.length + 1, checkup.items.length)}/${checkup.items.length}`;
  return (
    <a
      href={href('/checkup')}
      aria-label={at ? `Resume checkup, hand ${at}` : 'Checkup: find your leaks'}
      className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border border-mint/30 bg-mint-soft px-3.5 text-caption font-semibold text-ink transition-[scale] duration-150 ease-snappy active:scale-[0.98] sm:hidden"
    >
      {at ? <PlayTriangleIcon width={14} height={14} className="text-mint" /> : <ClipboardIcon width={16} height={16} className="text-mint" />}
      {at ? <span className="num">{at}</span> : 'Checkup'}
    </a>
  );
}
