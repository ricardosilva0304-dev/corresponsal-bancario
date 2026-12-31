'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../components/Shell';
import { Icono, iconoProducto } from '../components/Iconos';
import { FechaHora } from '../components/FechaHora';
import { db, ok } from '../lib/supabase';
import { textoSobre } from '../lib/tema';
import { calcular, hora, inicioHoy, leerCodigo, pesos, pitido } from '../lib/utils';

export default function Registrar() {
  const { yo, productos, tarifas, ajustes, tema, cargar, caja } = useApp();
  const activos = productos.filter(p => p.activo);
  const predeterminado = activos.some(p => String(p.id) === ajustes.producto_predeterminado) ? ajustes.producto_predeterminado : '';
  const vacio = () => ({ producto_id: predeterminado, monto: '', referencia: '', codigo: '', vence: '' });
  const [f, setF] = useState(vacio);
  const [clave, setClave] = useState('');
  const [aviso, setAviso] = useState({ tipo: '', texto: '' });
  const [ocupado, setOcupado] = useState(false);
  const [hoy, setHoy] = useState([]);
  const scan = useRef(null);
  const limite = +ajustes.filas_tabla || 50;

  const producto = activos.find(p => String(p.id) === String(f.producto_id));
  const monto = f.monto === '' ? NaN : Number(f.monto);
  const extra = producto && !Number.isNaN(monto) ? calcular(tarifas, producto.id, monto) : undefined;
  const total = typeof extra === 'number' ? monto + extra : null;

  // Solo las operaciones de ESTA caja; se actualiza en tiempo real
  const cargarHoy = useCallback(async () => {
    setHoy(ok(await db.from('transacciones').select('*, perfiles(nombre)')
      .eq('caja_id', caja.id).gte('fecha', inicioHoy()).order('fecha', { ascending: false }).limit(1000)));
  }, [caja.id]);
  useEffect(() => { cargarHoy(); }, [cargarHoy]);
  useEffect(() => {
    const canal = db.channel(`caja-${caja.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transacciones', filter: `caja_id=eq.${caja.id}` }, () => cargarHoy())
      .subscribe();
    return () => { db.removeChannel(canal); };
  }, [caja.id, cargarHoy]);

  const vigentes = hoy.filter(x => !x.anulada);
  const suma = k => vigentes.reduce((a, x) => a + Number(x[k] || 0), 0);
  const totMonto = suma('monto'), totAdic = suma('adicional'), totCobrado = totMonto + totAdic;
  const porProducto = Object.values(vigentes.reduce((m, x) => {
    (m[x.producto] ??= { nombre: x.producto, n: 0, monto: 0, adic: 0 });
    m[x.producto].n++; m[x.producto].monto += +x.monto; m[x.producto].adic += +x.adicional;
    return m;
  }, {}));

  function elegirProducto(p) {
    setF(v => ({ ...v, producto_id: p.id }));
    setAviso({ tipo: 'ok', texto: `${p.nombre} seleccionado. Escanea el recibo o escribe el valor.` });
    scan.current?.focus();
  }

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
        producto_id: producto.id, caja_id: caja.id, monto, referencia: f.referencia.trim() || null,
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

  const bienvenida = yo.nombre ? `Bienvenido, ${yo.nombre}` : 'Bienvenido';
  return (<>
    <section className="hero">
      <div>
        <h1>{bienvenida}</h1>
        <p>{ajustes.mensaje || 'Realiza tus operaciones de forma segura y confiable.'}</p>
      </div>
      <div className="hero-der">
        <span className="en-vivo"><i /> En vivo · {caja.nombre}</span>
        <FechaHora />
      </div>
    </section>

    <section className="acciones" aria-label="Operaciones">
      {activos.map((p, i) => {
        const c = tema.acciones[i % tema.acciones.length];
        return (
          <button key={p.id} type="button" className={`accion ${String(f.producto_id) === String(p.id) ? 'activa' : ''}`}
            style={{ '--c': c, '--ct': textoSobre(c) }} onClick={() => elegirProducto(p)}>
            <Icono n={iconoProducto(p.nombre)} size={36} sw={2.2} />
            <span>{p.nombre}</span>
          </button>);
      })}
      {!activos.length && <p className="suave">No hay productos activos. Agrégalos en Configuración.</p>}
    </section>

    <section className="kpis">
      <div className="kpi" style={{ '--c': 'var(--primario)' }}>
        <span className="kpi-ico"><Icono n="lista" size={24} /></span>
        <div><small>Operaciones hoy</small><b>{vigentes.length}</b></div>
      </div>
      <div className="kpi" style={{ '--c': 'var(--acc4)' }}>
        <span className="kpi-ico"><Icono n="billetera" size={24} /></span>
        <div><small>Valor de recibos</small><b>{pesos(totMonto)}</b></div>
      </div>
      <div className="kpi" style={{ '--c': 'var(--exito)' }}>
        <span className="kpi-ico"><Icono n="monedas" size={24} /></span>
        <div><small>Adicionales</small><b>{pesos(totAdic)}</b></div>
      </div>
      <div className="kpi destacado">
        <span className="kpi-ico"><Icono n="calculadora" size={24} /></span>
        <div><small>Total cobrado</small><b>{pesos(totCobrado)}</b></div>
      </div>
    </section>

    <section className="dos">
      <form className="panel" onSubmit={guardar}>
        <header className="panel-head"><Icono n="codigo" size={20} /> Registrar operación</header>
        <div className="panel-body">
          <div className="escaner">
            <Icono n="codigo" size={26} />
            <input ref={scan} autoFocus placeholder="Escanea el código de barras"
              aria-label="Código de barras" onKeyDown={escanear} />
          </div>
          <p className={`estado ${aviso.tipo}`} aria-live="polite">{aviso.texto || '\u00a0'}</p>

          <div className="rejilla">
            <label>Producto
              <select value={f.producto_id} onChange={e => setF({ ...f, producto_id: e.target.value })}>
                <option value="">Elige…</option>
                {activos.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
              </select></label>
            <label>Valor del recibo
              <input type="number" min="0" step="any" inputMode="numeric" value={f.monto} onChange={e => setF({ ...f, monto: e.target.value })} /></label>
            <label>Referencia
              <input value={f.referencia} onChange={e => setF({ ...f, referencia: e.target.value })} /></label>
          </div>

          <div className="desglose">
            {extra === undefined && <p className="suave">Elige el producto y escribe el valor para ver el total.</p>}
            {extra === null && <p className="error">No hay tarifa configurada para ese valor.</p>}
            {typeof extra === 'number' && <>
              <div><small>Recibo</small><b>{pesos(monto)}</b></div>
              <div><small>Adicional</small><b>{pesos(extra)}</b></div>
              <div className="gran"><small>Total a cobrar</small><b>{pesos(total)}</b></div>
            </>}
          </div>

          <div className="acciones-form">
            <button className="p grande" disabled={ocupado}><Icono n="check" size={20} sw={2.6} /> Registrar operación</button>
            {yo.rol === 'admin' && clave && producto && (
              <button type="button" className="s" onClick={asociar}>Guardar código {clave} en {producto.nombre}</button>)}
            <button type="button" className="s" onClick={() => { setF(vacio()); setClave(''); setAviso({ tipo: '', texto: '' }); scan.current?.focus(); }}>Limpiar</button>
          </div>
        </div>
      </form>

      <aside className="panel">
        <header className="panel-head"><Icono n="calculadora" size={20} /> Resumen de {caja.nombre} hoy</header>
        <div className="panel-body">
          {porProducto.length ? porProducto.map(g => (
            <div className="linea-resumen" key={g.nombre}>
              <div><b>{g.nombre}</b><small>{g.n} {g.n === 1 ? 'operación' : 'operaciones'}</small></div>
              <span>{pesos(g.monto + g.adic)}</span>
            </div>)) : <p className="suave">Aún no hay operaciones hoy.</p>}
          <div className="totales-caja">
            <div><span>Valor de recibos</span><b>{pesos(totMonto)}</b></div>
            <div><span>Adicionales</span><b className="exito-t">{pesos(totAdic)}</b></div>
            <div className="gran"><span>Total cobrado</span><b>{pesos(totCobrado)}</b></div>
          </div>
        </div>
      </aside>
    </section>

    <section className="panel">
      <header className="panel-head">
        <Icono n="lista" size={20} /> Últimas transacciones
        <span className="cuenta">{vigentes.length} válidas{hoy.length > limite ? ` · mostrando ${limite} de ${hoy.length}` : ''}</span>
      </header>
      <div className="tabla-wrap">
        <table className="tabla-resp">
          <thead><tr>
            <th>Hora</th><th>Producto</th><th>Referencia</th>
            <th className="num">Recibo</th><th className="num">Adicional</th><th className="num">Total</th>
            <th>Estado</th>{yo.rol === 'admin' && <th></th>}
          </tr></thead>
          <tbody>
            {hoy.slice(0, limite).map(x => (
              <tr key={x.id} className={x.anulada ? 'anulada' : ''}>
                <td data-label="Hora">{hora(x.fecha)}</td>
                <td data-label="Producto"><span className="chip-prod"><Icono n={iconoProducto(x.producto)} size={16} /> {x.producto}</span></td>
                <td data-label="Referencia">{x.referencia || '—'}</td>
                <td data-label="Recibo" className="num">{pesos(x.monto)}</td>
                <td data-label="Adicional" className="num">{pesos(x.adicional)}</td>
                <td data-label="Total" className="num"><b>{pesos(+x.monto + +x.adicional)}</b></td>
                <td data-label="Estado">{x.anulada
                  ? <span className="chip peligro">Anulada</span>
                  : <span className="chip exito">Válida</span>}</td>
                {yo.rol === 'admin' && <td data-label="">{!x.anulada && <button className="peligro-btn" onClick={() => anular(x.id)}>Anular</button>}</td>}
              </tr>))}
          </tbody>
          <tfoot><tr>
            <th colSpan={3}>Total del día</th>
            <th className="num">{pesos(totMonto)}</th>
            <th className="num">{pesos(totAdic)}</th>
            <th className="num">{pesos(totCobrado)}</th>
            <th colSpan={yo.rol === 'admin' ? 2 : 1}></th>
          </tr></tfoot>
        </table>
      </div>
      {!hoy.length && <p className="suave vacio">Aún no hay servicios registrados hoy.</p>}
    </section>
  </>);
}
