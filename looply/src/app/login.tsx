import { useState } from 'react';
import { colors } from '../theme';
import { View, Text, TextInput, Pressable, Alert, StyleSheet } from 'react-native';
import { supabase } from '../lib/supabase';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const signIn = async () => {
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) Alert.alert('Помилка входу', error.message);
  };

  const signUp = async () => {
    setLoading(true);
    const { data, error } = await supabase.auth.signUp({ email, password });
    setLoading(false);
    if (error) Alert.alert('Помилка реєстрації', error.message);
    else if (!data.session) Alert.alert('Перевірте пошту', 'Підтвердіть email, а потім увійдіть.');
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Looply</Text>

      <TextInput
        style={styles.input}
        placeholder="Email"
        placeholderTextColor={colors.placeholder}
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />
      <TextInput
        style={styles.input}
        placeholder="Пароль (мінімум 6 символів)"
        placeholderTextColor={colors.placeholder}
        secureTextEntry
        autoCapitalize="none"
        value={password}
        onChangeText={setPassword}
      />

      <Pressable style={[styles.button, loading && { opacity: 0.5 }]} onPress={signIn} disabled={loading}>
        <Text style={styles.buttonText}>Увійти</Text>
      </Pressable>
      <Pressable onPress={signUp} disabled={loading}>
        <Text style={styles.link}>Створити акаунт</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, justifyContent: 'center', padding: 24, gap: 14 },
  title: { color: colors.text, fontSize: 32, fontWeight: '800', textAlign: 'center', marginBottom: 20 },
  input: {
    backgroundColor: colors.surface,
    color: colors.text,
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  button: { backgroundColor: colors.accent, borderRadius: 12, padding: 14, alignItems: 'center' },
  buttonText: { color: colors.onAccent, fontSize: 16, fontWeight: '700' },
  link: { color: colors.textSoft, textAlign: 'center', marginTop: 8, fontSize: 15 },
});