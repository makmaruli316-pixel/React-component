import { useCallback, useEffect, useState } from 'react';
import { View, Text, Image, Pressable, Alert, ActivityIndicator, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Avatar from '../../components/Avatar';
import { supabase } from '../../lib/supabase';
import { storyPathFromUri } from '../../lib/stories';
import { colors } from '../../theme';

type Story = { id: string; url: string };

const DURATION = 5000;

export default function StoryViewer() {
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [stories, setStories] = useState<Story[]>([]);
  const [index, setIndex] = useState(0);
  const [author, setAuthor] = useState({ name: '', avatar: null as string | null });
  const [isMine, setIsMine] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      setIsMine(auth.user?.id === userId);

      const [storiesRes, profileRes] = await Promise.all([
        supabase
          .from('stories')
          .select('id, media_url')
          .eq('user_id', userId)
          .gt('expires_at', new Date().toISOString())
          .order('created_at', { ascending: true }),
        supabase.from('profiles').select('username, avatar_uri').eq('id', userId).maybeSingle(),
      ]);

      setStories((storiesRes.data ?? []).map((s: any) => ({ id: s.id, url: s.media_url })));
      setAuthor({
        name: profileRes.data?.username ?? '',
        avatar: profileRes.data?.avatar_uri ?? null,
      });
      setLoading(false);
    })();
  }, [userId]);

  const next = useCallback(() => {
    if (index < stories.length - 1) setIndex(index + 1);
    else router.back();
  }, [index, stories.length, router]);

  const prev = () => setIndex((i) => Math.max(0, i - 1));

  // Автоперехід
  useEffect(() => {
    if (loading || stories.length === 0) return;
    const t = setTimeout(next, DURATION);
    return () => clearTimeout(t);
  }, [index, loading, stories.length, next]);

  const remove = () => {
    const story = stories[index];
    if (!story) return;
    Alert.alert('Видалити історію?', undefined, [
      { text: 'Скасувати', style: 'cancel' },
      {
        text: 'Видалити',
        style: 'destructive',
        onPress: async () => {
          const { data, error } = await supabase.from('stories').delete().eq('id', story.id).select('id');
          if (error || !data?.length) {
            Alert.alert('Не вдалося видалити', error?.message ?? 'Немає прав.');
            return;
          }
          const path = storyPathFromUri(story.url);
          if (path) await supabase.storage.from('profile-media').remove([path]);

          const rest = stories.filter((s) => s.id !== story.id);
          if (rest.length === 0) router.back();
          else {
            setStories(rest);
            setIndex(Math.min(index, rest.length - 1));
          }
        },
      },
    ]);
  };

  const current = stories[index];

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.onVideo} size="large" />
        </View>
      ) : !current ? (
        <View style={styles.center}>
          <Text style={{ color: 'rgba(255,255,255,0.6)' }}>Історія вже недоступна</Text>
        </View>
      ) : (
        <>
          <Image source={{ uri: current.url }} style={StyleSheet.absoluteFill} resizeMode="contain" />
          <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
            <View style={styles.tapRow}>
              <Pressable style={{ flex: 1 }} onPress={prev} />
              <Pressable style={{ flex: 2 }} onPress={next} />
            </View>
          </View>
        </>
      )}

      <View style={[styles.top, { top: insets.top + 8 }]} pointerEvents="box-none">
        <View style={styles.bars}>
          {stories.map((s, i) => (
            <View key={s.id} style={[styles.bar, i <= index && styles.barActive]} />
          ))}
        </View>
        <View style={styles.header}>
          <Avatar uri={author.avatar} name={author.name} size={34} />
          <Text style={styles.name}>@{author.name}</Text>
          <View style={{ flex: 1 }} />
          {isMine && !!current && (
            <Pressable onPress={remove} hitSlop={12}>
              <Ionicons name="trash-outline" size={24} color={colors.onVideo} />
            </Pressable>
          )}
          <Pressable onPress={() => router.back()} hitSlop={12}>
            <Ionicons name="close" size={30} color={colors.onVideo} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.videoBg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tapRow: { flex: 1, flexDirection: 'row' },
  top: { position: 'absolute', left: 12, right: 12, gap: 10 },
  bars: { flexDirection: 'row', gap: 4 },
  bar: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.3)' },
  barActive: { backgroundColor: colors.onVideo },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { color: colors.onVideo, fontWeight: '700', fontSize: 15 },
});