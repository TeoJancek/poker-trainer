import { useEffect } from 'react';
import { PageHeader } from '../components/AppShell';
import { ChevronLeftIcon } from '../components/icons';
import { cx } from '../components/theme';
import { GLOSSARY } from '../learn/glossary';
import { href, useRoute } from '../router';

/** #/glossary?term=squeeze highlights (and scrolls to) one term. */
export function GlossaryScreen() {
  const { params } = useRoute();
  const focus = params.get('term');

  useEffect(() => {
    if (focus) document.getElementById(`term-${focus}`)?.scrollIntoView({ block: 'center' });
  }, [focus]);

  return (
    <div className="pb-4">
      <a href={href('/learn')} className="-ml-2 mt-4 inline-flex h-9 items-center gap-1 rounded-xl px-2 text-sm font-semibold text-muted transition hover:text-ink topnav:mt-6">
        <ChevronLeftIcon width={18} height={18} /> Learn
      </a>
      <PageHeader title="Glossary" subtitle="The poker terms used in the trainer and the lessons." />
      <dl className="grid gap-2.5 md:grid-cols-2">
        {GLOSSARY.map((t) => (
          <div
            key={t.id}
            id={`term-${t.id}`}
            className={cx(
              'scroll-mt-20 rounded-3xl border bg-surface p-4 sm:p-5',
              t.id === focus ? 'border-mint/60 ring-1 ring-mint/40' : 'border-line',
            )}
          >
            <dt className="text-[17px] font-bold">{t.term}</dt>
            <dd className="mt-1.5 text-[15px] leading-relaxed text-muted">{t.definition}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
