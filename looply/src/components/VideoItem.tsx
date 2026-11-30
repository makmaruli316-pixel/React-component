import { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  Animated,
  ActivityIndicator,
  Share,
  Platform,
  StyleSheet,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useEvent } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import CommentsSheet, { Comment } from './CommentsSheet';
import { supabase } from '../lib/supabase';
import { colors } from '../theme';
import ReportSheet from './ReportSheet';
import { fetchBlockedIds } from '../lib/blocks';

export type VideoData = {
  id: string;
  userId: string;
  uri: string;
  author: string;
  description: string;
  likes: number;
  comments: number;
  likedByMe: boolean;
};

type Props = {
  item: VideoData;
  height: number;
  isActive: boolean;
  isMine: boolean;
  isFollowing: boolean;
  onToggleFollow: () => void;
  screenFocused?: boolean;
  shouldLoad?: boolean;
  onBlock?: () => void;
};

function formatCount(n: number) {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K';
  return String(n);
}

export default function VideoItem({
  item,
  height,
  isActive,
  isMine,
  isFollowing,
  onToggleFollow,
  screenFocused = true,
  shouldLoad = true,
  onBlock,
}: Props) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [liked, setLiked] = useState(item.likedByMe);
  const [likesCount, setLikesCount] = useState(item.likes);
  const [paused, setPaused] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentsCount, setCommentsCount] = useState(item.comments);

  const lastTap = useRef(0);
  const tapTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heartScale = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    return () => {
      if (tapTimeout.current) clearTimeout(tapTimeout.current);
    };
  }, []);

  const player = useVideoPlayer(shouldLoad ? item.uri : null, (p) => {
    p.loop = true;
  });

  const { status } = useEvent(player, 'statusChange', { status: player.status });
  const isLoading = isActive && shouldLoad && status === 'loading';

  useEffect(() => {
    if (isActive && !paused && !commentsOpen && !reportOpen && screenFocused) player.play();
    else player.pause();
    if (!isActive) player.currentTime = 0;
  }, [isActive, paused, commentsOpen, reportOpen, screenFocused, player]);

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

  const [{ data, error }, blocked] = await Promise.all([
    supabase
      .from('comments')
      .select('id, text, user_id, profiles!comments_user_id_fkey(username)')
      .eq('video_id', item.id)
      .order('created_at', { ascending: false }),
    fetchBlockedIds(),
  ]);

  if (error) {
    console.warn('comments error:', error.message);
    return;
  }

  const list: Comment[] = (data ?? [])
    .filter((c: any) => !blocked.has(c.user_id))
    .map((c: any) => ({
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

        {!isMine && (
        <Pressable
          style={styles.actionButton}
          hitSlop={8}
          onPress={() =>
            Alert.alert(`@${item.author}`, undefined, [
              { text: 'Поскаржитись на відео', onPress: () => setReportOpen(true) },
              ...(onBlock
              ? [{ text: `Заблокувати @${item.author}`, style: 'destructive' as const, onPress: onBlock }]
              : []),
            { text: 'Скасувати', style: 'cancel' as const },
          ])
        }   
      >
        <Ionicons name="ellipsis-horizontal" size={30} color={colors.onVideo} />
      </Pressable>
      )}
      </View>

      <View style={[styles.info, { bottom: insets.bottom + 30 }]} pointerEvents="box-none">
        <View style={styles.authorRow}>
          <Pressable
            hitSlop={8}
            onPress={() =>
              router.push(
                isMine ? '/profile' : { pathname: '/user/[id]', params: { id: item.userId } }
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
        <Text style={styles.description} pointerEvents="none">
          {item.description}
        </Text>
      </View>

      <CommentsSheet
        visible={commentsOpen}
        comments={comments}
        onClose={() => setCommentsOpen(false)}
        onAdd={addComment}
      />
      <ReportSheet
      visible={reportOpen}
      videoId={item.id}
      onClose={() => setReportOpen(false)}
    />
    </View>
  );
}

const styles = StyleSheet.create({
  centerIcon: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: { position: 'absolute', right: 12, alignItems: 'center', gap: 22 },
  actionButton: { alignItems: 'center' },
  actionText: {
    color: colors.onVideo,
    fontSize: 13,
    fontWeight: '600',
    marginTop: 4,
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowRadius: 4,
  },
  info: { position: 'absolute', left: 14, right: 90 },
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