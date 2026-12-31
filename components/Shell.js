'use client';
import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { db, ok } from '../lib/supabase';
import { aplicarTema, combinar } from '../lib/tema';
import { cajaGuardada, guardarCaja, sesionDispositivo } from '../lib/caja';
import { Icono } from './Iconos';
import { RelojLateral } from './FechaHora';
import { CajaPicker } from './Cajas';

const Ctx = createContext({});
export const useApp = () => useContext(Ctx);
const CACHE = 'corresponsal-tema';
const NOMBRE_DEFECTO = 'Multipagos';
const LATIDO_MS = 20000; // cada 20 s el equipo confirma que sigue en su caja

function Acceso({ onEntrar }) {
  const [ver, setVer] = useState(false);
  return (
    <div className="acceso">
      <section className="acceso-marca">
        <div className="acceso-marca-in">
          <div className="logo-grande"><Icono n="banco" size={40} sw={1.8} /></div>
          <h1>Multipagos</h1>
          <p>Corresponsal bancario. Realiza tus operaciones de forma segura y confiable.</p>
          <ul>
            <li><Icono n="codigo" size={18} /> Lectura automática de códigos de barras</li>
            <li><Icono n="monedas" size={18} /> Adicionales y totales al instante</li>
            <li><Icono n="candado" size={18} /> Acceso protegido por usuario</li>
          </ul>
        </div>
        <span className="burbuja b1" /><span className="burbuja b2" />
      </section>
      <section className="acceso-form">
        <form className="login-card" onSubmit={onEntrar}>
          <h2>Iniciar sesión</h2>
          <p className="suave">Solo se pide una vez en este equipo. Después eliges tu caja.</p>
          <label className="campo">Correo
            <span className="entrada"><Icono n="sobre" size={20} />
              <input name="email" type="email" required autoComplete="email" placeholder="tu@correo.com" /></span>
          </label>
          <label className="campo">Contraseña
            <span className="entrada"><Icono n="candado" size={20} />
              <input name="password" type={ver ? 'text' : 'password'} minLength={8} required autoComplete="current-password" placeholder="Mínimo 8 caracteres" />
              <button type="button" className="ver" onClick={() => setVer(v => !v)}>{ver ? 'Ocultar' : 'Ver'}</button></span>
          </label>
          <button className="p bloque">Entrar</button>
          <button value="nuevo" className="s bloque">Crear cuenta</button>
        </form>
      </section>
    </div>);
}

export default function Shell({ children }) {
  const [s, set] = useState({ cargando: true });
  const [tema, setTema] = useState(() => {
    try { return combinar(localStorage.getItem(CACHE)); } catch { return combinar(''); }
  });
  const [sesion, setSesion] = useState('');
  const [caja, setCaja] = useState(null);       // { id, nombre } de la caja que ocupa este equipo
  const [cajaLista, setCajaLista] = useState(false);
  const [menuAbierto, setMenuAbierto] = useState(false);
  const ruta = usePathname();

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
  async function entrar(e) {
    e.preventDefault();
    const nuevo = e.nativeEvent.submitter?.value === 'nuevo';
    const cred = Object.fromEntries(new FormData(e.target));
    try {
      ok(await (nuevo ? db.auth.signUp(cred) : db.auth.signInWithPassword(cred)));
      if (nuevo) alert('Cuenta creada. Revisa tu correo si te pide confirmación.');
      cargar();
    } catch { /* ok() ya mostró el error */ }
  }
  const salir = async () => {
    await liberarCaja();
    guardarCaja(null); setCaja(null); setCajaLista(false);
    await db.auth.signOut();
    set({});
  };

  if (s.cargando) return <div className="cargando"><span className="spinner" /> Cargando…</div>;
  if (!s.yo) return <Acceso onEntrar={entrar} />;
  if (!s.yo.activo) return (
    <div className="acceso">
      <div className="card centro">
        <Icono n="alerta" size={44} />
        <h2>Cuenta pendiente</h2>
        <p className="suave">Tu cuenta está pendiente de activación por el administrador.</p>
        <button onClick={salir}>Salir</button>
      </div>
    </div>);
  if (!cajaLista) return <div className="cargando"><span className="spinner" /> Preparando caja…</div>;
  if (!caja) return <CajaPicker sesion={sesion} operador={operador} onElegir={c => { guardarCaja(c); setCaja(c); }} onSalir={salir} />;

  const nombre = s.ajustes.nombre_negocio || NOMBRE_DEFECTO;
  const menu = [['/', 'Registrar', 'codigo'], ['/reportes', 'Reportes', 'grafico']];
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
            <div>
              <strong>{nombre}</strong>
              <small>Corresponsal bancario</small>
            </div>
          </div>
          <nav className="side-nav">
            {menu.map(([h, n, ic]) => (
              <Link key={h} href={h} className={ruta === h ? 'activo' : ''}>
                <Icono n={ic} size={22} /><span>{n}</span>
              </Link>))}
          </nav>
          <div className="side-pie">
            <div className="side-usuario">
              <span className="caja-chip"><i className="punto" /> {caja.nombre}</span>
              <button className="cambiar-caja" onClick={cambiarCaja}>Cambiar de caja</button>
              <small>{operador} · {rolTxt}</small>
            </div>
            <RelojLateral />
            <button className="side-salir" onClick={salir}><Icono n="salir" size={20} /> Salir</button>
          </div>
        </aside>
        {menuAbierto && <div className="velo" onClick={() => setMenuAbierto(false)} />}
        <div className="area">
          <div className="topbar">
            <button className="hamb" onClick={() => setMenuAbierto(true)} aria-label="Abrir menú"><Icono n="menu" size={24} /></button>
            <strong>{nombre}</strong>
            <span className="caja-chip mini"><i className="punto" /> {caja.nombre}</span>
          </div>
          <main className="contenido">{children}</main>
        </div>
      </div>
    </Ctx.Provider>);
}
