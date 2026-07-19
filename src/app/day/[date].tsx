import { eq } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { Link, Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChatComposer } from '@/components/ChatComposer';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { db } from '@/db/client';
import { addMessage, ensureDay } from '@/db/queries';
import { messages as messagesTable, type Message } from '@/db/schema';
import { useTheme } from '@/hooks/use-theme';
import { formatDateLabel, isValidDateKey, todayKey } from '@/lib/date';

/** Primary screen: a day's chat thread. Messages persist to SQLite. */
export default function DayThread() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { date } = useLocalSearchParams<{ date: string }>();
  const [dayId, setDayId] = useState<number | null>(null);
  const scrollRef = useRef<ScrollView>(null);

  // Resolve (and lazily create) the day row for this date.
  useEffect(() => {
    if (!isValidDateKey(date)) return;
    let active = true;
    ensureDay(date).then((d) => {
      if (active) setDayId(d.id);
    });
    return () => {
      active = false;
    };
  }, [date]);

  // Live-updating message list; -1 sentinel yields empty until dayId resolves.
  const { data: msgs } = useLiveQuery(
    db
      .select()
      .from(messagesTable)
      .where(eq(messagesTable.dayId, dayId ?? -1))
      .orderBy(messagesTable.createdAt),
    [dayId],
  );

  useEffect(() => {
    if (msgs.length > 0) {
      requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
    }
  }, [msgs.length]);

  if (!isValidDateKey(date)) {
    return <Redirect href="/" />;
  }

  const isToday = date === todayKey();
  const onSend = (text: string) => {
    if (dayId == null) return;
    addMessage(dayId, 'user', text);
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
          {msgs.length === 0 ? (
            <EmptyState />
          ) : (
            msgs.map((m) => <MessageBubble key={m.id} message={m} />)
          )}
        </ScrollView>

        <View style={{ paddingBottom: insets.bottom }}>
          <ChatComposer onSend={onSend} disabled={dayId == null} />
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
