import { createClient } from '@supabase/supabase-js';

export async function POST(req) {
  const clave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const error = (m, status) => Response.json({ error: m }, { status });
  if (!clave) return error('Falta configurar SUPABASE_SERVICE_ROLE_KEY', 500);
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, clave, { auth: { persistSession: false } });

  const token = req.headers.get('authorization')?.replace('Bearer ', '');
  const { data: { user } } = await admin.auth.getUser(token);
  if (!user) return error('Sesión no válida', 401);
  const { data: yo } = await admin.from('perfiles').select('rol,activo').eq('id', user.id).single();
  if (yo?.rol !== 'admin' || !yo.activo) return error('No autorizado', 403);

  const { email, password, rol } = await req.json();
  const { data, error: e } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (e) return error(e.message, 400);
  const { error: e2 } = await admin.from('perfiles').update({ activo: true, rol: rol === 'admin' ? 'admin' : 'cajero' }).eq('id', data.user.id);
  if (e2) return error(e2.message, 500);
  return Response.json({ ok: true });
}
