'use client';
import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { db, ok } from '../lib/supabase';
import { aplicarTema, combinar } from '../lib/tema';

const Ctx = createContext({});
export const useApp = () => useContext(Ctx);
const CACHE = 'corresponsal-tema'; // solo para pintar el color antes de cargar (por dispositivo)

export default function Shell({ children }) {
  const [s, set] = useState({ cargando: true });
  const [tema, setTema] = useState(() => {
    try { return combinar(localStorage.getItem(CACHE)); } catch { return combinar(''); }
  });
  const ruta = usePathname();

  useEffect(() => { aplicarTema(tema); }, [tema]);

  const cargar = useCallback(async () => {
    const { data: { session } } = await db.auth.getSession();
    if (!session) return set({});
    const yo = ok(await db.from('perfiles').select().eq('id', session.user.id).single());
    const [p, t, a] = await Promise.all([
      db.from('productos').select().order('nombre'),
      db.from('tarifas').select().order('producto_id').order('desde'),
      db.from('ajustes').select()]);
    const ajustes = Object.fromEntries(ok(a).map(x => [x.clave, x.valor]));
    const nuevo = combinar(ajustes.tema);
    try { localStorage.setItem(CACHE, ajustes.tema || ''); } catch { /* sin almacenamiento */ }
    setTema(nuevo);
    set({ yo, productos: ok(p), tarifas: ok(t), ajustes });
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

  if (s.cargando) return <main className="acceso"><p className="suave">Cargando…</p></main>;
  if (!s.yo) return (
    <main className="acceso">
      <form className="card" onSubmit={entrar}>
        <h2>Iniciar sesión</h2>
        <label>Correo<input name="email" type="email" required /></label>
        <label>Contraseña<input name="password" type="password" minLength={8} required /></label>
        <div className="fila"><button className="p">Entrar</button><button value="nuevo">Crear cuenta</button></div>
      </form>
    </main>);
  if (!s.yo.activo) return (
    <main className="acceso">
      <div className="card"><p>Tu cuenta está pendiente de activación.</p><button onClick={salir}>Salir</button></div>
    </main>);

  const menu = [['/', 'Registrar'], ['/reportes', 'Reportes']];
  if (s.yo.rol === 'admin') menu.push(['/configuracion', 'Configuración']);
  return (
    <Ctx.Provider value={{ ...s, tema, cargar }}>
      <header className="barra">
        <div className="barra-in">
          <div className="marca">
            {tema.mostrar_logo && tema.logo && <img src={tema.logo} alt="" />}
            <div>
              <strong>{s.ajustes.nombre_negocio || 'Corresponsal'}</strong>
              {s.ajustes.subtitulo && <small>{s.ajustes.subtitulo}</small>}
            </div>
          </div>
          <div className="usuario">
            <div><strong>{s.yo.nombre || s.yo.email}</strong><small>{s.yo.rol === 'admin' ? 'Administrador' : 'Cajero'}</small></div>
            <button onClick={salir}>Salir</button>
          </div>
        </div>
      </header>
      <main>
        <nav className="menu">
          {menu.map(([h, n]) => <Link key={h} href={h} className={ruta === h ? 'activo' : ''}>{n}</Link>)}
        </nav>
        {children}
      </main>
    </Ctx.Provider>);
}
