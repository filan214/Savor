import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import type { Entry } from '@/db/schema';
import { useTheme } from '@/hooks/use-theme';

/**
 * A logged food entry: image (Phase 2), name, portion, macros, and the
 * confidence value (surfaced per PRD so estimates stay honest).
 */
export function FoodCard({ entry }: { entry: Entry }) {
  const theme = useTheme();

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.backgroundElement, borderColor: theme.border },
      ]}
    >
      <Thumbnail entry={entry} />

      <View style={styles.body}>
        <View style={styles.titleRow}>
          <ThemedText type="smallBold" numberOfLines={1} style={styles.name}>
            {entry.foodName}
          </ThemedText>
          {entry.confidence != null && <ConfidenceBadge value={entry.confidence} />}
        </View>

        {entry.portion ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {entry.portion}
          </ThemedText>
        ) : null}

        <View style={styles.macroRow}>
          <View style={styles.kcal}>
            <ThemedText type="smallBold" style={{ color: theme.accent }}>
              {entry.kcal != null ? Math.round(entry.kcal) : '—'}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {' '}
              kcal
            </ThemedText>
          </View>
          <MacroStat label="P" grams={entry.protein} />
          <MacroStat label="C" grams={entry.carbs} />
          <MacroStat label="F" grams={entry.fat} />
        </View>
      </View>
    </View>
  );
}

function Thumbnail({ entry }: { entry: Entry }) {
  if (entry.imageLocalUri) {
    return (
      <Animated.Image
        entering={FadeIn.duration(400)}
        source={{ uri: entry.imageLocalUri }}
        style={styles.thumb}
      />
    );
  }
  // Shimmering placeholder while the image pipeline works (or offline fallback).
  return <ShimmerThumb initial={entry.foodName.trim().charAt(0).toUpperCase() || '·'} />;
}

function ShimmerThumb({ initial }: { initial: string }) {
  const theme = useTheme();
  const pulse = useSharedValue(0.45);

  useEffect(() => {
    pulse.value = withRepeat(withTiming(1, { duration: 900 }), -1, true);
  }, [pulse]);

  const animatedStyle = useAnimatedStyle(() => ({ opacity: pulse.value }));

  return (
    <View style={[styles.thumb, styles.thumbPlaceholder, { backgroundColor: theme.backgroundSelected }]}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.thumbPlaceholder, animatedStyle]}>
        <ThemedText type="subtitle" themeColor="textSecondary">
          {initial}
        </ThemedText>
      </Animated.View>
    </View>
  );
}

function MacroStat({ label, grams }: { label: string; grams: number | null }) {
  const theme = useTheme();
  return (
    <View style={styles.macroStat}>
      <ThemedText type="small" style={{ color: theme.text }}>
        {grams != null ? Math.round(grams) : '—'}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
    </View>
  );
}

function ConfidenceBadge({ value }: { value: number }) {
  const theme = useTheme();
  const pct = Math.round(value * 100);
  const color = value >= 0.8 ? theme.success : theme.textSecondary;
  return (
    <View style={[styles.confBadge, { borderColor: theme.border }]}>
      <View style={[styles.confDot, { backgroundColor: color }]} />
      <ThemedText type="small" themeColor="textSecondary">
        {pct}%
      </ThemedText>
    </View>
  );
}

const THUMB = 60;

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    gap: Spacing.three,
    padding: Spacing.two + 2,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
  },
  thumb: { width: THUMB, height: THUMB, borderRadius: Radius.sm },
  thumbPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: 3 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  name: { flexShrink: 1 },
  macroRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, marginTop: 2 },
  kcal: { flexDirection: 'row', alignItems: 'baseline' },
  macroStat: { flexDirection: 'row', alignItems: 'baseline', gap: 2 },
  confBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.two,
    paddingVertical: 2,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  confDot: { width: 6, height: 6, borderRadius: 3 },
});
