import { databaseError, supabase } from './client';
import type { Member } from './types';

export async function getMembers(): Promise<Member[]> {
  const { data, error } = await supabase
    .from('members')
    .select('id,display_name,is_active,created_at')
    .order('display_name', { ascending: true });
  if (error) throw databaseError('Mitglieder konnten nicht geladen werden', error);
  return data;
}
