import { createClient } from '@supabase/supabase-js'
const url = import.meta.env.VITE_SUPABASE_URL || 'https://ejnbplfnxbjgfjirmkbf.supabase.co'
// Publishable API key only; authorization is enforced by database RLS.
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_fYDTesepuwCDXHnMYK-VDg_8bhU-zVJ'
if (!key.startsWith('sb_publishable_')) throw new Error('Expected a publishable key')
export const supabase = createClient(url,key)
