import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type Totals = {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  goalKcal?: number | null;
};

/**
 * Daily calories + macros. Goal-neutral framing (PRD §3): shows progress toward
 * a target when one is set, never a warning/over-budget state.
 */
export function DayTotals({ totals }: { totals: Totals }) {
  const theme = useTheme();
  const hasGoal = totals.goalKcal != null && totals.goalKcal > 0;
  const pct = hasGoal ? Math.min(1, totals.kcal / (totals.goalKcal as number)) : 0;

  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      <View style={styles.headerRow}>
        <View style={styles.kcalBlock}>
          <ThemedText type="subtitle" style={styles.kcalNumber}>
            {totals.kcal}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {hasGoal ? `of ${totals.goalKcal} kcal` : 'kcal today'}
          </ThemedText>
        </View>
        <View style={styles.macros}>
          <Macro label="Protein" grams={totals.protein} />
          <Macro label="Carbs" grams={totals.carbs} />
          <Macro label="Fat" grams={totals.fat} />
        </View>
      </View>

      {hasGoal && (
        <View style={[styles.track, { backgroundColor: theme.backgroundSelected }]}>
          <View style={[styles.fill, { width: `${pct * 100}%`, backgroundColor: theme.accent }]} />
        </View>
      )}
    </View>
  );
}

function Macro({ label, grams }: { label: string; grams: number }) {
  const theme = useTheme();
  return (
    <View style={styles.macro}>
      <ThemedText type="smallBold" style={{ color: theme.text }}>
        {grams}g
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.three,
    gap: Spacing.three,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  kcalBlock: { flexDirection: 'column' },
  kcalNumber: { lineHeight: 34, fontSize: 28 },
  macros: { flexDirection: 'row', gap: Spacing.four },
  macro: { alignItems: 'center', gap: 1 },
  track: { height: 6, borderRadius: Radius.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: Radius.pill },
});
