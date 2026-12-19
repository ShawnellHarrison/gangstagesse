import { supabase } from './supabase.js';

// Every call returns { data, error } with a readable error message, never throws.
const wrap = async fn => {
  if (!supabase) return { data: null, error: 'Online features are not set up.' };
  try {
    const { data, error } = await fn();
    return { data, error: error ? friendly(error) : null };
  } catch (err) {
    return { data: null, error: friendly(err) };
  }
};

function friendly(err) {
  const msg = (err && (err.message || err.error_description)) || String(err);
  if (/Invalid login credentials/i.test(msg)) return 'Wrong email or password.';
  if (/Email not confirmed/i.test(msg)) return 'Confirm your email first. Check your inbox for the link.';
  if (/User already registered/i.test(msg)) return 'That email already has an account. Sign in instead.';
  if (/Password should be at least/i.test(msg)) return 'Password must be at least 6 characters.';
  if (/rate limit|too many/i.test(msg)) return 'Too many tries. Wait a minute and try again.';
  if (/Failed to fetch|NetworkError/i.test(msg)) return 'Can’t reach the server. Check your connection.';
  if (/scores_plausible/i.test(msg)) return 'That score didn’t pass the server check.';
  if (/row-level security/i.test(msg)) return 'Not allowed. Your account may be banned.';
  return msg;
}

const redirectTo = () => window.location.origin + window.location.pathname;

// ---------- auth ----------
export const sendMagicLink = email =>
  wrap(() => supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo(), shouldCreateUser: true } }));

export const signInWithPassword = (email, password) =>
  wrap(() => supabase.auth.signInWithPassword({ email, password }));

export const signUpWithPassword = (email, password) =>
  wrap(() => supabase.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo() } }));

export const sendPasswordReset = email =>
  wrap(() => supabase.auth.resetPasswordForEmail(email, { redirectTo: redirectTo() }));

export const updatePassword = password => wrap(() => supabase.auth.updateUser({ password }));

export const signOut = () => wrap(() => supabase.auth.signOut());

// ---------- player ----------
// filter by id: admins can read every profile, so an unfiltered .single() would fail for them
export const getProfile = id =>
  wrap(() => supabase.from('profiles').select('id, display_name, high_score, lifetime, music, is_admin, banned').eq('id', id).single());

export const syncProgress = ({ high, life, music }) =>
  wrap(() => supabase.rpc('sync_progress', { p_high: Math.round(high || 0), p_life: Math.round(life || 0), p_music: !!music }));

export const setDisplayName = (id, name) =>
  wrap(() => supabase.from('profiles').update({ display_name: name }).eq('id', id).select('display_name').single());

export const submitScore = (userId, score, round) =>
  wrap(() => supabase.from('scores').insert({ user_id: userId, score: Math.round(score), round: Math.max(1, round | 0) }));

export const getLeaderboard = (limit = 25) => wrap(() => supabase.rpc('get_leaderboard', { p_limit: limit }));

export const getSettings = () =>
  wrap(() => supabase.from('game_settings').select('data, updated_at').eq('id', 1).maybeSingle());

// ---------- admin ----------
export const adminListPlayers = () => wrap(() => supabase.rpc('admin_list_players'));

export const adminUpdatePlayer = (id, patch) =>
  wrap(() => supabase.from('profiles').update(patch).eq('id', id).select('id').single());

export const adminListScores = (limit = 100) =>
  wrap(() => supabase.from('scores')
    .select('id, score, round, hidden, created_at, user_id, profiles(display_name)')
    .order('created_at', { ascending: false }).limit(limit));

export const adminSetScoreHidden = (id, hidden) =>
  wrap(() => supabase.from('scores').update({ hidden }).eq('id', id).select('id').single());

export const adminDeleteScore = id => wrap(() => supabase.from('scores').delete().eq('id', id));

export const adminSaveSettings = (data, userId) =>
  wrap(() => supabase.from('game_settings')
    .update({ data, updated_at: new Date().toISOString(), updated_by: userId })
    .eq('id', 1).select('data, updated_at').single());

// ---------- Block Shop ----------
export const getCatalog = () =>
  wrap(() => supabase.from('store_items').select('sku, name, kind, description, usd_cents, bucks, grants, mode, grant_days, sort').eq('active', true).order('sort'));

export const getStore = () => wrap(() => supabase.rpc('my_store'));

export const spendBucks = sku => wrap(() => supabase.rpc('spend_bucks', { p_sku: sku }));

export const saveEquipped = (id, equipped) =>
  wrap(() => supabase.from('profiles').update({ equipped }).eq('id', id).select('equipped').single());

export const awardRunBucks = (score, round) =>
  wrap(() => supabase.rpc('award_run_bucks', { p_score: Math.max(0, Math.round(score)), p_round: Math.max(1, round | 0) }));

export const doubleLastAward = () => wrap(() => supabase.rpc('double_last_award'));

export const openDailyCrate = watchedAd => wrap(() => supabase.rpc('open_daily_crate', { p_watched_ad: !!watchedAd }));

// Edge Functions return { error } with a message on failure; surface that message.
async function invoke(name, body) {
  if (!supabase) return { data: null, error: 'Online features are not set up.' };
  try {
    const { data, error } = await supabase.functions.invoke(name, { body });
    if (error) {
      let text = error.message;
      try { const j = await error.context.json(); if (j?.error) text = j.error; } catch { /* keep message */ }
      return { data: null, error: friendly({ message: text }) };
    }
    if (data?.error) return { data: null, error: data.error };
    return { data, error: null };
  } catch (err) {
    return { data: null, error: friendly(err) };
  }
}

export const startCheckout = sku => invoke('create-checkout', { sku, origin: window.location.origin });
export const openBillingPortal = () => invoke('customer-portal', { origin: window.location.origin });

// ---------- Golden Crumbs: shoutouts, gifts, Second Chance, extra crates ----------
export const sendShoutout = () => wrap(() => supabase.rpc('send_shoutout'));
export const getRecentShoutouts = afterId => wrap(() => supabase.rpc('get_recent_shoutouts', { p_after_id: afterId || 0 }));
export const sendGift = (to, kind) => wrap(() => supabase.rpc('send_gift', { p_to: to, p_kind: kind }));
export const reviveWithCrumbs = () => wrap(() => supabase.rpc('revive_with_crumbs'));
export const buyExtraCrate = () => wrap(() => supabase.rpc('buy_extra_crate'));
export const adminListShoutouts = () => wrap(() => supabase.rpc('admin_list_shoutouts'));
export const adminHideShoutout = (id, hidden) => wrap(() => supabase.rpc('admin_hide_shoutout', { p_id: id, p_hidden: hidden }));
