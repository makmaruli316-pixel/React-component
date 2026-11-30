import * as ImagePicker from 'expo-image-picker';
import { supabase } from './supabase';

export type StoryGroup = {
  userId: string;
  username: string;
  avatar: string | null;
  count: number;
};

export async function fetchStoryGroups(): Promise<StoryGroup[]> {
  const { data, error } = await supabase
    .from('stories')
    .select('user_id, created_at, profiles(username, avatar_uri)')
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false });

  if (error) {
    console.warn('stories error:', error.message);
    return [];
  }

  const map = new Map<string, StoryGroup>();
  for (const row of (data ?? []) as any[]) {
    const g = map.get(row.user_id);
    if (g) g.count += 1;
    else
      map.set(row.user_id, {
        userId: row.user_id,
        username: row.profiles?.username ?? 'user',
        avatar: row.profiles?.avatar_uri ?? null,
        count: 1,
      });
  }
  return [...map.values()];
}

export function storyPathFromUri(uri: string) {
  const marker = '/object/public/profile-media/';
  const i = uri.indexOf(marker);
  return i === -1 ? null : decodeURIComponent(uri.slice(i + marker.length));
}

export async function addStory(): Promise<{ added: boolean; error?: string }> {
  const { data: auth } = await supabase.auth.getUser();
  const userId = auth.user?.id;
  if (!userId) return { added: false, error: 'Ви не авторизовані' };

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [9, 16],
    quality: 0.8,
  });
  if (result.canceled) return { added: false };

  try {
    const asset = result.assets[0];
    const isPng = asset.mimeType === 'image/png';
    const mime = isPng ? 'image/png' : 'image/jpeg';
    const path = `${userId}/story_${Date.now()}.${isPng ? 'png' : 'jpg'}`;

    const res = await fetch(asset.uri);
    const buffer = await res.arrayBuffer();

    const { error: uploadError } = await supabase.storage
      .from('profile-media')
      .upload(path, buffer, { contentType: mime });
    if (uploadError) throw uploadError;

    const url = supabase.storage.from('profile-media').getPublicUrl(path).data.publicUrl;
    const { error: insertError } = await supabase.from('stories').insert({ media_url: url });
    if (insertError) throw insertError;

    return { added: true };
  } catch (e: any) {
    return { added: false, error: e?.message ?? 'Невідома помилка' };
  }
}