import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { c } from '@/theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Button({ label, icon, onPress, kind = 'primary', busy, disabled }: {
  label: string; icon?: IconName; onPress: () => void; kind?: 'primary' | 'quiet'; busy?: boolean; disabled?: boolean;
}) {
  const color = kind === 'primary' ? c.onAccent : c.text;
  return (
    <Pressable role="button" aria-label={label} onPress={onPress} disabled={busy || disabled} aria-disabled={busy || disabled}
      style={({ pressed }) => [s.button, kind === 'quiet' && s.quiet, (pressed || disabled) && { opacity: 0.5 }]}>
      {busy ? <ActivityIndicator color={color} /> : (
        <>
          {icon && <Ionicons name={icon} size={19} color={color} />}
          <Text style={[s.buttonText, { color }]}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

export function IconButton({ icon, label, onPress, color = c.text, size = 24 }: {
  icon: IconName; label: string; onPress: () => void; color?: string; size?: number;
}) {
  return (
    <Pressable role="button" aria-label={label} onPress={onPress} hitSlop={6}
      style={({ pressed }) => [s.iconButton, pressed && { opacity: 0.5 }]}>
      <Ionicons name={icon} size={size} color={color} />
    </Pressable>
  );
}

/** Full-area state: loading, empty or failed. */
export function Notice({ title, text, action, onAction, loading }: {
  title?: string; text?: string; action?: string; onAction?: () => void; loading?: boolean;
}) {
  return (
    <View style={s.notice}>
      {loading ? <ActivityIndicator color={c.muted} /> : (
        <>
          {title && <Text style={s.noticeTitle}>{title}</Text>}
          {text && <Text style={s.noticeText}>{text}</Text>}
          {action && onAction && <Button kind="quiet" label={action} onPress={onAction} />}
        </>
      )}
    </View>
  );
}

export type MenuItem = { label: string; danger?: boolean; onPress: () => void };

/** Bottom menu that also works on web, where Alert and ActionSheet don't. */
export function Menu({ title, items, onClose }: { title?: string; items: MenuItem[] | null; onClose: () => void }) {
  const { bottom } = useSafeAreaInsets();
  return (
    <Modal visible={!!items} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose} aria-label="Close menu" />
      <View style={[s.menu, { paddingBottom: bottom + 12 }]}>
        {title && <Text style={s.menuTitle}>{title}</Text>}
        {[...(items ?? []), { label: 'Cancel', onPress: () => {} } as MenuItem].map((item) => (
          <Pressable key={item.label} role="button" onPress={() => { onClose(); item.onPress(); }}
            style={({ pressed }) => [s.menuItem, pressed && { backgroundColor: c.line }]}>
            <Text style={[s.menuText, item.danger && { color: c.danger }]}>{item.label}</Text>
          </Pressable>
        ))}
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  button: { minHeight: 50, borderRadius: 14, paddingHorizontal: 20, backgroundColor: c.accent,
    flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  quiet: { backgroundColor: c.surface },
  buttonText: { fontSize: 16, fontWeight: '700' },
  iconButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  notice: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 },
  noticeTitle: { color: c.text, fontSize: 20, fontWeight: '700', textAlign: 'center' },
  noticeText: { color: c.muted, fontSize: 16, lineHeight: 22, textAlign: 'center', maxWidth: 320, marginBottom: 8 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' },
  menu: { backgroundColor: c.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 12,
    width: '100%', maxWidth: 520, alignSelf: 'center' },
  menuTitle: { color: c.muted, fontSize: 14, padding: 12 },
  menuItem: { minHeight: 50, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 10 },
  menuText: { color: c.text, fontSize: 17 },
});
