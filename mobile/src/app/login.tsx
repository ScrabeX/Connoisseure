import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput } from 'react-native';

import { Button } from '@/components/button';
import { colors } from '@/components/theme';
import { signInWithGroupPin } from '@/lib/api';

export default function LoginScreen() {
  const [pin, setPin] = useState('');
  // Nach erfolgreicher Anmeldung wechselt das Root-Layout von selbst zum nächsten Screen.
  const signIn = useMutation({ mutationFn: signInWithGroupPin });
  const submit = () => pin && signIn.mutate(pin);

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Text style={styles.title} accessibilityRole="header">
        Connoisseure
      </Text>
      <Text style={styles.label}>
        Gruppen-PIN
      </Text>
      <TextInput
        style={styles.input}
        value={pin}
        onChangeText={setPin}
        onSubmitEditing={submit}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        accessibilityLabel="Gruppen-PIN"
      />
      {signIn.error ? (
        <Text style={styles.error} accessibilityRole="alert">
          {signIn.error.message}
        </Text>
      ) : null}
      <Button title={signIn.isPending ? 'Anmeldung läuft …' : 'Anmelden'} onPress={submit} disabled={!pin || signIn.isPending} />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'center', padding: 24, gap: 12, backgroundColor: colors.paper },
  title: { fontSize: 36, fontWeight: '800', color: colors.sageDark, marginBottom: 16 },
  label: { fontSize: 15, fontWeight: '600', color: colors.ink },
  input: { minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, paddingHorizontal: 14, fontSize: 17, color: colors.ink },
  error: { color: colors.error, fontSize: 15 },
});
