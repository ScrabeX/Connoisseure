import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

// Der Publishable Key ist dafür gedacht, in der App zu stecken. Den Zugriff schützen RLS und private.is_group_account().
const SUPABASE_URL = 'https://lgqglihtxpexuhndeimo.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_mHQon-OPIGD1PaF9NP-nTw_4dL7C5CR';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storage: AsyncStorage,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});

// Ohne Browser-Tab weiß der Client nicht, ob die App im Vordergrund ist; nur dann soll er das Token erneuern.
AppState.addEventListener('change', (state) => {
  if (state === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});

export function databaseError(action: string, error: { message: string }) {
  return new Error(`${action} (${error.message})`);
}
