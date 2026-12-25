import { Fragment } from 'react';

/** Text that only wraps at spaces: "4-bet" is never split after its hyphen. */
export function KeepWords({ text }: { text: string }) {
  return text.split(' ').map((word, i) => (
    <Fragment key={i}>
      {i > 0 && ' '}
      <span className="whitespace-nowrap">{word}</span>
    </Fragment>
  ));
}
