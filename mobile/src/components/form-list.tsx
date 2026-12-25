import { useState } from 'react';
import { TextInput, View, type TextInputProps } from 'react-native';

import { Text, textStyles } from './text';
import { useTheme } from './theme';

/** Textfeld als Zeile in einer Liste: links die Beschriftung, rechts der Text. */
export function FormRow({ label, ...props }: Omit<TextInputProps, 'style'> & { label: string }) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, paddingHorizontal: 16 }}>
      <Text v={focused ? 'label' : 'body'} color={focused ? 'primary' : 'muted'} style={{ width: 76 }}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        selectionColor={colors.primary}
        {...props}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[textStyles.bodyL, { flex: 1, minWidth: 0, height: 54, padding: 0, color: colors.text, lineHeight: undefined }]}
      />
    </View>
  );
}
