'use client';
import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../../components/Shell';
import { db, ok } from '../../lib/supabase';

// columna, etiqueta, tipo
const T = {
  'Tarifas por monto': { tabla: 'tarifas', crear: true, borrar: true, cols: [['producto_id', 'Producto', 'p'], ['desde', 'Desde $', 'n'], ['hasta', 'Hasta $ (vacío: sin límite)', 'n'], ['valor', 'Adicional fijo $', 'n'], ['porcentaje', 'Más %', 'n']] },
  Productos: { tabla: 'productos', crear: true, borrar: true, cols: [['nombre', 'Nombre'], ['categoria', 'Categoría'], ['codigo_barras', 'Código de empresa o barras'], ['activo', 'Activo', 'b']] },
  Usuarios: { tabla: 'perfiles', cols: [['nombre', 'Nombre'], ['rol', 'Rol', 'r'], ['activo', 'Activo', 'b']] },
  Operaciones: { tabla: 'transacciones', borrar: true, cols: [['monto', 'Monto', 'n'], ['adicional', 'Adicional', 'n'], ['referencia', 'Referencia'], ['nota', 'Nota'], ['anulada', 'Anulada', 'b']] },
  Negocio: { tabla: 'ajustes', pk: 'clave', cols: [['valor', 'Valor']] },
};

export default function Configuracion() {
  const { yo, productos, cargar } = useApp();
  const [sel, setSel] = useState('Tarifas por monto');
  const [datos, setDatos] = useState({ sel: '', filas: [] });
  const { tabla, cols, crear, borrar, pk = 'id' } = T[sel];
  const leer = useCallback(async () => {
    let q = db.from(tabla).select();
    q = tabla === 'transacciones' ? q.order('fecha', { ascending: false }).limit(50) : q.order(pk);
    setDatos({ sel, filas: ok(await q) });
  }, [sel, tabla, pk]);
  useEffect(() => { leer(); }, [leer]);
  if (yo.rol !== 'admin') return <p>Solo para administradores.</p>;

  async function enviar(e, id) {
    e.preventDefault();
    const form = e.target, accion = e.nativeEvent.submitter.value;
    const obj = Object.fromEntries(new FormData(form));
    for (const [k, , t] of cols) if (obj[k] === '' && (t === 'n' || k === 'codigo_barras')) obj[k] = k === 'hasta' || k === 'codigo_barras' ? null : 0;
    if (accion === 'x') {
      if (!confirm('¿Eliminar este registro? No se puede deshacer.')) return;
      ok(await db.from(tabla).delete().eq(pk, id));
    } else ok(await (id ? db.from(tabla).update(obj).eq(pk, id) : db.from(tabla).insert(obj)));
    if (!id) form.reset();
    await leer(); cargar();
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
    <form key={`${sel}-${id ?? 'n'}`} className="fila" onSubmit={e => enviar(e, id)}>
      {tabla === 'ajustes' && <b>{d.clave}</b>}
      {tabla === 'transacciones' && <b>#{d.id} {d.producto}</b>}
      {cols.map(([k, et, t]) => <label key={k}>{et}
        {opciones[t] ? <select name={k} defaultValue={String(d[k] ?? opciones[t][0]?.[0])}>{opciones[t].map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
          : <input name={k} type={t === 'n' ? 'number' : 'text'} step="any" min="0" defaultValue={d[k] ?? ''} />}
      </label>)}
      <button className="p">{id ? 'Guardar' : 'Agregar'}</button>
      {id && borrar && <button value="x">Eliminar</button>}
    </form>);

  return (<>
    <div className="fila">{Object.keys(T).map(n => <button key={n} className={n === sel ? 'p' : ''} onClick={() => setSel(n)}>{n}</button>)}</div>
    <section className="card">
      {crear && <><h3>Agregar</h3>{fila({ desde: 0, valor: 0, porcentaje: 0, categoria: 'Recaudo' })}<hr /></>}
      {tabla === 'perfiles' && <form className="fila" onSubmit={crearUsuario}>
        <label>Correo<input name="email" type="email" required /></label>
        <label>Contraseña<input name="password" type="password" minLength={8} required /></label>
        <button className="p">Crear cajero</button></form>}
      {datos.sel === sel && datos.filas.filter(d => !(tabla === 'perfiles' && d.id === yo.id)).map(d => fila(d, d[pk]))}
    </section>
  </>);
}
