/**
 * Streetwise design system — import everything from here:
 *   import { Button, Card, StatTile, ProgressRing, LineChart } from '../design';
 * Docs: src/design/README.md
 */
export { Button, LinkButton, buttonClass, type ButtonSize, type ButtonVariant } from './Button';
export { Card, SectionHeader, Divider, cardClass, type CardTone, type CardPadding } from './Card';
export { StatTile, Delta } from './StatTile';
export { ProgressBar, ProgressRing } from './Progress';
export { Badge, Pill, SeverityPill, ResultPill, IconBadge, SEVERITY_META, RESULT_META } from './Badge';
export { Chip, SegmentedControl, Switch, type SegmentOption } from './Controls';
export { EmptyState, ListRow, PageTitle } from './Layout';
export { Skeleton, SkeletonText, Spinner } from './Skeleton';
export { HandChip, displaySuits } from './HandChip';
export { MiniHandGrid } from './MiniHandGrid';
export { StreakFlame } from './StreakFlame';
export { Celebration, ResultFeedback, resultAnimationClass } from './Feedback';
export { usePrefersReducedMotion, stagger, DURATION } from './motion';
export { LineChart, type LineDatum } from './charts/LineChart';
export { BarChart, type BarGroup, type BarSeries } from './charts/BarChart';
export { Sparkline } from './charts/Sparkline';
export { MonthHeatmap } from './charts/MonthHeatmap';
export { ChartEmptyState, ChartLegend, TooltipRow, type ChartEmpty } from './charts/ChartParts';
export { niceTicks, monotonePath, useElementWidth } from './charts/scale';

// Re-exports so screens need one import.
export { Sheet, isModalOpen } from '../components/Sheet';
export { PageHeader } from '../components/AppShell';
export { cx, accuracyTone, TONE_COLOR, TONE_HEX, TONE_CLASSES, ACTION_COLORS, RESULT_STYLES, type Tone } from '../components/theme';
export * from '../components/icons';
