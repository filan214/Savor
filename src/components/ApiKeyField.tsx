import { useState } from 'react';
import { Linking, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { API_KEY_META, type ApiKeyId } from '@/lib/keys';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  id: ApiKeyId;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
};

/** Single API-key input with label, hint, "Get key" link, and reveal toggle. */
export function ApiKeyField({ id, value, onChange, required }: Props) {
  const theme = useTheme();
  const meta = API_KEY_META[id];
  const [revealed, setRevealed] = useState(false);

  return (
    <View style={styles.field}>
      <View style={styles.labelRow}>
        <ThemedText type="smallBold">{meta.label}</ThemedText>
        <ThemedText type="small" themeColor={required ? 'accent' : 'textSecondary'}>
          {required ? 'Required' : 'Optional'}
        </ThemedText>
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {meta.hint}
      </ThemedText>
      <View
        style={[
          styles.inputRow,
          { backgroundColor: theme.backgroundElement, borderColor: theme.border },
        ]}
      >
        <TextInput
          style={[styles.input, { color: theme.text }]}
          value={value}
          onChangeText={onChange}
          placeholder={`${meta.label} API key`}
          placeholderTextColor={theme.textSecondary}
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry={!revealed}
        />
        {value.length > 0 && (
          <Pressable onPress={() => setRevealed((r) => !r)} hitSlop={8}>
            <ThemedText type="small" themeColor="accent">
              {revealed ? 'Hide' : 'Show'}
            </ThemedText>
          </Pressable>
        )}
      </View>
      <Pressable onPress={() => Linking.openURL(meta.url)} hitSlop={6}>
        <ThemedText type="small" themeColor="accent">
          Get a {meta.label} key →
        </ThemedText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: Spacing.two },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
  },
  input: { flex: 1, fontSize: 16 },
});
