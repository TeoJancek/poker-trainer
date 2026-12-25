import type { TableViewProps } from './types';

/** Placeholder until the design pass: seats, board and pot as text. */
export function TableView({ model }: TableViewProps) {
  return <div>{model.seats.map((s) => `${s.label} ${s.stack}`).join(' · ')} — pot {model.pot}</div>;
}
