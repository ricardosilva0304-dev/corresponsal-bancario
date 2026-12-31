'use client';
import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../../components/Shell';
import { Icono } from '../../components/Iconos';
import { db, ok } from '../../lib/supabase';
import { dia } from '../../lib/utils';
import { BASE, NOMBRES_ACCION, PRESETS, aplicarTema } from '../../lib/tema';
import { Tarifas } from './Tarifas';

// Tablas con formularios genéricos: columna, etiqueta, tipo
const T = {
  Cajas: { icono: 'pantalla', tabla: 'cajas', cols: [['nombre', 'Nombre de la caja']] },
  'Tarifas por monto': { icono: 'monedas', tabla: 'tarifas', editor: true, crear: true, borrar: true, cols: [['producto_id', 'Producto', 'p'], ['desde', 'Desde $', 'n'], ['hasta', 'Hasta $ (vacío: sin límite)', 'n'], ['valor', 'Adicional fijo $', 'n'], ['porcentaje', 'Más %', 'n']] },
  Productos: { icono: 'lista', tabla: 'productos', crear: true, borrar: true, cols: [['nombre', 'Nombre'], ['categoria', 'Categoría'], ['codigo_barras', 'Código de empresa (GS1)'], ['activo', 'Activo', 'b']] },
  Usuarios: { icono: 'usuario', tabla: 'perfiles', cols: [['nombre', 'Nombre'], ['rol', 'Rol', 'r'], ['activo', 'Activo', 'b']] },
  Operaciones: { icono: 'recibo', tabla: 'transacciones', borrar: true, cols: [['monto', 'Monto', 'n'], ['adicional', 'Adicional', 'n'], ['referencia', 'Referencia'], ['nota', 'Nota'], ['anulada', 'Anulada', 'b']] },
};
const SECCIONES = [
  ['Apariencia', 'ajustes'], ['Negocio', 'banco'], ['Operación', 'codigo'],
  ...Object.entries(T).map(([n, v]) => [n, v.icono]),
  ['Copia de seguridad', 'bajar'],
];

const CAMPOS_COLOR = [
  ['primario', 'Color principal (encabezado y botones)'],
  ['acento', 'Color de resalte (recuadro de escaneo)'],
  ['fondo', 'Fondo de la página'],
  ['superficie', 'Tarjetas, tablas y campos'],
  ['texto', 'Texto principal'],
  ['suave', 'Texto secundario'],
  ['borde', 'Bordes y líneas'],
  ['exito', 'Color de éxito (ingresos y confirmaciones)'],
  ['peligro', 'Color de alerta (anulaciones y errores)'],
];

const CAMPOS_SIDE = [
  ['side_fondo', 'Fondo del menú'], ['side_texto', 'Texto del menú'],
  ['side_activo', 'Opción activa'], ['side_acento', 'Acento (reloj y salir)'],
];

function Apariencia() {
  const { tema: guardado, cargar } = useApp();
  const [t, setT] = useState(guardado);
  const [msg, setMsg] = useState('');
  const cambiar = cambios => { const n = { ...t, ...cambios }; setT(n); aplicarTema(n); setMsg(''); };
  const colorAccion = (i, c) => { const a = [...t.acciones]; a[i] = c; cambiar({ acciones: a }); };
  async function guardar() {
    try {
      ok(await db.from('ajustes').upsert({ clave: 'tema', valor: JSON.stringify(t) }));
      setMsg('Apariencia guardada. Se aplica a todos los usuarios.');
      cargar();
    } catch { /* ok() ya mostró el error */ }
  }
  const descartar = () => { setT(guardado); aplicarTema(guardado); setMsg(''); };
  return (<>
    <section className="card">
      <h2 className="titulo"><Icono n="ajustes" size={22} /> Tema y colores</h2>
      <p className="suave">Los cambios se ven al momento en toda la aplicación. Presiona «Guardar apariencia» para aplicarlos a todos los usuarios.</p>

      <h3>Temas listos</h3>
      <div className="fila">
        {Object.keys(PRESETS).map(n => <button key={n} onClick={() => cambiar({ ...PRESETS[n], preset: n })}>{n}</button>)}
      </div>

      <h3>Colores generales</h3>
      <div className="rejilla">
        {CAMPOS_COLOR.map(([k, et]) => (
          <label key={k}>{et}
            <span className="color"><input type="color" value={t[k]} onChange={e => cambiar({ [k]: e.target.value })} /><code>{t[k]}</code></span>
          </label>))}
      </div>

      <h3>Menú lateral</h3>
      <div className="rejilla">
        {CAMPOS_SIDE.map(([k, et]) => (
          <label key={k}>{et}
            <span className="color"><input type="color" value={t[k]} onChange={e => cambiar({ [k]: e.target.value })} /><code>{t[k]}</code></span>
          </label>))}
      </div>

      <h3>Colores de los botones de operación</h3>
      <div className="rejilla">
        {t.acciones.map((c, i) => (
          <label key={i}>{NOMBRES_ACCION[i]}
            <span className="color"><input type="color" value={c} onChange={e => colorAccion(i, e.target.value)} /><code>{c}</code></span>
          </label>))}
      </div>
    </section>

    <section className="card">
      <h2 className="titulo"><Icono n="grafico" size={22} /> Forma y tipografía</h2>
      <div className="rejilla">
        <label>Esquinas redondeadas: {t.radio} px
          <input type="range" min="0" max="28" value={t.radio} onChange={e => cambiar({ radio: +e.target.value })} /></label>
        <label>Tamaño de letra: {t.tamano} px
          <input type="range" min="12" max="22" value={t.tamano} onChange={e => cambiar({ tamano: +e.target.value })} /></label>
        <label>Ancho máximo del contenido: {t.ancho} px
          <input type="range" min="700" max="1800" step="20" value={t.ancho} onChange={e => cambiar({ ancho: +e.target.value })} /></label>
        <label>Densidad
          <select value={t.densidad} onChange={e => cambiar({ densidad: e.target.value })}>
            <option value="compacta">Compacta</option><option value="normal">Normal</option><option value="amplia">Amplia</option>
          </select></label>
      </div>
    </section>

    <section className="card">
      <h2 className="titulo"><Icono n="ajustes" size={22} /> Opciones</h2>
      <div className="rejilla">
        <label className="casilla"><input type="checkbox" checked={t.rayas} onChange={e => cambiar({ rayas: e.target.checked })} /> Filas alternadas en las tablas</label>
        <label className="casilla"><input type="checkbox" checked={t.mostrar_logo} onChange={e => cambiar({ mostrar_logo: e.target.checked })} /> Mostrar logo en el encabezado</label>
        <label className="ancho">Dirección del logo (https://…)
          <input value={t.logo} placeholder="https://…/logo.png" onChange={e => cambiar({ logo: e.target.value.trim() })} /></label>
      </div>
      <p className="fila acciones-form">
        <button className="p" onClick={guardar}><Icono n="check" size={18} sw={2.6} /> Guardar apariencia</button>
        <button onClick={descartar}>Descartar cambios</button>
        <button className="peligro-btn" onClick={() => cambiar({ ...BASE })}>Restablecer tema original</button>
      </p>
      {msg && <p className="estado ok">{msg}</p>}
    </section>
  </>);
}

const CAMPOS_NEGOCIO = [
  ['nombre_negocio', 'Nombre del negocio'], ['subtitulo', 'Subtítulo (bajo el nombre)'],
  ['nit', 'NIT'], ['direccion', 'Dirección'], ['telefono', 'Teléfono'],
  ['mensaje', 'Mensaje para los cajeros (aparece en Registrar)'],
];

function Negocio() {
  const { ajustes, cargar } = useApp();
  const [v, setV] = useState(() => Object.fromEntries(CAMPOS_NEGOCIO.map(([k]) => [k, ajustes[k] ?? ''])));
  const [msg, setMsg] = useState('');
  async function guardar(e) {
    e.preventDefault();
    try {
      ok(await db.from('ajustes').upsert(CAMPOS_NEGOCIO.map(([k]) => ({ clave: k, valor: v[k].trim() }))));
      setMsg('Datos del negocio guardados.'); cargar();
    } catch { /* ok() ya mostró el error */ }
  }
  return (
    <form className="card" onSubmit={guardar}>
      <h2 className="titulo"><Icono n="banco" size={22} /> Datos del negocio</h2>
      <div className="rejilla">
        {CAMPOS_NEGOCIO.map(([k, et]) => (
          <label key={k} className={k === 'mensaje' ? 'ancho' : ''}>{et}
            {k === 'mensaje'
              ? <textarea rows={2} value={v[k]} onChange={e => setV({ ...v, [k]: e.target.value })} />
              : <input value={v[k]} onChange={e => setV({ ...v, [k]: e.target.value })} />}
          </label>))}
      </div>
      <p className="fila acciones-form"><button className="p"><Icono n="check" size={18} sw={2.6} /> Guardar datos</button></p>
      {msg && <p className="estado ok">{msg}</p>}
    </form>
  );
}

function Operacion() {
  const { ajustes, productos, cargar } = useApp();
  const [v, setV] = useState(() => ({
    sonido: ajustes.sonido ?? 'no',
    confirmar: ajustes.confirmar ?? 'no',
    producto_predeterminado: ajustes.producto_predeterminado ?? '',
    filas_tabla: ajustes.filas_tabla ?? '50',
  }));
  const [msg, setMsg] = useState('');
  async function guardar(e) {
    e.preventDefault();
    try {
      ok(await db.from('ajustes').upsert(Object.entries(v).map(([clave, valor]) => ({ clave, valor: String(valor) }))));
      setMsg('Configuración de operación guardada.'); cargar();
    } catch { /* ok() ya mostró el error */ }
  }
  return (
    <form className="card" onSubmit={guardar}>
      <h2 className="titulo"><Icono n="codigo" size={22} /> Operación en caja</h2>
      <div className="rejilla">
        <label>Sonido al registrar
          <select value={v.sonido} onChange={e => setV({ ...v, sonido: e.target.value })}>
            <option value="si">Sí</option><option value="no">No</option></select></label>
        <label>Pedir confirmación antes de registrar
          <select value={v.confirmar} onChange={e => setV({ ...v, confirmar: e.target.value })}>
            <option value="si">Sí</option><option value="no">No</option></select></label>
        <label>Producto preseleccionado
          <select value={v.producto_predeterminado} onChange={e => setV({ ...v, producto_predeterminado: e.target.value })}>
            <option value="">Ninguno</option>
            {productos.filter(p => p.activo).map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select></label>
        <label>Filas visibles en la tabla de hoy
          <input type="number" min="10" max="500" value={v.filas_tabla} onChange={e => setV({ ...v, filas_tabla: e.target.value })} /></label>
      </div>
      <p className="fila acciones-form"><button className="p"><Icono n="check" size={18} sw={2.6} /> Guardar operación</button></p>
      {msg && <p className="estado ok">{msg}</p>}
    </form>
  );
}

function Respaldo() {
  const [msg, setMsg] = useState('');
  async function exportar() {
    try {
      const [a, p, t] = await Promise.all([db.from('ajustes').select(), db.from('productos').select(), db.from('tarifas').select()]);
      const blob = new Blob([JSON.stringify({ exportado: new Date().toISOString(), ajustes: ok(a), productos: ok(p), tarifas: ok(t) }, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const enlace = document.createElement('a');
      enlace.href = url; enlace.download = `configuracion_${dia(Date.now())}.json`; enlace.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMsg('Configuración descargada.');
    } catch { /* ok() ya mostró el error */ }
  }
  return (
    <section className="card">
      <h2 className="titulo"><Icono n="bajar" size={22} /> Copia de seguridad</h2>
      <p className="suave">Descarga en un archivo JSON la apariencia, los datos del negocio, los productos y las tarifas.</p>
      <p className="fila"><button className="p" onClick={exportar}><Icono n="bajar" size={18} /> Descargar configuración (JSON)</button></p>
      {msg && <p className="estado ok">{msg}</p>}
    </section>
  );
}

export default function Configuracion() {
  const { yo, productos, cargar } = useApp();
  const [sel, setSel] = useState('Apariencia');
  const G = T[sel] || {};
  const { tabla, cols, crear, borrar } = G;
  const pk = G.pk ?? 'id';
  const [datos, setDatos] = useState({ sel: '', filas: [] });
  const leer = useCallback(async () => {
    if (!tabla) return;
    let q = db.from(tabla).select();
    q = tabla === 'transacciones' ? q.order('fecha', { ascending: false }).limit(50) : q.order(pk);
    setDatos({ sel, filas: ok(await q) });
  }, [sel, tabla, pk]);
  useEffect(() => { leer(); }, [leer]);
  if (yo.rol !== 'admin') return <p>Solo para administradores.</p>;

  async function enviar(e, id) {
    e.preventDefault();
    const form = e.target, accion = e.nativeEvent.submitter?.value;
    const obj = Object.fromEntries(new FormData(form));
    for (const [k, , t] of cols) if (obj[k] === '' && (t === 'n' || k === 'codigo_barras')) obj[k] = k === 'hasta' || k === 'codigo_barras' ? null : 0;
    try {
      if (accion === 'x') {
        if (!confirm('¿Eliminar este registro? No se puede deshacer.')) return;
        ok(await db.from(tabla).delete().eq(pk, id));
      } else ok(await (id ? db.from(tabla).update(obj).eq(pk, id) : db.from(tabla).insert(obj)));
      if (!id) form.reset();
      await leer(); cargar();
    } catch { /* ok() ya mostró el error */ }
  }
  async function crearUsuario(e) {
    e.preventDefault();
    const form = e.target;
    const { data } = await db.auth.getSession();
    const r = await fetch('/api/usuarios', { method: 'POST', headers: { Authorization: `Bearer ${data.session.access_token}` }, body: JSON.stringify(Object.fromEntries(new FormData(form))) });
    if (!r.ok) return alert((await r.json()).error);
    form.reset(); leer();
  }
  const opciones = { b: [['true', 'Sí'], ['false', 'No']], r: [['cajero', 'Cajero'], ['admin', 'Administrador']], p: productos.map(p => [p.id, p.nombre]) };
  const fila = (d, id) => (
    <form key={`${sel}-${id ?? 'n'}`} className="fila fila-reg" onSubmit={e => enviar(e, id)}>
      {tabla === 'transacciones' && <b>#{d.id} {d.producto}</b>}
      {cols.map(([k, et, t]) => <label key={k}>{et}
        {opciones[t] ? <select name={k} defaultValue={String(d[k] ?? opciones[t][0]?.[0])}>{opciones[t].map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
          : <input name={k} type={t === 'n' ? 'number' : 'text'} step="any" min="0" defaultValue={d[k] ?? ''} />}
      </label>)}
      <button className="p">{id ? 'Guardar' : 'Agregar'}</button>
      {id && borrar && <button value="x" className="peligro-btn">Eliminar</button>}
    </form>);

  return (
    <div className="cfg">
      <nav className="cfg-menu" aria-label="Secciones de configuración">
        {SECCIONES.map(([n, ic]) => (
          <button key={n} className={n === sel ? 'activo' : ''} onClick={() => setSel(n)}>
            <Icono n={ic} size={18} /> {n}
          </button>))}
      </nav>
      <div className="cfg-body">
        {sel === 'Apariencia' && <Apariencia />}
        {sel === 'Negocio' && <Negocio />}
        {sel === 'Operación' && <Operacion />}
        {sel === 'Copia de seguridad' && <Respaldo />}
        {sel === 'Tarifas por monto' && <Tarifas productos={productos} cargar={cargar} />}
        {tabla && !G.editor && (
          <section className="card">
            {crear && <><h3>Agregar</h3>{fila({ desde: 0, valor: 0, porcentaje: 0, categoria: 'Recaudo' })}<hr /></>}
            {tabla === 'perfiles' && <form className="fila fila-reg" onSubmit={crearUsuario}>
              <label>Correo<input name="email" type="email" required /></label>
              <label>Contraseña<input name="password" type="password" minLength={8} required /></label>
              <label>Tipo de usuario<select name="rol" defaultValue="cajero"><option value="cajero">Cajero</option><option value="admin">Administrador</option></select></label>
              <button className="p">Crear usuario</button></form>}
            {datos.sel === sel && datos.filas.filter(d => !(tabla === 'perfiles' && d.id === yo.id)).map(d => fila(d, d[pk]))}
          </section>)}
      </div>
    </div>
  );
}
