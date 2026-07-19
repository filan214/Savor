import { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type NativeSyntheticEvent,
  type TextInputSubmitEditingEventData,
} from 'react-native';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  onSend: (text: string) => void;
  placeholder?: string;
  /** Disable input while the agent is working (used in later phases). */
  disabled?: boolean;
};

/** Bottom message input bar. Data-agnostic: hands the trimmed text to `onSend`. */
export function ChatComposer({ onSend, placeholder = 'What did you eat?', disabled }: Props) {
  const theme = useTheme();
  const [text, setText] = useState('');
  const canSend = text.trim().length > 0 && !disabled;

  const send = () => {
    const value = text.trim();
    if (!value) return;
    onSend(value);
    setText('');
  };

  const onSubmit = (_e: NativeSyntheticEvent<TextInputSubmitEditingEventData>) => {
    if (canSend) send();
  };

  return (
    <View
      style={[
        styles.bar,
        { backgroundColor: theme.backgroundElement, borderColor: theme.border },
      ]}
    >
      <TextInput
        style={[styles.input, { color: theme.text }]}
        value={text}
        onChangeText={setText}
        placeholder={placeholder}
        placeholderTextColor={theme.textSecondary}
        multiline
        editable={!disabled}
        onSubmitEditing={onSubmit}
        submitBehavior="submit"
        returnKeyType="send"
      />
      <Pressable
        onPress={send}
        disabled={!canSend}
        accessibilityRole="button"
        accessibilityLabel="Send message"
        style={[
          styles.sendButton,
          { backgroundColor: canSend ? theme.accent : theme.backgroundSelected },
        ]}
      >
        <View
          style={[
            styles.sendGlyph,
            { borderColor: canSend ? theme.accentText : theme.textSecondary },
          ]}
        />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  input: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
    maxHeight: 120,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.one,
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // A simple upward chevron drawn from a rotated bordered square.
  sendGlyph: {
    width: 10,
    height: 10,
    borderTopWidth: 2,
    borderRightWidth: 2,
    transform: [{ rotate: '-45deg' }, { translateY: 2 }],
  },
});
