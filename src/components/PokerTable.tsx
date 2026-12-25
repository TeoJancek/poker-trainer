import type { Spot } from '../poker/spots';
import { spotToTable } from './table/spotTable';
import { TableView } from './table/TableView';

/** The table of a preflop spot. */
export function PokerTable({ spot }: { spot: Spot }) {
  return <TableView model={spotToTable(spot)} fourColor={false} />;
}
