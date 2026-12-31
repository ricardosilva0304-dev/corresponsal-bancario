'use client';
import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { db, ok } from '../lib/supabase';

const Ctx = createContext();
export const useApp = () => useContext(Ctx);

export default function Shell({ children }) {
  const [s, set] = useState({ cargando: true });
  const ruta = usePathname();
  const cargar = useCallback(async () => {
    const { data: { session } } = await db.auth.getSession();
    if (!session) return set({});
    const yo = ok(await db.from('perfiles').select().eq('id', session.user.id).single());
    const [p, t, a] = await Promise.all([
      db.from('productos').select().order('nombre'),
      db.from('tarifas').select().order('producto_id').order('desde'),
      db.from('ajustes').select()]);
    set({ yo, productos: ok(p), tarifas: ok(t), ajustes: Object.fromEntries(ok(a).map(x => [x.clave, x.valor])) });
  }, []);
  useEffect(() => { cargar(); }, [cargar, ruta]);

  async function entrar(e) {
    e.preventDefault();
    const nuevo = e.nativeEvent.submitter.value === 'nuevo';
    const cred = Object.fromEntries(new FormData(e.target));
    ok(await (nuevo ? db.auth.signUp(cred) : db.auth.signInWithPassword(cred)));
    if (nuevo) alert('Cuenta creada. Revisa tu correo si te pide confirmación.');
    cargar();
  }
  const salir = async () => { await db.auth.signOut(); set({}); };

  if (s.cargando) return <main>Cargando…</main>;
  if (!s.yo) return (
    <main><form className="card fila" onSubmit={entrar}>
      <label>Correo<input name="email" type="email" required /></label>
      <label>Contraseña<input name="password" type="password" minLength={8} required /></label>
      <button className="p">Entrar</button><button value="nuevo">Crear cuenta</button>
    </form></main>);
  if (!s.yo.activo) return <main><p>Tu cuenta está pendiente de activación.</p><button onClick={salir}>Salir</button></main>;

  const menu = [['/', 'Registrar'], ['/reportes', 'Reportes']];
  if (s.yo.rol === 'admin') menu.push(['/configuracion', 'Configuración']);
  return (
    <Ctx.Provider value={{ ...s, cargar }}>
      <main>
        <h1>{s.ajustes.nombre_negocio}</h1>
        <nav className="fila">
          {menu.map(([h, n]) => <Link key={h} href={h} className={ruta === h ? 'p' : ''}>{n}</Link>)}
          <button onClick={salir}>Cerrar sesión</button>
        </nav>
        {children}
      </main>
    </Ctx.Provider>);
}
