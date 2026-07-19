import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiKeyField } from '@/components/ApiKeyField';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { API_KEY_IDS, getAllKeys, setKey, type ApiKeyId } from '@/lib/keys';

type KeyMap = Record<ApiKeyId, string>;

const EMPTY_KEYS: KeyMap = { openrouter: '', gemini: '', usda: '' };

/** First-launch setup: enter on-device API keys. OpenRouter gates completion. */
export default function Onboarding() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [keys, setKeys] = useState<KeyMap>(EMPTY_KEYS);
  const [saving, setSaving] = useState(false);

  // Prefill anything already stored (re-running onboarding shouldn't wipe keys).
  useEffect(() => {
    getAllKeys().then(setKeys);
  }, []);

  const canContinue = keys.openrouter.trim().length > 0 && !saving;

  const onContinue = async () => {
    if (!canContinue) return;
    setSaving(true);
    try {
      await Promise.all(API_KEY_IDS.map((id) => setKey(id, keys[id])));
      router.replace('/');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingTop: insets.top + Spacing.five },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.intro}>
            <ThemedText type="title">Savor</ThemedText>
            <ThemedText themeColor="textSecondary" style={styles.tagline}>
              A food diary that talks back. Tell it what you ate; it logs the nutrition
              and paints the plate.
            </ThemedText>
          </View>

          <View style={styles.notice}>
            <ThemedText type="small" themeColor="textSecondary">
              Keys are stored securely on this device only, never uploaded. You can add
              the optional ones later in Settings.
            </ThemedText>
          </View>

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
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: insets.bottom + Spacing.three }]}>
          <Pressable
            onPress={onContinue}
            disabled={!canContinue}
            accessibilityRole="button"
            style={[
              styles.cta,
              { backgroundColor: canContinue ? theme.accent : theme.backgroundSelected },
            ]}
          >
            <ThemedText
              type="smallBold"
              style={{ color: canContinue ? theme.accentText : theme.textSecondary }}
            >
              {saving ? 'Saving…' : 'Start logging'}
            </ThemedText>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  content: {
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.five,
    gap: Spacing.four,
  },
  intro: { gap: Spacing.two },
  tagline: { fontSize: 17, lineHeight: 25 },
  notice: {},
  fields: { gap: Spacing.four },
  footer: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
  },
  cta: {
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.three,
  },
});
