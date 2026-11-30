import { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  ActivityIndicator,
  StyleSheet,
  useWindowDimensions,
  Alert,
} from 'react-native';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import VideoItem, { VideoData } from '../../components/VideoItem';
import { supabase } from '../../lib/supabase';
import { colors } from '../../theme';
import { blockUser } from '../../lib/blocks'

export default function VideoViewer() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();

  const [video, setVideo] = useState<VideoData | null>(null);
  const [myId, setMyId] = useState<string | null>(null);
  const [isFollowing, setIsFollowing] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [screenFocused, setScreenFocused] = useState(true);

  useFocusEffect(
    useCallback(() => {
      setScreenFocused(true);
      return () => setScreenFocused(false);
    }, [])
  );

  useEffect(() => {
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      const me = auth.user?.id ?? null;
      setMyId(me);

      const { data, error } = await supabase
        .from('videos')
        .select(
          'id, user_id, uri, description, profiles!videos_user_id_fkey(username), likes(count), comments(count)'
        )
        .eq('id', id)
        .maybeSingle();

      if (error || !data) {
        if (error) console.warn('viewer error:', error.message);
        setNotFound(true);
        return;
      }

      const v: any = data;

      let likedByMe = false;
      let following = false;
      if (me) {
        const [likeRes, followRes] = await Promise.all([
          supabase
            .from('likes')
            .select('video_id')
            .eq('video_id', v.id)
            .eq('user_id', me)
            .maybeSingle(),
          supabase
            .from('follows')
            .select('following_id')
            .eq('follower_id', me)
            .eq('following_id', v.user_id)
            .maybeSingle(),
        ]);
        likedByMe = !!likeRes.data;
        following = !!followRes.data;
      }

      setIsFollowing(following);
      setVideo({
        id: v.id,
        userId: v.user_id,
        uri: v.uri,
        author: v.profiles?.username ?? 'user',
        description: v.description ?? '',
        likes: v.likes?.[0]?.count ?? 0,
        comments: v.comments?.[0]?.count ?? 0,
        likedByMe,
      });
    })();
  }, [id]);

  const toggleFollow = async () => {
    if (!video || !myId) return;
    const was = isFollowing;
    setIsFollowing(!was);

    const { error } = was
      ? await supabase
          .from('follows')
          .delete()
          .eq('follower_id', myId)
          .eq('following_id', video.userId)
      : await supabase.from('follows').insert({ following_id: video.userId });

    if (error) {
      console.warn('follow error:', error.message);
      setIsFollowing(was);
    }
  };

  const confirmBlock = () => {
    if (!video) return;
      Alert.alert(`Заблокувати @${video.author}?`, 'Ви більше не бачитимете його відео та коментарі.', [
      { text: 'Скасувати', style: 'cancel' },
      {
        text: 'Заблокувати',
        style: 'destructive',
        onPress: async () => {
          const err = await blockUser(video.userId);
          if (err) Alert.alert('Не вдалося заблокувати', err);
          else router.back();
        },
      },
    ]);
  };

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      {video ? (
        <VideoItem
          item={video}
          height={height}
          isActive
          screenFocused={screenFocused}
          isMine={video.userId === myId}
          isFollowing={isFollowing}
          onToggleFollow={toggleFollow}
          onBlock={confirmBlock}
        />
      ) : notFound ? (
        <View style={styles.center}>
          <Text style={styles.notFound}>Відео не знайдено</Text>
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
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  notFound: { color: 'rgba(255,255,255,0.6)' },
  close: { position: 'absolute', left: 16 },
});