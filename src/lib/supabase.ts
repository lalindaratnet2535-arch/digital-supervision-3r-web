import { createClient, processLock } from '@supabase/supabase-js'
const url = import.meta.env.VITE_SUPABASE_URL || 'https://ejnbplfnxbjgfjirmkbf.supabase.co'
// Publishable API key only; authorization is enforced by database RLS.
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_fYDTesepuwCDXHnMYK-VDg_8bhU-zVJ'
if (!key.startsWith('sb_publishable_')) throw new Error('Expected a publishable key')
// Recovery uses an isolated, non-persistent Auth session. Never reuse shared
// refresh tokens without their cross-tab lock, and never clear origin storage.
export const authRecoveryMode = new URL(window.location.href).searchParams.get('auth-recovery') === '1'
export function recoverAuthStartup(){
 if(authRecoveryMode || !navigator.onLine)return false
 const next=new URL(window.location.href)
 next.searchParams.set('auth-recovery','1')
 window.location.replace(next.href)
 return true
}
export const supabase = createClient(url,key,authRecoveryMode?{
 auth:{persistSession:false,storageKey:'edumentor-recovery-'+crypto.randomUUID(),lock:processLock,detectSessionInUrl:false}
}:undefined)
