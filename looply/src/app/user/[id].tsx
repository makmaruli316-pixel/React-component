import { useCallback, useState } from 'react';
import VideoTile from '../../components/VideoTile';
import ProfileHero from '../../components/ProfileHero';
import { colors } from '../../theme';
import {
  View,
  Text,
  Pressable,
  FlatList,
  ActivityIndicator,
  StyleSheet,
  useWindowDimensions,
  Alert,
} from 'react-native';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../../lib/supabase';
import { blockUser, unblockUser } from '../../lib/blocks';

type UserVideo = {
  id: string;
  description: string;
  likes: number;
  thumbnail: string | null;
};

export default function UserProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const [myId, setMyId] = useState<string | null>(null);
  const [username, setUsername] = useState('');
  const [videos, setVideos] = useState<UserVideo[]>([]);
  const [followers, setFollowers] = useState(0);
  const [following, setFollowing] = useState(0);
  const [isFollowing, setIsFollowing] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(true);

  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [bannerUri, setBannerUri] = useState<string | null>(null);
  const [bio, setBio] = useState('');
  const [isBlocked, setIsBlocked] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    const { data: auth } = await supabase.auth.getUser();
    const me = auth.user?.id ?? null;
    setMyId(me);

    // 1. Додано blockRes на 3-ю позицію відповідно до порядку запитів
    const [profileRes, videosRes, blockRes, fersRes, fingRes, myFollowRes] = await Promise.all([
      supabase.from('profiles').select('username, avatar_uri, banner_uri, bio').eq('id', id).maybeSingle(),
      supabase
        .from('videos')
        .select('id, description, thumbnail_uri, likes(count)')
        .eq('user_id', id)
        .order('created_at', { ascending: false }),
      me
        ? supabase.from('blocks').select('blocked_id').eq('blocker_id', me).eq('blocked_id', id).maybeSingle()
        : Promise.resolve({ data: null }),
      supabase.from('follows').select('*', { count: 'exact', head: true }).eq('following_id', id),
      supabase.from('follows').select('*', { count: 'exact', head: true }).eq('follower_id', id),
      me
        ? supabase
            .from('follows')
            .select('following_id')
            .eq('follower_id', me)
            .eq('following_id', id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    if (!profileRes.data) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    setUsername(profileRes.data.username);
    setAvatarUri(profileRes.data.avatar_uri ?? null);
    setBannerUri(profileRes.data.banner_uri ?? null);
    setBio(profileRes.data.bio ?? '');
    setVideos(
      (videosRes.data ?? []).map((v: any) => ({
        id: v.id,
        description: v.description ?? '',
        likes: v.likes?.[0]?.count ?? 0,
        thumbnail: v.thumbnail_uri ?? null,
      }))
    );
    setFollowers(fersRes.count ?? 0);
    setFollowing(fingRes.count ?? 0);
    setIsFollowing(!!myFollowRes.data);
    setIsBlocked(!!blockRes.data);
    setLoading(false);
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  // 2. Винесено toggleBlock з load
  const toggleBlock = () => {
    if (!id) return;
    if (isBlocked) {
      unblockUser(id).then((err) => {
        if (err) Alert.alert('Не вдалося розблокувати', err);
        else setIsBlocked(false);
      });
      return;
    }
    Alert.alert(`Заблокувати @${username}?`, 'Ви більше не бачитимете його відео та коментарі.', [
      { text: 'Скасувати', style: 'cancel' },
      {
        text: 'Заблокувати',
        style: 'destructive',
        onPress: async () => {
          const err = await blockUser(id);
          if (err) Alert.alert('Не вдалося заблокувати', err);
          else {
            setIsBlocked(true);
            setIsFollowing(false);
          }
        },
      },
    ]);
  };

  const toggleFollow = async () => {
    if (!myId || !id) return;
    const was = isFollowing;

    setIsFollowing(!was);
    setFollowers((n) => n + (was ? -1 : 1));

    const { error } = was
      ? await supabase.from('follows').delete().eq('follower_id', myId).eq('following_id', id)
      : await supabase.from('follows').insert({ following_id: id });

    if (error) {
      console.warn('follow error:', error.message);
      setIsFollowing(was);
      setFollowers((n) => n + (was ? 1 : -1));
    }
  };

  const GRID_PADDING = 16;
  const GRID_GAP = 8;
  const tileWidth = (width - GRID_PADDING * 2 - GRID_GAP * 2) / 3;
  const isMe = myId === id;

  const header = (
    <View style={styles.headerBox}>
      <ProfileHero bannerUri={bannerUri} avatarUri={avatarUri} name={username} />
      <Text style={styles.username}>@{username}</Text>

      {!!bio && <Text style={styles.bio}>{bio}</Text>}

      <View style={styles.statsRow}>
        <View style={styles.stats}>
          <Text style={styles.statNumber}>{following}</Text>
          <Text style={styles.statLabel}>підписок</Text>
        </View>
        <View style={styles.stats}>
          <Text style={styles.statNumber}>{followers}</Text>
          <Text style={styles.statLabel}>підписників</Text>
        </View>
        <View style={styles.stats}>
          <Text style={styles.statNumber}>{videos.length}</Text>
          <Text style={styles.statLabel}>відео</Text>
        </View>
      </View>

      {/* 4. Кнопка підписки прихована, якщо користувача заблоковано */}
      {!isMe && !isBlocked && (
        <Pressable
          onPress={toggleFollow}
          style={[styles.followButton, isFollowing && styles.followingButton]}
        >
          <Text style={isFollowing ? styles.followingText : styles.followText}>
            {isFollowing ? 'Ви підписані' : 'Підписатися'}
          </Text>
        </Pressable>
      )}
    </View>
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <Ionicons name="chevron-back" size={28} color={colors.text} />
        </Pressable>
        <Text style={styles.topTitle}>{username ? `@${username}` : 'Профіль'}</Text>
        {!isMe && !loading && !notFound ? (
          <Pressable onPress={toggleBlock} hitSlop={12}>
            <Ionicons name={isBlocked ? 'lock-open-outline' : 'ban-outline'} size={24} color={colors.text} />
          </Pressable>
        ) : (
          <View style={{ width: 24 }} />
        )}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.textMuted} size="large" />
        </View>
      ) : notFound ? (
        <View style={styles.center}>
          <Text style={{ color: colors.textMuted }}>Користувача не знайдено</Text>
        </View>
      ) : (
        /* 3. Прибрано дублікати data та ListEmptyComponent */
        <FlatList
          data={isBlocked ? [] : videos}
          keyExtractor={(v) => v.id}
          numColumns={3}
          ListHeaderComponent={header}
          ListEmptyComponent={
            <Text style={styles.empty}>
              {isBlocked ? 'Ви заблокували цього користувача.' : 'Цей користувач ще не публікував відео.'}
            </Text>
          }
          columnWrapperStyle={{ gap: GRID_GAP }}
          contentContainerStyle={{
            gap: GRID_GAP,
            paddingHorizontal: GRID_PADDING,
            paddingBottom: insets.bottom + 20,
          }}
          renderItem={({ item }) => (
            <VideoTile
              video={item}
              width={tileWidth}
              onPress={() => router.push(`/video/${item.id}`)}
            />
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  topTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  headerBox: { alignItems: 'center', paddingTop: 8, paddingBottom: 16, gap: 8 },
  username: { color: colors.text, fontSize: 20, fontWeight: '700', marginTop: 6 },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignSelf: 'stretch',
    backgroundColor: colors.surface,
    borderRadius: 20,
    paddingVertical: 16,
    marginTop: 12,
    marginBottom: 8,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  stats: { alignItems: 'center' },
  statNumber: { color: colors.text, fontSize: 20, fontWeight: '700' },
  statLabel: { color: colors.textMuted, fontSize: 13 },
  followButton: {
    backgroundColor: colors.accent,
    paddingHorizontal: 36,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 6,
  },
  followingButton: { backgroundColor: colors.surfaceLight },
  followText: { color: colors.onAccent, fontSize: 15, fontWeight: '700' },
  followingText: { color: colors.text, fontSize: 15, fontWeight: '700' },
  empty: { color: colors.textMuted, textAlign: 'center', marginTop: 30, paddingHorizontal: 30 },
  bio: {
    color: colors.textSoft,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: 24,
  },
});