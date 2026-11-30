import { useCallback, useState } from 'react';
import { colors } from '../theme';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { decode } from 'base64-arraybuffer';
import ProfileHero from '../components/ProfileHero';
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
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [bannerUri, setBannerUri] = useState<string | null>(null);
  const [busy, setBusy] = useState<'avatar' | 'banner' | null>(null);
  const [bio, setBio] = useState('');
  const [bioDraft, setBioDraft] = useState('');
  const [editingBio, setEditingBio] = useState(false);
  const [savingBio, setSavingBio] = useState(false);

  const load = useCallback(async () => {
    const { data: auth } = await supabase.auth.getUser();
    const user = auth.user;
    if (!user) return;
    setUserId(user.id);
    setEmail(user.email ?? '');

    const [profileRes, videosRes] = await Promise.all([
      supabase.from('profiles').select('username, avatar_uri, banner_uri, bio').eq('id', user.id).single(),
      supabase
        .from('videos')
        .select('id, uri, description, thumbnail_uri, likes(count)')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false }),
    ]);

    if (profileRes.data) {
        setUsername(profileRes.data.username);
        setAvatarUri(profileRes.data.avatar_uri ?? null);
        setBannerUri(profileRes.data.banner_uri ?? null);
        setBio(profileRes.data.bio ?? '');
    }

    if (profileRes.data) setUsername(profileRes.data.username);
    if (videosRes.error) console.warn('my videos error:', videosRes.error.message);
    if (profileRes.data) {
      setUsername(profileRes.data.username);
      setAvatarUri(profileRes.data.avatar_uri ?? null);
      setBannerUri(profileRes.data.banner_uri ?? null);
    }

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

  const saveBio = async () => {
  if (!userId) return;
  const text = bioDraft.trim();

  if (text === bio) {
    setEditingBio(false);
    return;
  }

  setSavingBio(true);
  const { data, error } = await supabase
    .from('profiles')
    .update({ bio: text })
    .eq('id', userId)
    .select('bio')
    .single();
  setSavingBio(false);

  if (error) {
    Alert.alert('Не вдалося зберегти', error.message);
    return;
  }

  Keyboard.dismiss();
    setBio(data.bio);
    setEditingBio(false);
  };

  const confirmSignOut = () => {
    Alert.alert('Вийти з акаунта?', undefined, [
      { text: 'Скасувати', style: 'cancel' },
      { text: 'Вийти', style: 'destructive', onPress: () => supabase.auth.signOut() },
    ]);
  };

  const profilePathFromUri = (uri: string) => {
  const marker = '/object/public/profile-media/';
  const i = uri.indexOf(marker);
  return i === -1 ? null : decodeURIComponent(uri.slice(i + marker.length));
};

const pickImage = async (kind: 'avatar' | 'banner') => {
  if (!userId || busy) return;

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: kind === 'avatar' ? [1, 1] : [16, 9],
    quality: 0.8,
  });
  if (result.canceled) return;

  const asset = result.assets[0];
  const isPng = asset.mimeType === 'image/png';
  const mime = isPng ? 'image/png' : 'image/jpeg';
  const ext = isPng ? 'png' : 'jpg';

  setBusy(kind);
  try {
    const path = `${userId}/${kind}_${Date.now()}.${ext}`;

    const base64 = await FileSystem.readAsStringAsync(asset.uri, {
      encoding: 'base64',
    });

    const { error: uploadError } = await supabase.storage
      .from('profile-media')
      .upload(path, decode(base64), { contentType: mime });
    if (uploadError) throw uploadError;

    const url = supabase.storage.from('profile-media').getPublicUrl(path).data.publicUrl;

    const column = kind === 'avatar' ? 'avatar_uri' : 'banner_uri';
    const { error: updateError } = await supabase
      .from('profiles')
      .update({ [column]: url })
      .eq('id', userId);
    if (updateError) throw updateError;

    const old = kind === 'avatar' ? avatarUri : bannerUri;
    const oldPath = old ? profilePathFromUri(old) : null;
    if (oldPath) await supabase.storage.from('profile-media').remove([oldPath]);

    if (kind === 'avatar') setAvatarUri(url);
    else setBannerUri(url);
  } catch (e: any) {
    Alert.alert('Не вдалося завантажити', e?.message ?? 'Невідома помилка');
  } finally {
    setBusy(null);
  }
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
      <ProfileHero
          bannerUri={bannerUri}
          avatarUri={avatarUri}
          name={username}
          editable
          busy={busy}
          onEditBanner={() => pickImage('banner')}
          onEditAvatar={() => pickImage('avatar')}
        />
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

      {editingBio ? (
  <View style={styles.bioEdit}>
    <TextInput
      style={styles.bioInput}
      value={bioDraft}
      onChangeText={setBioDraft}
      placeholder="Розкажіть про себе..."
      placeholderTextColor={colors.placeholder}
      maxLength={150}
      multiline
      autoFocus
      blurOnSubmit
      returnKeyType="done"
      editable={!savingBio}
    />
    <View style={styles.bioActions}>
      <Text style={styles.bioCounter}>{bioDraft.length}/150</Text>
      <Pressable onPress={() => setEditingBio(false)} disabled={savingBio} hitSlop={10}>
        <Ionicons name="close-circle-outline" size={30} color={colors.textMuted} />
      </Pressable>
      <Pressable onPress={saveBio} disabled={savingBio} hitSlop={10}>
        {savingBio ? (
          <ActivityIndicator color={colors.textMuted} />
        ) : (
          <Ionicons name="checkmark-circle" size={30} color={colors.accent} />
        )}
      </Pressable>
    </View>
  </View>
) : (
  <Pressable
    onPress={() => {
      setBioDraft(bio);
      setEditingBio(true);
    }}
    style={styles.bioWrap}
  >
    <Text style={bio ? styles.bio : styles.bioPlaceholder}>
      {bio || 'Додати опис профілю'}
    </Text>
  </Pressable>
)}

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
        <Pressable onPress={() => router.push('/blocked')} hitSlop={8}>
          <Text style={styles.link}>Заблоковані користувачі</Text>
        </Pressable>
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

  bioWrap: { paddingHorizontal: 24, marginTop: 2 },
bio: { color: colors.textSoft, fontSize: 14, textAlign: 'center', lineHeight: 20 },
bioPlaceholder: { color: colors.textMuted, fontSize: 14, textAlign: 'center' },
bioEdit: { alignSelf: 'stretch', paddingHorizontal: 8, gap: 6 },
bioInput: {
  backgroundColor: colors.surface,
  color: colors.text,
  borderRadius: 12,
  borderWidth: 1,
  borderColor: colors.border,
  padding: 12,
  fontSize: 14,
  minHeight: 70,
  textAlignVertical: 'top',
},
bioActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 12 },
bioCounter: { color: colors.textMuted, fontSize: 12, marginRight: 'auto' },
link: { color: colors.textMuted, fontSize: 13, marginTop: 8 },
});