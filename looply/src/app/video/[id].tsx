import { useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { colors } from '../../theme';
import { View, Text, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../../lib/supabase';

type VideoInfo = { uri: string; description: string; author: string; likes: number };

export default function VideoViewer() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [video, setVideo] = useState<VideoInfo | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase
        .from('videos')
        .select('uri, description, profiles!videos_user_id_fkey(username), likes(count)')
        .eq('id', id)
        .maybeSingle();

      if (error || !data) {
        if (error) console.warn('viewer error:', error.message);
        setNotFound(true);
        return;
      }
      const v: any = data;
      setVideo({
        uri: v.uri,
        description: v.description ?? '',
        author: v.profiles?.username ?? 'user',
        likes: v.likes?.[0]?.count ?? 0,
      });
    })();
  }, [id]);

  const player = useVideoPlayer(video?.uri ?? null, (p) => {
    p.loop = true;
  });

  useEffect(() => {
    if (video && !paused) player.play();
    else player.pause();
  }, [video, paused, player]);

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      {video ? (
        <>
          <VideoView
            player={player}
            style={StyleSheet.absoluteFill}
            contentFit="contain"
            nativeControls={false}
          />
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setPaused((p) => !p)} />

          {paused && (
            <View style={styles.center} pointerEvents="none">
              <Ionicons name="play" size={80} color="rgba(255,255,255,0.8)" />
            </View>
          )}

          <View style={[styles.info, { bottom: insets.bottom + 30 }]} pointerEvents="none">
            <Text style={styles.author}>@{video.author}</Text>
            <Text style={styles.description}>{video.description}</Text>
            <View style={styles.likes}>
              <Ionicons name="heart" size={16} color={colors.accent} />
              <Text style={styles.likesText}>{video.likes}</Text>
            </View>
          </View>
        </>
      ) : notFound ? (
        <View style={styles.center}>
          <Text style={{ color: 'rgba(255,255,255,0.6)' }}>Відео не знайдено</Text>
        </View>
      ) : (
        <View style={styles.center}>
          <ActivityIndicator color={colors.onVideo} size="large" />
        </View>
      )}

      <Pressable
        style={[styles.close, { top: insets.top + 10 }]}
        onPress={() => router.back()}
        hitSlop={12}
      >
        <Ionicons name="close" size={30} color={colors.onVideo} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.videoBg },
  center: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  close: { position: 'absolute', left: 16 },
  info: { position: 'absolute', left: 16, right: 16, gap: 6 },
  author: { color: colors.onVideo, fontSize: 17, fontWeight: '700', textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 4, },
  description: { color: colors.onVideo, fontSize: 15, textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 4, },
  likes: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  likesText: { color: colors.onVideo, fontSize: 14, fontWeight: '600', textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 4, },
});