import { createClient } from '@supabase/supabase-js';
export const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_KEY);
export const ok = r => { if (r.error) { alert(r.error.message); throw r.error; } return r.data; };
