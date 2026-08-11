import { eq } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { Link, Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChatComposer } from '@/components/ChatComposer';
import { DayTotals } from '@/components/DayTotals';
import { FoodCard } from '@/components/FoodCard';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { db } from '@/db/client';
import { ensureDay } from '@/db/queries';
import { entries as entriesTable, messages as messagesTable, type Day, type Entry, type Message } from '@/db/schema';
import { useTheme } from '@/hooks/use-theme';
import { formatDateLabel, isValidDateKey, todayKey } from '@/lib/date';
import { runAgent } from '@/services/agent/runAgent';

type TimelineItem =
  | { kind: 'message'; ts: number; data: Message }
  | { kind: 'entry'; ts: number; data: Entry };

/** Primary screen: a day's chat thread — messages interleaved with food cards. */
export default function DayThread() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { date } = useLocalSearchParams<{ date: string }>();
  const [day, setDay] = useState<Day | null>(null);
  const [thinking, setThinking] = useState(false);
  const scrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    if (!isValidDateKey(date)) return;
    let active = true;
    ensureDay(date).then((d) => active && setDay(d));
    return () => {
      active = false;
    };
  }, [date]);

  const dayId = day?.id ?? -1;

  const { data: msgs } = useLiveQuery(
    db.select().from(messagesTable).where(eq(messagesTable.dayId, dayId)).orderBy(messagesTable.createdAt),
    [dayId],
  );
  const { data: entryRows } = useLiveQuery(
    db.select().from(entriesTable).where(eq(entriesTable.dayId, dayId)).orderBy(entriesTable.createdAt),
    [dayId],
  );

  const timeline = useMemo<TimelineItem[]>(() => {
    const items: TimelineItem[] = [
      ...msgs.map((m) => ({ kind: 'message' as const, ts: m.createdAt, data: m })),
      ...entryRows.map((e) => ({ kind: 'entry' as const, ts: e.createdAt, data: e })),
    ];
    return items.sort((a, b) => a.ts - b.ts || (a.kind === 'entry' ? 1 : -1));
  }, [msgs, entryRows]);

  const totals = useMemo(() => {
    const sum = entryRows.reduce(
      (acc, e) => ({
        kcal: acc.kcal + (e.kcal ?? 0),
        protein: acc.protein + (e.protein ?? 0),
        carbs: acc.carbs + (e.carbs ?? 0),
        fat: acc.fat + (e.fat ?? 0),
      }),
      { kcal: 0, protein: 0, carbs: 0, fat: 0 },
    );
    return {
      kcal: Math.round(sum.kcal),
      protein: Math.round(sum.protein),
      carbs: Math.round(sum.carbs),
      fat: Math.round(sum.fat),
      goalKcal: day?.goalTargetKcal ?? null,
    };
  }, [entryRows, day?.goalTargetKcal]);

  useEffect(() => {
    requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
  }, [timeline.length, thinking]);

  if (!isValidDateKey(date)) return <Redirect href="/" />;

  const isToday = date === todayKey();
  const onSend = async (text: string) => {
    if (dayId < 0 || thinking) return;
    setThinking(true);
    try {
      await runAgent(dayId, text);
    } finally {
      setThinking(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { paddingTop: insets.top + Spacing.two }]}>
        <View style={styles.headerText}>
          <ThemedText type="subtitle" style={styles.headerTitle}>
            {isToday ? 'Today' : formatDateLabel(date)}
          </ThemedText>
          {isToday && (
            <ThemedText type="small" themeColor="textSecondary">
              {formatDateLabel(date)}
            </ThemedText>
          )}
        </View>
        <Link href="/settings" asChild>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Settings"
            style={[styles.settingsButton, { backgroundColor: theme.backgroundElement }]}
          >
            <ThemedText type="small" themeColor="textSecondary">
              Settings
            </ThemedText>
          </Pressable>
        </Link>
      </View>

      {entryRows.length > 0 && (
        <View style={styles.totalsWrap}>
          <DayTotals totals={totals} />
        </View>
      )}

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={insets.top}
      >
        <ScrollView
          ref={scrollRef}
          style={styles.flex}
          contentContainerStyle={styles.threadContent}
          keyboardDismissMode="interactive"
        >
          {timeline.length === 0 && !thinking ? (
            <EmptyState />
          ) : (
            timeline.map((item) =>
              item.kind === 'message' ? (
                <MessageBubble key={`m${item.data.id}`} message={item.data} />
              ) : (
                <FoodCard key={`e${item.data.id}`} entry={item.data} />
              ),
            )
          )}
          {thinking && <ThinkingBubble />}
        </ScrollView>

        <View style={{ paddingBottom: insets.bottom }}>
          <ChatComposer onSend={onSend} disabled={dayId < 0 || thinking} />
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

function MessageBubble({ message }: { message: Message }) {
  const theme = useTheme();
  const isUser = message.role === 'user';
  return (
    <View style={[styles.bubbleRow, isUser ? styles.rowEnd : styles.rowStart]}>
      <View
        style={[
          styles.bubble,
          isUser
            ? { backgroundColor: theme.accent, borderBottomRightRadius: Radius.sm }
            : {
                backgroundColor: theme.backgroundElement,
                borderBottomLeftRadius: Radius.sm,
                borderColor: theme.border,
                borderWidth: StyleSheet.hairlineWidth,
              },
        ]}
      >
        <ThemedText style={{ color: isUser ? theme.accentText : theme.text }}>
          {message.content}
        </ThemedText>
      </View>
    </View>
  );
}

function ThinkingBubble() {
  const theme = useTheme();
  return (
    <View style={[styles.bubbleRow, styles.rowStart]}>
      <View
        style={[
          styles.bubble,
          styles.thinkingBubble,
          { backgroundColor: theme.backgroundElement, borderColor: theme.border },
        ]}
      >
        <ActivityIndicator size="small" color={theme.textSecondary} />
        <ThemedText type="small" themeColor="textSecondary">
          Savor is thinking…
        </ThemedText>
      </View>
    </View>
  );
}

function EmptyState() {
  return (
    <View style={styles.empty}>
      <ThemedText type="subtitle" style={styles.emptyTitle}>
        Log your first meal
      </ThemedText>
      <ThemedText themeColor="textSecondary" style={styles.emptyBody}>
        Tell me what you ate in plain language — like “2 fried eggs, toast, and a black
        coffee.”
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.three,
  },
  headerText: { gap: 2 },
  headerTitle: { lineHeight: 40 },
  settingsButton: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.pill,
  },
  totalsWrap: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.three },
  threadContent: {
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.four,
    gap: Spacing.two,
    flexGrow: 1,
  },
  bubbleRow: { flexDirection: 'row' },
  rowEnd: { justifyContent: 'flex-end' },
  rowStart: { justifyContent: 'flex-start' },
  bubble: {
    maxWidth: '82%',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
    borderRadius: Radius.lg,
  },
  thinkingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: StyleSheet.hairlineWidth,
    borderBottomLeftRadius: Radius.sm,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.five,
  },
  emptyTitle: { textAlign: 'center' },
  emptyBody: { textAlign: 'center' },
});
