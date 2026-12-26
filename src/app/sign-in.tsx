import { KeyboardAvoidingView, Platform, ScrollView, Text } from 'react-native';
import { AuthForm } from '@/components/auth-form';
import { c } from '@/theme';

export default function SignInScreen() {
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24, gap: 12 }} keyboardShouldPersistTaps="handled">
        <Text style={{ color: c.text, fontSize: 40, fontWeight: '800' }}>Flip Forward</Text>
        <Text style={{ color: c.muted, fontSize: 17, lineHeight: 24, marginBottom: 16 }}>
          Every card has a hidden side. Forward it to flip it.
        </Text>
        <AuthForm />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
