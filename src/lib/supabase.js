import { createClient } from '@supabase/supabase-js';

// Set these in a .env file (see .env.example) or in Bolt's Supabase integration.
// When they are missing the game still runs: guest play only, no accounts or leaderboard.
const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = url && anonKey
  ? createClient(url, anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
    })
  : null;

export const online = !!supabase;
