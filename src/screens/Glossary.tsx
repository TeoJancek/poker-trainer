import { useEffect } from 'react';
import { PageHeader } from '../components/AppShell';
import { ChevronLeftIcon } from '../components/icons';
import { TermCard } from '../components/Glossary';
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
          <TermCard key={t.id} term={t} highlight={t.id === focus} />
        ))}
      </dl>
    </div>
  );
}
