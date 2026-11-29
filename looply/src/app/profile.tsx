import { useCallback, useState } from 'react';
import { colors } from '../theme';
import VideoTile from '../components/VideoTile';
import {
  View,
  Text,
  TextInput,
  Pressable,
  FlatList,
  Alert,
  ActivityIndicator,
  Keyboard,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';

type MyVideo = {
  id: string;
  uri: string;
  description: string;
  likes: number;
  thumbnail: string | null;
};

export default function Profile() {
  const [followers, setFollowers] = useState(0);
  const [following, setFollowing] = useState(0);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [videos, setVideos] = useState<MyVideo[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const { data: auth } = await supabase.auth.getUser();
    const user = auth.user;
    if (!user) return;
    setUserId(user.id);
    setEmail(user.email ?? '');

    const [profileRes, videosRes] = await Promise.all([
      supabase.from('profiles').select('username').eq('id', user.id).single(),
      supabase
        .from('videos')
        .select('id, uri, description, thumbnail_uri, likes(count)')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false }),
    ]);

    if (profileRes.data) setUsername(profileRes.data.username);
    if (videosRes.error) console.warn('my videos error:', videosRes.error.message);

    setVideos(
    (videosRes.data ?? []).map((v: any) => ({
      id: v.id,
      uri: v.uri,
      description: v.description ?? '',
      thumbnail: v.thumbnail_uri ?? null,
      likes: v.likes?.[0]?.count ?? 0,
     }))
    );
    setLoading(false);
    const [fers, fing] = await Promise.all([
      supabase.from('follows').select('*', { count: 'exact', head: true }).eq('following_id', user.id),
      supabase.from('follows').select('*', { count: 'exact', head: true }).eq('follower_id', user.id),
    ]);
    setFollowers(fers.count ?? 0);
    setFollowing(fing.count ?? 0);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const startEdit = () => {
    setDraft(username);
    setEditing(true);
  };

  const saveUsername = async () => {
    const name = draft.trim();

    if (!/^[a-zA-Z0-9_]{3,20}$/.test(name)) {
      Alert.alert(
        'Некоректне імʼя',
        'Від 3 до 20 символів: латинські літери, цифри та підкреслення.'
      );
      return;
    }
    if (name === username) {
      setEditing(false);
      return;
    }
    if (!userId) return;

    setSaving(true);
    const { data, error } = await supabase
      .from('profiles')
      .update({ username: name })
      .eq('id', userId)
      .select('username')
      .single();
    setSaving(false);

    if (error) {
      if (error.code === '23505') Alert.alert('Імʼя зайняте', 'Оберіть інше імʼя.');
      else Alert.alert('Не вдалося зберегти', error.message);
      return;
    }

    Keyboard.dismiss();
    setUsername(data.username);
    setEditing(false);
  };

  const confirmSignOut = () => {
    Alert.alert('Вийти з акаунта?', undefined, [
      { text: 'Скасувати', style: 'cancel' },
      { text: 'Вийти', style: 'destructive', onPress: () => supabase.auth.signOut() },
    ]);
  };

  const [deletingId, setDeletingId] = useState<string | null>(null);

const storagePathFromUri = (uri: string) => {
  const marker = '/object/public/videos/';
  const i = uri.indexOf(marker);
  if (i === -1) return null;
  return decodeURIComponent(uri.slice(i + marker.length));
};

const deleteVideo = (video: MyVideo) => {
  Alert.alert('Видалити відео?', 'Разом із ним зникнуть лайки й коментарі. Це не можна скасувати.', [
    { text: 'Скасувати', style: 'cancel' },
    {
      text: 'Видалити',
      style: 'destructive',
      onPress: async () => {
        setDeletingId(video.id);

        const { data, error } = await supabase
          .from('videos')
          .delete()
          .eq('id', video.id)
          .select('id');

        if (error || !data || data.length === 0) {
          setDeletingId(null);
          Alert.alert('Не вдалося видалити', error?.message ?? 'Немає прав на видалення.');
          return;
        }

        const path = storagePathFromUri(video.uri);
        if (path) {
          const { error: storageError } = await supabase.storage.from('videos').remove([path]);
          if (storageError) console.warn('storage delete error:', storageError.message);
        }

        const thumbPath = video.thumbnail ? storagePathFromUri(video.thumbnail) : null;
        if (thumbPath) {
          const { error: thumbErr } = await supabase.storage.from('videos').remove([thumbPath]);
          if (thumbErr) console.warn('thumb delete error:', thumbErr.message);
        }

        setVideos((prev) => prev.filter((v) => v.id !== video.id));
        setDeletingId(null);

      },
    },
  ]);
};

  const GRID_PADDING = 16;
  const GRID_GAP = 8;
  const tileWidth = (width - GRID_PADDING * 2 - GRID_GAP * 2) / 3;

  const header = (
    <View style={styles.headerBox}>
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{(username[0] ?? '?').toUpperCase()}</Text>
          </View>

      {editing ? (
        <View style={styles.editRow}>
          <TextInput
            style={styles.nameInput}
            value={draft}
            onChangeText={setDraft}
            autoCapitalize="none"
            autoCorrect={false}
            autoFocus
            maxLength={20}
            returnKeyType="done"
            onSubmitEditing={saveUsername}
            editable={!saving}
          />
          <Pressable onPress={saveUsername} disabled={saving} hitSlop={10}>
            {saving ? (
              <ActivityIndicator color={colors.textMuted} />
            ) : (
              <Ionicons name="checkmark-circle" size={30} color={colors.accent} />
            )}
          </Pressable>
          <Pressable onPress={() => setEditing(false)} disabled={saving} hitSlop={10}>
            <Ionicons name="close-circle-outline" size={30} color={colors.textMuted} />
          </Pressable>
        </View>
      ) : (
        <Pressable style={styles.nameRow} onPress={startEdit}>
          <Text style={styles.username}>@{username}</Text>
          <Ionicons name="pencil" size={16} color={colors.textSoft} />
        </Pressable>
      )}

      <Text style={styles.email}>{email}</Text>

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
    </View>
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <Ionicons name="chevron-back" size={28} color={colors.text} />
        </Pressable>
        <Text style={styles.topTitle}>Профіль</Text>
        <Pressable onPress={confirmSignOut} hitSlop={12}>
          <Ionicons name="log-out-outline" size={26} color={colors.text} />
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.textMuted} size="large" />
        </View>
      ) : (
        <FlatList
          data={videos}
          keyExtractor={(v) => v.id}
          numColumns={3}
          ListHeaderComponent={header}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <Text style={styles.empty}>Ви ще не публікували відео. Натисніть «+» у стрічці.</Text>
          }
          columnWrapperStyle={{ gap: 2 }}
          contentContainerStyle={{ gap: 2, paddingBottom: insets.bottom + 20 }}
          renderItem={({ item }) => (
          <VideoTile
          video={item}
          width={tileWidth}
          onPress={() => router.push(`/video/${item.id}`)}
          onDelete={() => deleteVideo(item)}
          deleting={deletingId === item.id}
          deleteDisabled={deletingId !== null}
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
  headerBox: { alignItems: 'center', paddingVertical: 20, gap: 8 },
  avatar: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: colors.avatar,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: colors.text, fontSize: 38, fontWeight: '700' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  username: { color: colors.text, fontSize: 20, fontWeight: '700' },
  editRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },
  nameInput: {
    backgroundColor: colors.surface,
    color: colors.onAccent,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 18,
    minWidth: 180,
  },
  email: { color: colors.textMuted, fontSize: 14 },
  stats: { alignItems: 'center' },
  statNumber: { color: colors.text, fontSize: 20, fontWeight: '700' },
  statLabel: { color: colors.textMuted, fontSize: 13 },
  empty: { color: colors.textMuted, textAlign: 'center', marginTop: 30, paddingHorizontal: 30 },

  statsRow: { flexDirection: 'row', gap: 32, marginTop: 12 },
});