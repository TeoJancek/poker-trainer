import { useEffect } from 'react';
import { PageHeader } from '../components/AppShell';
import { TermCard } from '../components/Glossary';
import { GLOSSARY } from '../learn/glossary';
import { href, useRoute } from '../router';
import { stagger } from '../design/motion';

/** #/glossary?term=squeeze highlights (and scrolls to) one term. */
export function GlossaryScreen() {
  const { params } = useRoute();
  const focus = params.get('term');

  useEffect(() => {
    if (focus) document.getElementById(`term-${focus}`)?.scrollIntoView({ block: 'center' });
  }, [focus]);

  return (
    <div className="pb-4">
      <PageHeader
        title="Glossary"
        backHref={href('/learn')}
        backLabel="Learn"
        subtitle={`${GLOSSARY.length} poker terms used in the trainer and the lessons.`}
      />
      <dl className="grid gap-2.5 md:grid-cols-2">
        {GLOSSARY.map((t, i) => (
          <TermCard key={t.id} term={t} highlight={t.id === focus} className="animate-slide-up" style={stagger(i, 20, 240)} />
        ))}
      </dl>
    </div>
  );
}
