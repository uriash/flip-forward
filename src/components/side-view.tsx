import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { Side } from '@/lib/api';
import { c } from '@/theme';

export const textSize = (length: number) => (length < 40 ? 40 : length < 120 ? 30 : length < 260 ? 23 : 18);

/** One face of a card. `small` is the profile grid, where videos don't load. */
export function SideView({ side, playing = false, muted = true, small = false }: {
  side: Pick<Side, 'kind' | 'body' | 'color' | 'bg' | 'uri' | 'media_path'>; playing?: boolean; muted?: boolean; small?: boolean;
}) {
  if (side.kind === 'text') {
    const body = side.body ?? '';
    const fontSize = small ? 13 : textSize(body.length);
    return (
      <View style={[s.fill, s.text, { backgroundColor: side.bg ?? c.surface, padding: small ? 8 : 28 }]}>
        <Text numberOfLines={small ? 6 : undefined}
          style={{ color: side.color ?? c.text, fontSize, lineHeight: fontSize * 1.25, fontWeight: '700', textAlign: 'center' }}>
          {body}
        </Text>
      </View>
    );
  }
  if (!side.uri) {
    return <View style={[s.fill, s.text]}><Text style={{ color: c.muted }}>{small ? '' : 'Could not load this file'}</Text></View>;
  }
  if (side.kind === 'image') {
    return <Image style={s.fill} contentFit="cover" transition={150} accessibilityLabel="Card photo"
      source={{ uri: side.uri, cacheKey: side.media_path ?? undefined }} />;
  }
  if (small) return <View style={[s.fill, s.text]}><Text style={{ color: c.muted, fontSize: 13 }}>Video</Text></View>;
  return <Video uri={side.uri} playing={playing} muted={muted} />;
}

function Video({ uri, playing, muted }: { uri: string; playing: boolean; muted: boolean }) {
  const player = useVideoPlayer(uri, (p) => { p.loop = true; });
  useEffect(() => { player.muted = muted; }, [player, muted]);
  useEffect(() => {
    if (playing) player.play();
    else player.pause();
  }, [player, playing]);
  return <VideoView style={s.fill} player={player} contentFit="cover" nativeControls={false} />;
}

const s = StyleSheet.create({
  fill: { flex: 1, width: '100%', backgroundColor: c.surface },
  text: { alignItems: 'center', justifyContent: 'center' },
});
