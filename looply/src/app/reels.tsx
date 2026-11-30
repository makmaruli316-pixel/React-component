import { useCallback, useRef, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  Pressable,
  ActivityIndicator,
  RefreshControl,
  StyleSheet,
  useWindowDimensions,
  Alert,
} from 'react-native';
import { useRouter, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import VideoItem, { VideoData } from '../components/VideoItem';
import { supabase } from '../lib/supabase';
import { colors } from '../theme';
import { blockUser, fetchBlockedIds } from '../lib/blocks';

export default function Reels() {
  const router = useRouter();
  const { height } = useWindowDimensions();
  const { startId } = useLocalSearchParams<{ startId?: string }>();

  const [tab, setTab] = useState<'foryou' | 'following'>('foryou');
  const [myId, setMyId] = useState<string | null>(null);
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());
  const [videos, setVideos] = useState<VideoData[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const [screenFocused, setScreenFocused] = useState(true);
  const [blockedIds, setBlockedIds] = useState<Set<string>>(new Set());
  const startIndex = useRef<number | null>(null);

  const loadVideos = useCallback(async () => {
    const { data: auth } = await supabase.auth.getUser();
    const userId = auth.user?.id;

    const { data, error } = await supabase
      .from('videos')
      .select(
        'id, user_id, uri, description, profiles!videos_user_id_fkey(username), likes(count), comments(count)'
      )
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('videos error:', error.message);
      setLoading(false);
      return;
    }

    let likedIds = new Set<string>();
    if (userId) {
      const { data: myLikes } = await supabase
        .from('likes')
        .select('video_id')
        .eq('user_id', userId);
      likedIds = new Set((myLikes ?? []).map((l: any) => l.video_id));

      const { data: follows } = await supabase
        .from('follows')
        .select('following_id')
        .eq('follower_id', userId);
      setFollowingIds(new Set((follows ?? []).map((f: any) => f.following_id)));
      setBlockedIds(await fetchBlockedIds());
    }
    setMyId(userId ?? null);

    setVideos(
      (data ?? []).map((v: any) => ({
        id: v.id,
        userId: v.user_id,
        uri: v.uri,
        author: v.profiles?.username ?? 'user',
        description: v.description ?? '',
        likes: v.likes?.[0]?.count ?? 0,
        comments: v.comments?.[0]?.count ?? 0,
        likedByMe: likedIds.has(v.id),
      }))
    );
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadVideos();
    }, [loadVideos])
  );

  useFocusEffect(
    useCallback(() => {
      setScreenFocused(true);
      return () => setScreenFocused(false);
    }, [])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadVideos();
      setActiveIndex(0);
      setRefreshKey((k) => k + 1);
    } finally {
      setRefreshing(false);
    }
  }, [loadVideos]);

  const toggleFollow = async (targetId: string) => {
    const following = followingIds.has(targetId);

    setFollowingIds((prev) => {
      const next = new Set(prev);
      if (following) next.delete(targetId);
      else next.add(targetId);
      return next;
    });

    const { error } = following
      ? await supabase.from('follows').delete().eq('following_id', targetId).eq('follower_id', myId!)
      : await supabase.from('follows').insert({ following_id: targetId });

    if (error) {
      console.warn('follow error:', error.message);
      setFollowingIds((prev) => {
        const next = new Set(prev);
        if (following) next.add(targetId);
        else next.delete(targetId);
        return next;
      });
    }
  };

  const visibleVideos = videos.filter((v) => !blockedIds.has(v.userId));
  const shownVideos =
    tab === 'following'
    ? visibleVideos.filter((v) => followingIds.has(v.userId))
    : visibleVideos;

  if (startIndex.current === null && !loading && shownVideos.length > 0) {
    startIndex.current = Math.max(shownVideos.findIndex((v) => v.id === startId), 0);
  }

  const confirmBlock = (targetId: string, name: string) => {
  Alert.alert(
    `Заблокувати @${name}?`,
    'Ви більше не бачитимете його відео та коментарі. Розблокувати можна в профілі.',
    [
      { text: 'Скасувати', style: 'cancel' },
      {
        text: 'Заблокувати',
        style: 'destructive',
        onPress: async () => {
          const err = await blockUser(targetId);
          if (err) {
            Alert.alert('Не вдалося заблокувати', err);
            return;
          }
          setBlockedIds((prev) => new Set(prev).add(targetId));
          setFollowingIds((prev) => {
            const next = new Set(prev);
            next.delete(targetId);
            return next;
          });
        },
      },
    ]
  );
};

  const switchTab = (t: 'foryou' | 'following') => {
    if (t === tab) return;
    startIndex.current = 0;
    setTab(t);
    setActiveIndex(0);
  };

  const onViewableItemsChanged = useRef(({ viewableItems }: any) => {
    if (viewableItems.length > 0) setActiveIndex(viewableItems[0].index);
  }).current;

  return (
    <View style={{ flex: 1, backgroundColor: colors.videoBg }}>
      {screenFocused && <StatusBar style="light" />}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.onVideo} size="large" />
        </View>
      ) : shownVideos.length === 0 ? (
        <View style={styles.center}>
          <Text style={{ color: colors.onVideo, textAlign: 'center', paddingHorizontal: 30 }}>
            {tab === 'following'
              ? 'Ви ще ні на кого не підписані. Підпишіться на авторів у вкладці «Рекомендації».'
              : 'Поки немає відео'}
          </Text>
        </View>
      ) : (
        <FlatList
          initialScrollIndex={tab === 'foryou' ? startIndex.current ?? 0 : 0}
          key={tab}
          data={shownVideos}
          extraData={followingIds}
          keyExtractor={(item) => `${item.id}-${refreshKey}`}
          renderItem={({ item, index }) => (
            <VideoItem
              item={item}
              height={height}
              isActive={index === activeIndex}
              shouldLoad={Math.abs(index - activeIndex) <= 1}
              screenFocused={screenFocused}
              isMine={item.userId === myId}
              isFollowing={followingIds.has(item.userId)}
              onToggleFollow={() => toggleFollow(item.userId)}
              onBlock={() => confirmBlock(item.userId, item.author)}
            />
          )}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.onVideo}
              colors={[colors.accent]}
            />
          }
          initialNumToRender={2}
          maxToRenderPerBatch={2}
          windowSize={3}
          removeClippedSubviews
          pagingEnabled
          showsVerticalScrollIndicator={false}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={{ itemVisiblePercentThreshold: 80 }}
          getItemLayout={(_, index) => ({ length: height, offset: height * index, index })}
          style={styles.list}
        />
      )}

      <View style={styles.tabs} pointerEvents="box-none">
        <Pressable onPress={() => switchTab('following')}>
          <Text style={[styles.tabText, tab === 'following' && styles.tabActive]}>Слідкуєте</Text>
        </Pressable>
        <Pressable onPress={() => switchTab('foryou')}>
          <Text style={[styles.tabText, tab === 'foryou' && styles.tabActive]}>Рекомендації</Text>
        </Pressable>
      </View>

      <Pressable
        style={{ position: 'absolute', top: 60, left: 16 }}
        onPress={() => router.push('/profile')}
      >
        <Ionicons name="person-circle-outline" size={34} color={colors.onVideo} />
      </Pressable>

      <Pressable
        style={{ position: 'absolute', top: 60, right: 16 }}
        onPress={() => router.push('/upload')}
      >
        <Ionicons name="add-circle-outline" size={34} color={colors.onVideo} />
      </Pressable>

      <Pressable
        style={{ position: 'absolute', top: 60, left: 16 }}
        onPress={() => router.back()}
        hitSlop={12}
      >
      <Ionicons name="chevron-back" size={34} color={colors.onVideo} />
    </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { backgroundColor: colors.videoBg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tabs: {
    position: 'absolute',
    top: 62,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 24,
  },
  tabText: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 17,
    fontWeight: '700',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowRadius: 4,
  },
  tabActive: { color: colors.onVideo },
});