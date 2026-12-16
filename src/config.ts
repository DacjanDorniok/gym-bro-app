// Supabase project for login and cloud sync.
// The anon (publishable) key is meant to be public: every row is protected by
// row-level security, so users can only ever read and write their own data.
// Leave both empty to run in "this phone only" mode.
export const SUPABASE_URL = 'https://mxpnzrioqjmojbzlzhns.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_A9XvrxTTpYofye7WXMo7pg_foA3UOVG';

// VITE_LOCAL=1 forces phone-only mode (used for local testing).
export const cloudEnabled = () => import.meta.env.VITE_LOCAL !== '1' && !!(SUPABASE_URL && SUPABASE_ANON_KEY);
