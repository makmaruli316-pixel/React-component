import { useCallback, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  Pressable,
  Image,
  ActivityIndicator,
  RefreshControl,
  Alert,
  StyleSheet,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Avatar from '../components/Avatar';
import { supabase } from '../lib/supabase';
import { fetchBlockedIds } from '../lib/blocks';
import { fetchStoryGroups, addStory, StoryGroup } from '../lib/stories';
import { colors } from '../theme';

type Card = {
  id: string;
  userId: string;
  author: string;
  avatar: string | null;
  description: string;
  thumbnail: string | null;
  likes: number;
  comments: number;
};

export default function Home() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [cards, setCards] = useState<Card[]>([]);
  const [groups, setGroups] = useState<StoryGroup[]>([]);
  const [myId, setMyId] = useState<string | null>(null);
  const [myAvatar, setMyAvatar] = useState<string | null>(null);
  const [myName, setMyName] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [addingStory, setAddingStory] = useState(false);

  const load = useCallback(async () => {
    const { data: auth } = await supabase.auth.getUser();
    const me = auth.user?.id ?? null;
    setMyId(me);

    const [videosRes, storyGroups, blocked, meRes] = await Promise.all([
      supabase
        .from('videos')
        .select(
          'id, user_id, description, thumbnail_uri, profiles!videos_user_id_fkey(username, avatar_uri), likes(count), comments(count)'
        )
        .order('created_at', { ascending: false }),
      fetchStoryGroups(),
      fetchBlockedIds(),
      me
        ? supabase.from('profiles').select('username, avatar_uri').eq('id', me).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    if (videosRes.error) console.warn('home videos error:', videosRes.error.message);

    setMyAvatar(meRes.data?.avatar_uri ?? null);
    setMyName(meRes.data?.username ?? '');
    setGroups(storyGroups.filter((g) => !blocked.has(g.userId)));
    setCards(
      ((videosRes.data ?? []) as any[])
        .filter((v) => !blocked.has(v.user_id))
        .map((v) => ({
          id: v.id,
          userId: v.user_id,
          author: v.profiles?.username ?? 'user',
          avatar: v.profiles?.avatar_uri ?? null,
          description: v.description ?? '',
          thumbnail: v.thumbnail_uri ?? null,
          likes: v.likes?.[0]?.count ?? 0,
          comments: v.comments?.[0]?.count ?? 0,
        }))
    );
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const onAddStory = async () => {
    if (addingStory) return;
    setAddingStory(true);
    const res = await addStory();
    setAddingStory(false);
    if (res.error) Alert.alert('Не вдалося додати історію', res.error);
    else if (res.added) load();
  };

  const myGroup = groups.find((g) => g.userId === myId);
  const otherGroups = groups.filter((g) => g.userId !== myId);

  const header = (
    <View>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.push('/profile')} hitSlop={8}>
          <Avatar uri={myAvatar} name={myName} size={44} />
        </Pressable>
        <Text style={styles.logo}>Looply</Text>
        <Pressable style={styles.roundButton} onPress={() => router.push('/upload')} hitSlop={8}>
          <Ionicons name="add" size={26} color={colors.text} />
        </Pressable>
      </View>

      <View style={styles.storiesSection}>
        <Text style={styles.sectionTitle}>Історії</Text>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={otherGroups}
          keyExtractor={(g) => g.userId}
          contentContainerStyle={{ gap: 14, paddingTop: 12 }}
          ListHeaderComponent={
            <Pressable
              style={styles.storyItem}
              onPress={() =>
                myGroup ? router.push({ pathname: '/story/[userId]', params: { userId: myGroup.userId } }) : onAddStory()
              }
            >
              <View style={[styles.storyRing, !myGroup && styles.addRing]}>
                <Avatar uri={myAvatar} name={myName} size={58} />
                <Pressable style={styles.plusBadge} onPress={onAddStory} hitSlop={8}>
                  {addingStory ? (
                    <ActivityIndicator size="small" color={colors.onAccent} />
                  ) : (
                    <Ionicons name="add" size={14} color={colors.onAccent} />
                  )}
                </Pressable>
              </View>
              <Text style={styles.storyName} numberOfLines={1}>
                Ваша
              </Text>
            </Pressable>
          }
          renderItem={({ item }) => (
            <Pressable
              style={styles.storyItem}
              onPress={() =>
                router.push({ pathname: '/story/[userId]', params: { userId: item.userId } })
              }
            >
              <View style={styles.storyRing}>
                <Avatar uri={item.avatar} name={item.username} size={58} />
              </View>
              <Text style={styles.storyName} numberOfLines={1}>
                {item.username}
              </Text>
            </Pressable>
          )}
        />
      </View>

      <Text style={[styles.sectionTitle, { marginTop: 20, marginBottom: 12 }]}>Для вас</Text>
    </View>
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.textMuted} size="large" />
        </View>
      ) : (
        <FlatList
          data={cards}
          keyExtractor={(c) => c.id}
          ListHeaderComponent={header}
          ListEmptyComponent={<Text style={styles.empty}>Поки немає відео</Text>}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.textMuted}
              colors={[colors.accent]}
            />
          }
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 24, gap: 16 }}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <Pressable
              style={styles.card}
              onPress={() => router.push({ pathname: '/reels', params: { startId: item.id } })}
            >
              <View style={styles.preview}>
                {item.thumbnail ? (
                  <Image source={{ uri: item.thumbnail }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                ) : null}
                <View style={styles.playOverlay}>
                  <Ionicons name="play" size={26} color={colors.onVideo} />
                </View>
              </View>

              <View style={styles.cardHeader}>
                <Avatar uri={item.avatar} name={item.author} size={38} />
                <Text style={styles.author}>@{item.author}</Text>
              </View>

              <View style={styles.cardFooter}>
                <View style={styles.metricsRow}>
                  <View style={styles.metric}>
                    <Ionicons name="heart-outline" size={20} color={colors.text} />
                    <Text style={styles.metricText}>{item.likes}</Text>
                  </View>
                  <View style={styles.metric}>
                    <Ionicons name="chatbubble-outline" size={19} color={colors.text} />
                    <Text style={styles.metricText}>{item.comments}</Text>
                  </View>
                </View>
                {!!item.description && (
                  <Text style={styles.description} numberOfLines={2}>
                    {item.description}
                  </Text>
                )}
              </View>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { color: colors.textMuted, textAlign: 'center', marginTop: 40 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  logo: { fontSize: 20, fontWeight: '800', color: colors.text },
  roundButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storiesSection: { marginTop: 8 },
  sectionTitle: { fontSize: 20, fontWeight: '800', color: colors.text },
  storyItem: { alignItems: 'center', width: 72 },
  storyRing: {
    width: 70,
    height: 70,
    borderRadius: 35,
    borderWidth: 2,
    borderColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addRing: { borderStyle: 'dashed', borderColor: colors.inactive },
  plusBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.accent,
    borderWidth: 2,
    borderColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyName: { fontSize: 12, color: colors.text, marginTop: 6, maxWidth: 70 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  preview: {
    height: 320,
    backgroundColor: colors.videoBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playOverlay: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 3,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, paddingBottom: 4 },
  author: { fontSize: 15, fontWeight: '700', color: colors.text },
  cardFooter: { paddingHorizontal: 12, paddingBottom: 14, paddingTop: 4, gap: 8 },
  metricsRow: { flexDirection: 'row', gap: 18 },
  metric: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metricText: { fontSize: 13, fontWeight: '600', color: colors.text },
  description: { fontSize: 14, color: colors.textSoft, lineHeight: 19 },
});