import { supabase } from './supabase';

export async function fetchBlockedIds(): Promise<Set<string>> {
  const { data, error } = await supabase.from('blocks').select('blocked_id');
  if (error) {
    console.warn('blocks error:', error.message);
    return new Set();
  }
  return new Set((data ?? []).map((b: any) => b.blocked_id));
}

export async function blockUser(targetId: string): Promise<string | null> {
  const { data: auth } = await supabase.auth.getUser();
  const me = auth.user?.id;
  if (!me) return 'Ви не авторизовані';

  const { error } = await supabase.from('blocks').insert({ blocked_id: targetId });
  if (error && error.code !== '23505') return error.message;

  await supabase.from('follows').delete().eq('follower_id', me).eq('following_id', targetId);
  return null;
}

export async function unblockUser(targetId: string): Promise<string | null> {
  const { error } = await supabase.from('blocks').delete().eq('blocked_id', targetId);
  return error ? error.message : null;
}