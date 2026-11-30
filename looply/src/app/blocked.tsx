import { useCallback, useState } from 'react';
import { View, Text, Pressable, FlatList, Image, ActivityIndicator, Alert, StyleSheet } from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import { unblockUser } from '../lib/blocks';
import { colors } from '../theme';

type Blocked = { id: string; username: string; avatar: string | null };

export default function BlockedUsers() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [list, setList] = useState<Blocked[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('blocks')
      .select('blocked_id, profiles!blocks_blocked_id_fkey(username, avatar_uri)')
      .order('created_at', { ascending: false });
    if (error) console.warn('blocked list error:', error.message);
    setList(
      (data ?? []).map((b: any) => ({
        id: b.blocked_id,
        username: b.profiles?.username ?? 'user',
        avatar: b.profiles?.avatar_uri ?? null,
      }))
    );
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const unblock = async (id: string) => {
    const err = await unblockUser(id);
    if (err) Alert.alert('Не вдалося розблокувати', err);
    else setList((prev) => prev.filter((u) => u.id !== id));
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <Ionicons name="chevron-back" size={28} color={colors.text} />
        </Pressable>
        <Text style={styles.title}>Заблоковані</Text>
        <View style={{ width: 28 }} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.textMuted} size="large" />
        </View>
      ) : (
        <FlatList
          data={list}
          keyExtractor={(u) => u.id}
          contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: insets.bottom + 20 }}
          ListEmptyComponent={<Text style={styles.empty}>Ви нікого не блокували.</Text>}
          renderItem={({ item }) => (
            <View style={styles.row}>
              {item.avatar ? (
                <Image source={{ uri: item.avatar }} style={styles.avatar} />
              ) : (
                <View style={[styles.avatar, styles.letter]}>
                  <Text style={styles.letterText}>{(item.username[0] ?? '?').toUpperCase()}</Text>
                </View>
              )}
              <Text style={styles.name}>@{item.username}</Text>
              <Pressable style={styles.button} onPress={() => unblock(item.id)}>
                <Text style={styles.buttonText}>Розблокувати</Text>
              </Pressable>
            </View>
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
  title: { color: colors.text, fontSize: 17, fontWeight: '700' },
  empty: { color: colors.textMuted, textAlign: 'center', marginTop: 40 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
  },
  avatar: { width: 44, height: 44, borderRadius: 22 },
  letter: { backgroundColor: colors.avatar, alignItems: 'center', justifyContent: 'center' },
  letterText: { color: colors.onAccent, fontWeight: '700', fontSize: 18 },
  name: { flex: 1, color: colors.text, fontSize: 16, fontWeight: '600' },
  button: { backgroundColor: colors.surfaceLight, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  buttonText: { color: colors.text, fontSize: 13, fontWeight: '600' },
});