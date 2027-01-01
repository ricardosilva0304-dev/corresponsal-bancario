'use client';
import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { db, ok } from '../lib/supabase';
import { aplicarTema, combinar } from '../lib/tema';
import { cajaGuardada, guardarCaja, sesionDispositivo } from '../lib/caja';
import { Icono } from './Iconos';
import { RelojLateral } from './FechaHora';
import { CajaPicker, AdminAcceso } from './Cajas';
import { EQUIPO_EMAIL, EQUIPO_PASS } from '../lib/equipo';

const Ctx = createContext({});
export const useApp = () => useContext(Ctx);
const CACHE = 'corresponsal-tema';
const NOMBRE_DEFECTO = 'Multipagos';
const LATIDO_MS = 20000; // cada 20 s el equipo confirma que sigue en su caja

export default function Shell({ children }) {
  const [s, set] = useState({ cargando: true });
  const [tema, setTema] = useState(() => {
    try { return combinar(localStorage.getItem(CACHE)); } catch { return combinar(''); }
  });
  const [sesion, setSesion] = useState('');
  const [caja, setCaja] = useState(null);       // { id, nombre } de la caja que ocupa este equipo
  const [cajaLista, setCajaLista] = useState(false);
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [pideAdmin, setPideAdmin] = useState(false);
  const [sinCaja, setSinCaja] = useState(false); // administrador que entra solo a configuración
  const ruta = usePathname();
  const router = useRouter();

  useEffect(() => { setSesion(sesionDispositivo()); }, []);
  useEffect(() => { aplicarTema(tema); }, [tema]);
  useEffect(() => { setMenuAbierto(false); }, [ruta]);
  useEffect(() => {
    const esc = e => { if (e.key === 'Escape') setMenuAbierto(false); };
    window.addEventListener('keydown', esc);
    document.body.style.overflow = menuAbierto ? 'hidden' : '';
    return () => window.removeEventListener('keydown', esc);
  }, [menuAbierto]);

  const cargar = useCallback(async () => {
    const { data: { session } } = await db.auth.getSession();
    if (!session) {
      const { error } = await db.auth.signInWithPassword({ email: EQUIPO_EMAIL, password: EQUIPO_PASS });
      if (error) return set({ error: 'No se pudo conectar las cajas. Avisa al administrador.' });
      return cargar();
    }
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

  const uid = s.yo?.id, activo = s.yo?.activo;
  const operador = s.yo?.nombre || s.yo?.email || 'Cajero';

  // Al abrir el equipo: si ya tenía una caja (y sigue siendo suya), vuelve a ella
  useEffect(() => {
    if (!uid || !activo || !sesion) return;
    const g = cajaGuardada();
    if (!g) return setCajaLista(true);
    db.rpc('tomar_caja', { p_caja: g.id, p_sesion: sesion, p_operador: operador }).then(({ error }) => {
      if (error) guardarCaja(null); else setCaja(g);
      setCajaLista(true);
    });
  }, [uid, activo, sesion, operador]);

  // Latido: mantiene la caja ocupada mientras el equipo esté abierto
  useEffect(() => {
    if (!caja || !sesion) return;
    const t = setInterval(async () => {
      const { error } = await db.rpc('latido_caja', { p_caja: caja.id, p_sesion: sesion });
      if (error && /no est[aá] activa/.test(error.message)) {
        guardarCaja(null); setCaja(null);
        alert('Otro equipo tomó esta caja. Elige una caja de nuevo.');
      }
    }, LATIDO_MS);
    return () => clearInterval(t);
  }, [caja, sesion]);

  async function liberarCaja() {
    if (caja) { try { await db.rpc('liberar_caja', { p_caja: caja.id, p_sesion: sesion }); } catch { /* sin conexión */ } }
  }
  async function cambiarCaja() {
    await liberarCaja();
    guardarCaja(null); setCaja(null);
  }
  const salir = async () => {
    await liberarCaja();
    guardarCaja(null); setCaja(null); setCajaLista(false);
    await db.auth.signOut();
    setPideAdmin(false); setSinCaja(false);
    cargar();
  };

  if (s.error) return (
    <div className="acceso"><div className="card centro"><Icono n="alerta" size={44} /><h2>Equipo sin conectar</h2><p className="suave">{s.error}</p></div></div>);
  if (!s.yo) return <div className="cargando"><span className="spinner" /> Conectando…</div>;
  if (pideAdmin) return <AdminAcceso onVolver={() => setPideAdmin(false)} onListo={() => { setPideAdmin(false); setCajaLista(false); cargar(); }} />;
  if (!s.yo.activo) return (
    <div className="acceso">
      <div className="card centro">
        <Icono n="alerta" size={44} />
        <h2>Cuenta pendiente</h2>
        <p className="suave">Tu cuenta está pendiente de activación por el administrador.</p>
        <button onClick={salir}>Volver</button>
      </div>
    </div>);
  if (!cajaLista) return <div className="cargando"><span className="spinner" /> Preparando caja…</div>;
  if (!caja && !sinCaja) return <CajaPicker sesion={sesion} operador={operador}
    onElegir={c => { guardarCaja(c); setCaja(c); }} onAdmin={() => setPideAdmin(true)}
    onSinCaja={s.yo.rol === 'admin' ? () => { setSinCaja(true); router.replace('/configuracion'); } : undefined} />;

  const nombre = s.ajustes.nombre_negocio || NOMBRE_DEFECTO;
  const menu = [...(caja ? [['/', 'Registrar', 'codigo']] : []), ['/reportes', 'Reportes', 'grafico']];
  if (s.yo.rol === 'admin') menu.push(['/configuracion', 'Configuración', 'ajustes']);
  const rolTxt = s.yo.rol === 'admin' ? 'Administrador' : 'Cajero';
  return (
    <Ctx.Provider value={{ ...s, tema, cargar, caja, sesion }}>
      <div className="app">
        <aside className={`sidebar ${menuAbierto ? 'abierto' : ''}`} aria-label="Menú principal">
          <button className="cerrar-menu" onClick={() => setMenuAbierto(false)} aria-label="Cerrar menú"><Icono n="cerrar" size={20} /></button>
          <div className="side-marca">
            <span className="marca-ico">
              {tema.mostrar_logo && tema.logo ? <img src={tema.logo} alt="" /> : <Icono n="banco" size={24} sw={2.2} />}
            </span>
            <strong>{nombre}</strong>
          </div>
          <nav className="side-nav">
            {menu.map(([h, n, ic]) => (
              <Link key={h} href={h} className={ruta === h ? 'activo' : ''}>
                <Icono n={ic} size={22} /><span>{n}</span>
              </Link>))}
          </nav>
          <div className="side-pie">
            <div className="side-usuario">
              {caja ? <>
                <strong>{caja.nombre}</strong>
                <button className="cambiar-caja" onClick={cambiarCaja}>Cambiar caja</button>
              </> : <>
                <strong>Sin caja</strong>
                <button className="cambiar-caja" onClick={() => setSinCaja(false)}>Elegir caja</button>
              </>}
            </div>
            <RelojLateral />
            <button className="side-salir" onClick={salir}><Icono n="salir" size={22} /> Salir</button>
          </div>
        </aside>
        {menuAbierto && <div className="velo" onClick={() => setMenuAbierto(false)} />}
        <div className="area">
          <div className="topbar">
            <button className="hamb" onClick={() => setMenuAbierto(true)} aria-label="Abrir menú"><Icono n="menu" size={24} /></button>
            <strong>{nombre}</strong>
            {caja && <span className="caja-chip mini"><i className="punto" /> {caja.nombre}</span>}
          </div>
          <main className="contenido">{!caja && ruta === '/' ? <p className="suave">Elige una caja para registrar operaciones.</p> : children}</main>
        </div>
      </div>
    </Ctx.Provider>);
}
