import { useCallback, useEffect, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { colors } from '../theme'
import * as Haptics from 'expo-haptics';
import { useEvent } from 'expo';
import { useRouter, useFocusEffect } from 'expo-router';
import {
  View,
  Text,
  FlatList,
  Pressable,
  Animated,
  ActivityIndicator,
  RefreshControl,
  Share,
  Platform,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import CommentsSheet, { Comment } from '../components/CommentsSheet';
import { supabase } from '../lib/supabase';

type VideoData = {
  id: string;
  userId: string;
  uri: string;
  author: string;
  description: string;
  likes: number;
  comments: number;
  likedByMe: boolean;
};

function formatCount(n: number) {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K';
  return String(n);
}

function VideoItem({
  item,
  isActive,
  screenFocused,
  height,
  isMine,
  isFollowing,
  onToggleFollow,
  shouldLoad,
}: {
  item: VideoData;
  isActive: boolean;
  screenFocused: boolean;
  height: number;
  isMine: boolean;
  isFollowing: boolean;
  shouldLoad: boolean
  onToggleFollow: () => void;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [liked, setLiked] = useState(item.likedByMe);
  const [likesCount, setLikesCount] = useState(item.likes);
  const [paused, setPaused] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentsCount, setCommentsCount] = useState(item.comments);

  const lastTap = useRef(0);
  const tapTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);


  useEffect(() => {
  return () => {
      if (tapTimeout.current) clearTimeout(tapTimeout.current);
    };
  }, []);


  const heartScale = useRef(new Animated.Value(0)).current;

  const player = useVideoPlayer(shouldLoad ? item.uri : null, (p) => {
  p.loop = true;
  });

  const { status } = useEvent(player, 'statusChange', { status: player.status });
  const isLoading = isActive && shouldLoad && status === 'loading';

useEffect(() => {
  if (isActive && !paused && !commentsOpen && screenFocused) player.play();
  else player.pause();
  if (!isActive) player.currentTime = 0;
}, [isActive, paused, commentsOpen, screenFocused, player]);

  useEffect(() => {
    if (!isActive) setPaused(false);
  }, [isActive]);

  const setLike = async (value: boolean) => {
    if (value === liked) return;
    if (value) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLiked(value);
    setLikesCount((c) => c + (value ? 1 : -1));

    const { error } = value
      ? await supabase.from('likes').insert({ video_id: item.id })
      : await supabase.from('likes').delete().eq('video_id', item.id);

    if (error) {
      setLiked(!value);
      setLikesCount((c) => c + (value ? -1 : 1));
      console.warn('like error:', error.message);
    }
  };

  const showHeart = () => {
    heartScale.setValue(0);
    Animated.sequence([
      Animated.spring(heartScale, { toValue: 1, useNativeDriver: true }),
      Animated.timing(heartScale, { toValue: 0, duration: 200, delay: 300, useNativeDriver: true }),
    ]).start();
  };

  const handleTap = () => {
    const now = Date.now();
    if (now - lastTap.current < 300) {
      if (tapTimeout.current) clearTimeout(tapTimeout.current);
      setLike(true);
      showHeart();
      lastTap.current = 0;
    } else {
      lastTap.current = now;
      if (tapTimeout.current) clearTimeout(tapTimeout.current);
      tapTimeout.current = setTimeout(() => setPaused((p) => !p), 300);
    }
  };

  const openComments = async () => {
    setCommentsOpen(true);
    const { data, error } = await supabase
      .from('comments')
      .select('id, text, profiles!comments_user_id_fkey(username)')
      .eq('video_id', item.id)
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('comments error:', error.message);
      return;
    }
    const list: Comment[] = (data ?? []).map((c: any) => ({
      id: c.id,
      text: c.text,
      author: c.profiles?.username ?? 'user',
    }));
    setComments(list);
    setCommentsCount(list.length);
  };

  const addComment = async (text: string) => {
    const { data, error } = await supabase
      .from('comments')
      .insert({ video_id: item.id, text })
      .select('id, text, profiles!comments_user_id_fkey(username)')
      .single();

    if (error || !data) {
      console.warn('add comment error:', error?.message);
      return;
    }
    const c: any = data;
    setComments((prev) => [
      { id: c.id, text: c.text, author: c.profiles?.username ?? 'me' },
      ...prev,
    ]);
    setCommentsCount((n) => n + 1);
  };

  const shareVideo = async () => {
  try {
    const text = item.description
      ? `@${item.author}: ${item.description}`
      : `Відео від @${item.author}`;

    await Share.share(
      Platform.OS === 'ios'
        ? { message: text, url: item.uri }
        : { message: `${text}\n${item.uri}` }
    );
  } catch (e: any) {
    console.warn('share error:', e?.message);
  }
};

  return (
    <View style={{ height }}>
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit="contain"
        nativeControls={false}
      />

      <Pressable style={StyleSheet.absoluteFill} onPress={handleTap} />

      {paused && (
        <View style={styles.centerIcon} pointerEvents="none">
          <Ionicons name="play" size={80} color="rgba(255,255,255,0.8)" />
        </View>
      )}

      {isLoading && (
        <View style={styles.centerIcon} pointerEvents="none">
          <ActivityIndicator color={colors.onVideo} size="large" />
        </View>
      )}

      <Animated.View
        pointerEvents="none"
        style={[styles.centerIcon, { transform: [{ scale: heartScale }], opacity: heartScale }]}
      >
        <Ionicons name="heart" size={110} color={colors.accent} />
      </Animated.View>

      <View style={[styles.actions, { bottom: insets.bottom + 40 }]}>
        <Pressable style={styles.actionButton} onPress={() => setLike(!liked)}>
          <Ionicons
            name={liked ? 'heart' : 'heart-outline'}
            size={38}
            color={liked ? colors.accent : colors.onVideo}
          />
          <Text style={styles.actionText}>{formatCount(likesCount)}</Text>
        </Pressable>

        <Pressable style={styles.actionButton} onPress={openComments}>
          <Ionicons name="chatbubble-outline" size={34} color={colors.onVideo} />
          <Text style={styles.actionText}>{formatCount(commentsCount)}</Text>
        </Pressable>

        <Pressable style={styles.actionButton} onPress={shareVideo}>
            <Ionicons name="arrow-redo-outline" size={34} color={colors.onVideo} />
            <Text style={styles.actionText}>Поділ.</Text>
        </Pressable>
      </View>

      <View style={[styles.info, { bottom: insets.bottom + 30 }]} pointerEvents="box-none">
        <View style={styles.authorRow}>
          <Pressable
            hitSlop={8}
            onPress={() =>
              router.push(
                isMine
                ? '/profile'
                : { pathname: '/user/[id]', params: { id: item.userId } }
              )
            }
            >
              <Text style={styles.author}>@{item.author}</Text>
            </Pressable>
          {!isMine && (
            <Pressable
              onPress={onToggleFollow}
              hitSlop={8}
              style={[styles.followButton, isFollowing && styles.followingButton]}
            >
              <Text style={styles.followText}>{isFollowing ? 'Ви підписані' : 'Підписатися'}</Text>
            </Pressable>
          )}
        </View>
        <Text style={styles.description} pointerEvents="none">{item.description}</Text>
      </View>

      <CommentsSheet
        visible={commentsOpen}
        comments={comments}
        onClose={() => setCommentsOpen(false)}
        onAdd={addComment}
      />
    </View>
  );
}

export default function Feed() {
  const [tab, setTab] = useState<'foryou' | 'following'>('foryou');
  const [myId, setMyId] = useState<string | null>(null);
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());
  const [refreshing, setRefreshing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const router = useRouter();
  const { height } = useWindowDimensions();
  const [videos, setVideos] = useState<VideoData[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);

  const loadVideos = useCallback(async () => {
    const { data: auth } = await supabase.auth.getUser();
    const userId = auth.user?.id;

    const { data, error } = await supabase
      .from('videos')
      .select('id, user_id, uri, description, profiles!videos_user_id_fkey(username), likes(count), comments(count)')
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
    }

    setMyId(userId ?? null);
    if (userId) {
      const { data: follows } = await supabase
        .from('follows')
        .select('following_id')
        .eq('follower_id', userId);
      setFollowingIds(new Set((follows ?? []).map((f: any) => f.following_id)));
    }

    const list: VideoData[] = (data ?? []).map((v: any) => ({
      id: v.id,
      userId: v.user_id,
      uri: v.uri,
      author: v.profiles?.username ?? 'user',
      description: v.description ?? '',
      likes: v.likes?.[0]?.count ?? 0,
      comments: v.comments?.[0]?.count ?? 0,
      likedByMe: likedIds.has(v.id),
    }));

    setVideos(list);
    setLoading(false);
  }, []);

const [screenFocused, setScreenFocused] = useState(true);

  useEffect(() => {
    loadVideos();
  }, [loadVideos]);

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

  useEffect(() => {
  loadVideos();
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

  const shownVideos =
    tab === 'following' ? videos.filter((v) => followingIds.has(v.userId)) : videos;

  const switchTab = (t: 'foryou' | 'following') => {
    if (t === tab) return;
    setTab(t);
    setActiveIndex(0);
  };

  const onViewableItemsChanged = useRef(({ viewableItems }: any) => {
    if (viewableItems.length > 0) setActiveIndex(viewableItems[0].index);
  }).current;

  return (
    <View style={{ flex: 1, backgroundColor: colors.videoBg }}>
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.onVideo} size="large" />
        </View>
      ) : shownVideos.length === 0 ? (
        <View style={styles.center}>
          <Text style={{ color: colors.onVideo, textAlign: 'center', paddingHorizontal: 30 }}>
            {tab === 'following'
              ? 'Ви ще ні на кого не підписані. Підпишіться на авторів у вкладці «Для вас».'
              : 'Поки немає відео'}
          </Text>
        </View>
      ) : (
        <FlatList
        initialNumToRender={2}
        maxToRenderPerBatch={2}
        windowSize={3}
        removeClippedSubviews
          key={tab}
          data={shownVideos}
          extraData={followingIds}
          keyExtractor={(item) => `${item.id}-${refreshKey}`}
          renderItem={({ item, index }) => (
            <VideoItem
              item={item}
              isActive={index === activeIndex}
              shouldLoad={Math.abs(index - activeIndex) <= 1}
              screenFocused={screenFocused}
              height={height}
              isMine={item.userId === myId}
              isFollowing={followingIds.has(item.userId)}
              onToggleFollow={() => toggleFollow(item.userId)}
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
    </View>
  );
}

const styles = StyleSheet.create({
  list: { backgroundColor: colors.videoBg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  centerIcon: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
  actions: {
    position: 'absolute',
    right: 12,
    alignItems: 'center',
    gap: 22,
  },
  actionButton: { alignItems: 'center' },
  actionText: {
    color: colors.onVideo,
    fontSize: 13,
    fontWeight: '600',
    marginTop: 4,
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowRadius: 4,
  },
  info: {
    position: 'absolute',
    left: 14,
    right: 90,
  },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 },
  author: {
    color: colors.onVideo,
    fontSize: 18,
    fontWeight: '700',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowRadius: 4,
  },
  followButton: {
    backgroundColor: colors.accent,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  followingButton: { backgroundColor: 'rgba(255,255,255,0.25)' },
  followText: { color: colors.onVideo, fontSize: 13, fontWeight: '700' },
  description: {
    color: colors.onVideo,
    fontSize: 15,
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowRadius: 4,
  },
});