'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../components/Shell';
import { db, ok } from '../lib/supabase';
import { calcular, hora, inicioHoy, leerCodigo, pesos, pitido, dia } from '../lib/utils';

export default function Registrar() {
  const { yo, productos, tarifas, ajustes, cargar } = useApp();
  const activos = productos.filter(p => p.activo);
  const predeterminado = activos.some(p => String(p.id) === ajustes.producto_predeterminado) ? ajustes.producto_predeterminado : '';
  const vacio = () => ({ producto_id: predeterminado, monto: '', referencia: '', codigo: '', vence: '' });
  const [f, setF] = useState(vacio);
  const [clave, setClave] = useState('');           // código leído que aún no está asociado a un producto
  const [aviso, setAviso] = useState({ tipo: '', texto: '' });
  const [ocupado, setOcupado] = useState(false);
  const [hoy, setHoy] = useState([]);
  const scan = useRef(null);
  const limite = +ajustes.filas_tabla || 50;

  const producto = activos.find(p => String(p.id) === String(f.producto_id));
  const monto = f.monto === '' ? NaN : Number(f.monto);
  const extra = producto && !Number.isNaN(monto) ? calcular(tarifas, producto.id, monto) : undefined;
  const total = typeof extra === 'number' ? monto + extra : null;

  const cargarHoy = useCallback(async () => {
    setHoy(ok(await db.from('transacciones').select('*, perfiles(nombre)')
      .gte('fecha', inicioHoy()).order('fecha', { ascending: false }).limit(1000)));
  }, []);
  useEffect(() => { cargarHoy(); }, [cargarHoy]);

  const vigentes = hoy.filter(x => !x.anulada);
  const suma = k => vigentes.reduce((a, x) => a + Number(x[k] || 0), 0);
  const totMonto = suma('monto'), totAdic = suma('adicional'), totCobrado = totMonto + totAdic;

  function escanear(e) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const codigo = e.target.value.trim();
    e.target.value = '';
    if (!codigo) return;
    const d = leerCodigo(codigo);
    const p = activos.find(x => x.codigo_barras && x.codigo_barras === d.clave);
    setF({ producto_id: p ? p.id : '', monto: d.valor ?? '', referencia: d.ref ?? '', codigo, vence: d.fecha ?? '' });
    setClave(p ? '' : d.clave);
    let texto = p ? `Detectado: ${p.nombre}` : `Código no reconocido (${d.clave}). Elige el producto.`;
    if (d.valor != null) texto += ` · valor del recibo ${pesos(d.valor)}`;
    if (d.fecha) texto += ` · vence ${d.fecha}`;
    setAviso({ tipo: p ? 'ok' : 'alerta', texto });
  }

  async function guardar(e) {
    e?.preventDefault();
    if (!producto) return setAviso({ tipo: 'error', texto: 'Elige el producto.' });
    if (!(monto > 0)) return setAviso({ tipo: 'error', texto: 'Escribe el valor del recibo (mayor que cero).' });
    if (extra === null) return setAviso({ tipo: 'error', texto: 'No hay tarifa configurada para ese monto.' });
    if (ajustes.confirmar === 'si' && !confirm(`¿Registrar ${producto.nombre}?\n\nRecibo: ${pesos(monto)}\nAdicional: ${pesos(extra)}\nTotal: ${pesos(total)}`)) return;
    setOcupado(true);
    try {
      const r = ok(await db.from('transacciones').insert({
        producto_id: producto.id, monto, referencia: f.referencia.trim() || null,
        codigo: f.codigo || null, nota: f.vence ? `Vence ${f.vence}` : null,
      }).select().single());
      if (ajustes.sonido === 'si') pitido();
      setAviso({ tipo: 'ok', texto: `Registrado: ${r.producto} · recibo ${pesos(r.monto)} · adicional ${pesos(r.adicional)} · total ${pesos(+r.monto + +r.adicional)}` });
      setF(vacio()); setClave('');
      scan.current?.focus();
      cargarHoy();
    } catch { /* ok() ya mostró el error */ }
    finally { setOcupado(false); }
  }

  async function asociar() {
    try {
      ok(await db.from('productos').update({ codigo_barras: clave }).eq('id', producto.id));
      setAviso({ tipo: 'ok', texto: `Código ${clave} guardado en ${producto.nombre}. Los próximos recibos se reconocerán solos.` });
      setClave(''); cargar();
    } catch { /* ok() ya mostró el error */ }
  }

  async function anular(id) {
    if (!confirm('¿Anular esta operación? Dejará de sumar en los totales.')) return;
    try { ok(await db.from('transacciones').update({ anulada: true }).eq('id', id)); cargarHoy(); }
    catch { /* ok() ya mostró el error */ }
  }

  return (<>
    <section className="resumen">
      <div className="tarjeta"><span>Operaciones hoy</span><b>{vigentes.length}</b></div>
      <div className="tarjeta"><span>Valor de recibos</span><b>{pesos(totMonto)}</b></div>
      <div className="tarjeta"><span>Adicionales</span><b>{pesos(totAdic)}</b></div>
      <div className="tarjeta destacada"><span>Total cobrado</span><b>{pesos(totCobrado)}</b></div>
    </section>

    {ajustes.mensaje && <p className="aviso-info">{ajustes.mensaje}</p>}

    <form className="card" onSubmit={guardar}>
      <input ref={scan} className="scan" autoFocus placeholder="Escanea el código de barras y presiona Enter" onKeyDown={escanear} />
      <p className={`estado ${aviso.tipo}`} aria-live="polite">{aviso.texto || '\u00a0'}</p>
      <div className="fila">
        <label>Producto
          <select value={f.producto_id} onChange={e => setF({ ...f, producto_id: e.target.value })}>
            <option value="">Elige…</option>
            {activos.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select></label>
        <label>Valor del recibo
          <input type="number" min="0" step="any" value={f.monto} onChange={e => setF({ ...f, monto: e.target.value })} /></label>
        <label>Referencia
          <input value={f.referencia} onChange={e => setF({ ...f, referencia: e.target.value })} /></label>
      </div>
      <div className="desglose">
        {extra === undefined && <span className="suave">Elige el producto y escribe el valor para ver el total</span>}
        {extra === null && <span className="error">No hay tarifa configurada para ese valor</span>}
        {typeof extra === 'number' && <>
          <span>Recibo <b>{pesos(monto)}</b></span>
          <span>Adicional corresponsal <b>{pesos(extra)}</b></span>
          <span className="gran">Total a cobrar <b>{pesos(total)}</b></span>
        </>}
      </div>
      <div className="fila">
        <button className="p grande" disabled={ocupado}>Registrar operación</button>
        {yo.rol === 'admin' && clave && producto && (
          <button type="button" onClick={asociar}>Guardar código {clave} en {producto.nombre}</button>)}
        <button type="button" onClick={() => { setF(vacio()); setClave(''); setAviso({ tipo: '', texto: '' }); scan.current?.focus(); }}>Limpiar</button>
      </div>
    </form>

    <section className="card">
      <div className="cabecera-tabla">
        <h2>Servicios de hoy</h2>
        <span className="suave">{dia(Date.now())} · hora de Colombia</span>
      </div>
      <div className="tabla-wrap">
        <table>
          <thead><tr>
            <th>Hora</th><th>Producto</th><th>Referencia</th>
            <th className="num">Recibo</th><th className="num">Adicional</th><th className="num">Total</th>
            <th>Cajero</th><th>Estado</th>{yo.rol === 'admin' && <th></th>}
          </tr></thead>
          <tbody>
            {hoy.slice(0, limite).map(x => (
              <tr key={x.id} className={x.anulada ? 'anulada' : ''}>
                <td>{hora(x.fecha)}</td>
                <td>{x.producto}</td>
                <td>{x.referencia || '—'}</td>
                <td className="num">{pesos(x.monto)}</td>
                <td className="num">{pesos(x.adicional)}</td>
                <td className="num"><b>{pesos(+x.monto + +x.adicional)}</b></td>
                <td>{x.perfiles?.nombre || '—'}</td>
                <td>{x.anulada ? <span className="chip peligro">Anulada</span> : <span className="chip exito">Válida</span>}</td>
                {yo.rol === 'admin' && <td>{!x.anulada && <button className="peligro-btn" onClick={() => anular(x.id)}>Anular</button>}</td>}
              </tr>))}
          </tbody>
          <tfoot><tr>
            <th colSpan={3}>
              Total del día ({vigentes.length} válidas{hoy.length > limite ? `, mostrando ${limite} de ${hoy.length}` : ''})
            </th>
            <th className="num">{pesos(totMonto)}</th>
            <th className="num">{pesos(totAdic)}</th>
            <th className="num">{pesos(totCobrado)}</th>
            <th colSpan={yo.rol === 'admin' ? 3 : 2}></th>
          </tr></tfoot>
        </table>
      </div>
      {!hoy.length && <p className="suave">Aún no hay servicios registrados hoy.</p>}
    </section>
  </>);
}
