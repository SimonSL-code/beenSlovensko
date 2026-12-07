import { createClient } from '@supabase/supabase-js'

// Verejné (publishable) hodnoty – bezpečné v prehliadači, prístup chráni RLS.
const url = import.meta.env.VITE_SUPABASE_URL || 'https://lupzgtmvdaxjfcdbqenb.supabase.co'
const key = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_z6IdMhxBLCxnj1V6jDnVVw_PZgjyx-_'

export const sb = createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
})
