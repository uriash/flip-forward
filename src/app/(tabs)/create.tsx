import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FlipCard } from '@/components/flip-card';
import { SideView, textSize } from '@/components/side-view';
import { toast } from '@/components/toast';
import { Button, IconButton } from '@/components/ui';
import { createCard, type Draft } from '@/lib/api';
import { useSession } from '@/lib/session';
import { c, CARD_COLORS } from '@/theme';

const FRONT: Draft = { kind: 'text', body: '', color: '#FFFFFF', bg: '#2F5BEA' };
const BACK: Draft = { kind: 'text', body: '', color: '#111113', bg: '#FFB224' };
const MAX_BYTES = 50 * 1024 * 1024; // matches the storage bucket limit
const isEmpty = (d: Draft) => (d.kind === 'text' ? !d.body?.trim() : !d.file);

export default function CreateScreen() {
  const session = useSession();
  const [front, setFront] = useState(FRONT);
  const [back, setBack] = useState(BACK);
  const [showBack, setShowBack] = useState(false);
  const [forwards, setForwards] = useState(3);
  const [busy, setBusy] = useState(false);
  const draft = showBack ? back : front;
  const setDraft = (change: Partial<Draft>) => (showBack ? setBack : setFront)({ ...draft, ...change });

  const pick = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'], quality: 0.8,
        // Ask iOS for JPEG and H.264: HEIC and HEVC don't show on many Android phones and browsers.
        preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
        videoExportPreset: ImagePicker.VideoExportPreset.H264_1280x720,
      });
      const asset = result.assets?.[0];
      if (!asset) return;
      if ((asset.fileSize ?? 0) > MAX_BYTES) return toast('That file is over 50 MB. Choose a smaller one.');
      const kind = asset.type === 'video' ? 'video' : 'image';
      setDraft({ kind, file: { uri: asset.uri, mimeType: asset.mimeType ?? (kind === 'video' ? 'video/mp4' : 'image/jpeg') } });
    } catch (e) {
      toast(e);
    }
  };

  const publish = async () => {
    Keyboard.dismiss();
    if (isEmpty(front)) { setShowBack(false); return toast('The front is empty.'); }
    if (isEmpty(back)) { setShowBack(true); return toast('Now add something to the back.'); }
    setBusy(true);
    try {
      const id = await createCard(session!.user.id, front, back, forwards);
      setFront(FRONT);
      setBack(BACK);
      setShowBack(false);
      router.push({ pathname: '/card/[id]', params: { id } });
    } catch (e) {
      toast(e);
    } finally {
      setBusy(false);
    }
  };

  const face = (d: Draft, isBack: boolean) => d.kind === 'text' ? (
    <View style={[s.textFace, { backgroundColor: d.bg! }]}>
      <TextInput multiline maxLength={500} value={d.body ?? ''} onChangeText={(body) => setDraft({ body })}
        editable={isBack === showBack} aria-label={isBack ? 'Back text' : 'Front text'}
        placeholder={isBack ? 'The hidden side' : 'What everyone sees'} placeholderTextColor={d.color + '99'}
        style={[s.input, { color: d.color!, fontSize: textSize(d.body?.length ?? 0) }]} />
    </View>
  ) : (
    <SideView side={{ kind: d.kind, uri: d.file?.uri, body: null, color: null, bg: null, media_path: null }} playing={isBack === showBack} />
  );

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={s.segment} role="tablist">
          {[false, true].map((value) => (
            <Pressable key={String(value)} role="tab" aria-selected={showBack === value} onPress={() => setShowBack(value)}
              style={[s.segmentItem, showBack === value && { backgroundColor: c.line }]}>
              {value && <Ionicons name="lock-closed" size={14} color={c.muted} />}
              <Text style={s.segmentText}>{value ? 'Back' : 'Front'}</Text>
            </Pressable>
          ))}
        </View>

        <View style={{ flex: 1, minHeight: 160, marginHorizontal: 12 }}>
          <FlipCard showBack={showBack} front={face(front, false)} back={face(back, true)} />
        </View>

        <View style={s.tools}>
          {draft.kind === 'text' ? (
            <>
              <Swatches label="Background" value={draft.bg!} onChange={(bg) => setDraft({ bg })} />
              <Swatches label="Text" value={draft.color!} onChange={(color) => setDraft({ color })} />
              <Button kind="quiet" icon="image-outline" label="Use a photo or video" onPress={pick} />
            </>
          ) : (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><Button kind="quiet" label="Replace" onPress={pick} /></View>
              <View style={{ flex: 1 }}><Button kind="quiet" label="Use text" onPress={() => setDraft({ kind: 'text', file: undefined })} /></View>
            </View>
          )}
          <View style={s.stepper}>
            <View style={{ flex: 1 }}>
              <Text style={s.stepperTitle}>Forwards to unlock</Text>
              <Text style={s.stepperText}>{forwards === 0 ? 'Anyone can flip it right away'
                : `${forwards} ${forwards === 1 ? 'person has' : 'people have'} to open their link`}</Text>
            </View>
            <IconButton icon="remove-circle-outline" size={30} label="Fewer forwards" onPress={() => setForwards(Math.max(0, forwards - 1))} />
            <Text style={s.stepperValue}>{forwards}</Text>
            <IconButton icon="add-circle-outline" size={30} label="More forwards" onPress={() => setForwards(Math.min(100, forwards + 1))} />
          </View>
          <Button label={busy ? 'Publishing' : 'Publish'} busy={busy} onPress={publish} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Swatches({ label, value, onChange }: { label: string; value: string; onChange: (color: string) => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Text style={s.swatchLabel}>{label}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ gap: 8, padding: 3 }}>
        {CARD_COLORS.map((color) => (
          <Pressable key={color} role="button" aria-label={`${label} ${color}`} aria-selected={value === color} hitSlop={5}
            onPress={() => onChange(color)} style={[s.swatch, { backgroundColor: color }, value === color && s.swatchOn]} />
        ))}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  segment: { flexDirection: 'row', alignSelf: 'center', backgroundColor: c.surface, borderRadius: 12, padding: 3, marginVertical: 8 },
  segmentItem: { flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', width: 110, height: 38, borderRadius: 10 },
  segmentText: { color: c.text, fontSize: 15, fontWeight: '700' },
  textFace: { flex: 1, padding: 28, justifyContent: 'center' },
  input: { fontWeight: '700', textAlign: 'center', maxHeight: '100%', ...Platform.select({ web: { outlineStyle: 'none', fieldSizing: 'content' } as object }) },
  tools: { padding: 12, gap: 10 },
  swatchLabel: { color: c.muted, fontSize: 14, width: 92, flexShrink: 0 },
  swatch: { width: 30, height: 30, borderRadius: 15, borderWidth: 1, borderColor: c.line },
  swatchOn: { outlineWidth: 2, outlineColor: c.accent, outlineOffset: 1, outlineStyle: 'solid' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stepperTitle: { color: c.text, fontSize: 16, fontWeight: '700' },
  stepperText: { color: c.muted, fontSize: 14, marginTop: 2 },
  stepperValue: { color: c.text, fontSize: 20, fontWeight: '800', minWidth: 34, textAlign: 'center', fontVariant: ['tabular-nums'] },
});
