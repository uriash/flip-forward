import { usePathname } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { publicUrl, usernameAvailable } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { c } from '@/theme';
import { Button } from './ui';

export function AuthForm() {
  const pathname = usePathname();
  const [signUp, setSignUp] = useState(true);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setMessage('');
    if (signUp && !/^[a-z0-9_]{3,20}$/.test(username)) {
      return setMessage('Usernames are 3 to 20 letters, numbers or underscores.');
    }
    if (!email.includes('@')) return setMessage('Enter your email address.');
    if (password.length < 8) return setMessage('Passwords have at least 8 characters.');
    setBusy(true);
    try {
      if (!signUp) {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        return;
      }
      if (!(await usernameAvailable(username))) throw new Error('That username is taken.');
      // Confirming by email leads back to this same page, so a forwarded card still counts.
      const { data, error } = await supabase.auth.signUp({ email: email.trim(), password,
        options: { data: { username }, emailRedirectTo: publicUrl(pathname.startsWith('/f/') ? pathname : '/') } });
      if (error) throw error;
      if (!data.session) {
        setSignUp(false);
        setMessage('Check your email to confirm your account, then sign in.');
      }
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 10 }}>
      {signUp && <TextInput style={s.input} placeholder="Username" placeholderTextColor={c.muted} aria-label="Username"
        value={username} onChangeText={(t) => setUsername(t.toLowerCase().trim())}
        autoCapitalize="none" autoCorrect={false} autoComplete="username-new" maxLength={20} />}
      <TextInput style={s.input} placeholder="Email" placeholderTextColor={c.muted} aria-label="Email"
        value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" />
      <TextInput style={s.input} placeholder="Password" placeholderTextColor={c.muted} aria-label="Password"
        value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none"
        autoComplete={signUp ? 'new-password' : 'current-password'} onSubmitEditing={submit} />
      {!!message && <Text style={s.message} role="alert">{message}</Text>}
      <Button label={signUp ? 'Create account' : 'Sign in'} busy={busy} onPress={submit} />
      <Pressable role="button" style={s.switch} onPress={() => { setSignUp(!signUp); setMessage(''); }}>
        <Text style={{ color: c.muted, fontSize: 15 }}>
          {signUp ? 'Already have an account? ' : 'New here? '}
          <Text style={{ color: c.text, fontWeight: '700' }}>{signUp ? 'Sign in' : 'Create account'}</Text>
        </Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  input: { backgroundColor: c.surface, color: c.text, borderRadius: 14, paddingHorizontal: 16, height: 50, fontSize: 16 },
  message: { color: c.accent, fontSize: 15, lineHeight: 20, paddingHorizontal: 4 },
  switch: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
