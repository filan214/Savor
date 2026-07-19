import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiKeyField } from '@/components/ApiKeyField';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { db } from '@/db/client';
import { days, entries, imageCache, messages } from '@/db/schema';
import { useTheme } from '@/hooks/use-theme';
import { API_KEY_IDS, getAllKeys, setKey, type ApiKeyId } from '@/lib/keys';

type KeyMap = Record<ApiKeyId, string>;
const EMPTY_KEYS: KeyMap = { openrouter: '', gemini: '', usda: '' };

export default function Settings() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [keys, setKeys] = useState<KeyMap>(EMPTY_KEYS);

  useEffect(() => {
    getAllKeys().then(setKeys);
  }, []);

  const saveAndClose = async () => {
    await Promise.all(API_KEY_IDS.map((id) => setKey(id, keys[id])));
    router.back();
  };

  const clearData = () => {
    Alert.alert(
      'Clear all data?',
      'This permanently deletes every logged day, meal, message, and cached image on this device. Your API keys are kept.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete everything',
          style: 'destructive',
          onPress: async () => {
            // Children before parents to respect foreign keys.
            await db.delete(messages);
            await db.delete(entries);
            await db.delete(imageCache);
            await db.delete(days);
            router.replace('/');
          },
        },
      ],
    );
  };

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { paddingTop: insets.top + Spacing.two }]}>
        <ThemedText type="subtitle">Settings</ThemedText>
        <Pressable onPress={saveAndClose} accessibilityRole="button" hitSlop={8}>
          <ThemedText type="smallBold" themeColor="accent">
            Done
          </ThemedText>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionTitle}>
          API KEYS
        </ThemedText>
        <View style={styles.fields}>
          {API_KEY_IDS.map((id) => (
            <ApiKeyField
              key={id}
              id={id}
              value={keys[id]}
              onChange={(v) => setKeys((prev) => ({ ...prev, [id]: v }))}
              required={id === 'openrouter'}
            />
          ))}
        </View>

        <ThemedText type="smallBold" themeColor="textSecondary" style={styles.sectionTitle}>
          DATA
        </ThemedText>
        <Pressable
          onPress={clearData}
          accessibilityRole="button"
          style={[styles.dangerButton, { borderColor: theme.border }]}
        >
          <ThemedText type="smallBold" style={{ color: theme.accent }}>
            Clear all local data
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Delete every day, meal, and cached image from this device.
          </ThemedText>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.three,
  },
  content: {
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.six,
    gap: Spacing.three,
  },
  sectionTitle: { letterSpacing: 1, marginTop: Spacing.three },
  fields: { gap: Spacing.four },
  dangerButton: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.md,
    padding: Spacing.three,
    gap: Spacing.one,
  },
});
