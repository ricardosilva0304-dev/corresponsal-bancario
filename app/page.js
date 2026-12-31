'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../components/Shell';
import { Icono, iconoProducto } from '../components/Iconos';
import { FechaHora } from '../components/FechaHora';
import { db, ok } from '../lib/supabase';
import { calcular, hora, inicioHoy, leerCodigo, pesos, pitido } from '../lib/utils';

const BILLETES = [2000, 5000, 10000, 20000, 50000, 100000];
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// Un lector de código de barras manda la lectura completa; una persona escribe texto
const esCodigo = v => /\x1d/.test(v) || /^\](C1|I2)/.test(v) || /^\(\d{2,4}\)/.test(v) || /^\d{14,}$/.test(v);

export default function Registrar() {
  const { yo, productos, tarifas, ajustes, cargar, caja } = useApp();
  const activos = productos.filter(p => p.activo);
  const vacio = () => ({ producto_id: '', monto: '', referencia: '', codigo: '', vence: '', recibido: '' });
  const [f, setF] = useState(vacio);
  const [busq, setBusq] = useState('');
  const [clave, setClave] = useState('');
  const [aviso, setAviso] = useState({ tipo: '', texto: '' });
  const [ocupado, setOcupado] = useState(false);
  const [hoy, setHoy] = useState([]);
  const buscador = useRef(null);
  const valorRef = useRef(null);
  const limite = +ajustes.filas_tabla || 50;

  const producto = activos.find(p => String(p.id) === String(f.producto_id));
  const monto = f.monto === '' ? NaN : Number(f.monto);
  const extra = producto && !Number.isNaN(monto) && monto > 0 ? calcular(tarifas, producto.id, monto) : undefined;
  const total = typeof extra === 'number' ? monto + extra : null;
  const recibido = f.recibido === '' ? NaN : Number(f.recibido);
  const vuelta = total !== null && !Number.isNaN(recibido) ? recibido - total : null;

  const sugerencias = busq.trim() && !esCodigo(busq.trim())
    ? activos.filter(p => norm(p.nombre).includes(norm(busq.trim()))).slice(0, 6) : [];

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

  useEffect(() => { buscador.current?.focus(); }, []);

  const vigentes = hoy.filter(x => !x.anulada);
  const suma = k => vigentes.reduce((a, x) => a + Number(x[k] || 0), 0);
  const totMonto = suma('monto'), totAdic = suma('adicional'), totCobrado = totMonto + totAdic;
  const porProducto = Object.values(vigentes.reduce((m, x) => {
    (m[x.producto] ??= { nombre: x.producto, n: 0, monto: 0, adic: 0 });
    m[x.producto].n++; m[x.producto].monto += +x.monto; m[x.producto].adic += +x.adicional;
    return m;
  }, {}));

  const etiquetaMonto = /retiro|dep[oó]sito|recarga/i.test(producto?.nombre || '') ? 'Monto' : 'Valor del recibo';

  function elegirProducto(p) {
    setF(v => ({ ...v, producto_id: p.id }));
    setBusq('');
    setAviso({ tipo: 'ok', texto: `${p.nombre}: escribe el valor.` });
    valorRef.current?.focus();
  }

  function escanear(codigo) {
    const d = leerCodigo(codigo);
    const p = activos.find(x => x.codigo_barras && x.codigo_barras === d.clave);
    setF({ producto_id: p ? p.id : '', monto: d.valor ?? '', referencia: d.ref ?? '', codigo, vence: d.fecha ?? '', recibido: '' });
    setClave(p ? '' : d.clave);
    let texto = p ? `Detectado: ${p.nombre}` : `Código no reconocido (${d.clave}). Elige el servicio.`;
    if (d.valor != null) texto += ` · valor ${pesos(d.valor)}`;
    if (d.fecha) texto += ` · vence ${d.fecha}`;
    setAviso({ tipo: p ? 'ok' : 'alerta', texto });
    if (p && d.valor == null) valorRef.current?.focus();
  }

  function alEnter(e) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const v = busq.trim();
    setBusq('');
    if (!v) return;
    if (esCodigo(v)) return escanear(v);
    if (sugerencias.length) return elegirProducto(sugerencias[0]);
    setAviso({ tipo: 'alerta', texto: `No encontré «${v}». Prueba con otra palabra.` });
  }

  function limpiar() {
    setF(vacio()); setBusq(''); setClave(''); setAviso({ tipo: '', texto: '' });
    buscador.current?.focus();
  }

  async function guardar(e) {
    e?.preventDefault();
    if (!producto) return setAviso({ tipo: 'error', texto: 'Elige el servicio.' });
    if (!(monto > 0)) return setAviso({ tipo: 'error', texto: 'Escribe el valor (mayor que cero).' });
    if (extra === null) return setAviso({ tipo: 'error', texto: 'No hay tarifa configurada para ese valor.' });
    if (ajustes.confirmar === 'si' && !confirm(`¿Registrar ${producto.nombre}?\n\nValor: ${pesos(monto)}\nAdicional: ${pesos(extra)}\nTotal: ${pesos(total)}`)) return;
    setOcupado(true);
    try {
      const r = ok(await db.from('transacciones').insert({
        producto_id: producto.id, caja_id: caja.id, monto, referencia: f.referencia.trim() || null,
        codigo: f.codigo || null, nota: f.vence ? `Vence ${f.vence}` : null,
      }).select().single());
      if (ajustes.sonido === 'si') pitido();
      setAviso({ tipo: 'ok', texto: `Registrado: ${r.producto} · total ${pesos(+r.monto + +r.adicional)}${vuelta !== null && vuelta >= 0 ? ` · vueltas ${pesos(vuelta)}` : ''}` });
      setF(vacio()); setClave('');
      buscador.current?.focus();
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
    <section className="hero">
      <div>
        <h1>{caja.nombre}</h1>
        <p>{ajustes.mensaje || 'Realiza tus operaciones de forma segura y confiable.'}</p>
      </div>
      <div className="hero-der">
        <span className="en-vivo"><i /> En vivo · {caja.nombre}</span>
        <FechaHora />
      </div>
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
        <header className="panel-head"><Icono n="codigo" size={20} /> Nueva operación</header>
        <div className="panel-body">
          <div className="buscar">
            <div className="escaner">
              <Icono n="codigo" size={26} />
              <input ref={buscador} value={busq} onChange={e => setBusq(e.target.value)} onKeyDown={alEnter}
                placeholder="Escanea el código o escribe el servicio (ej: crédito, luz, retiro)"
                aria-label="Escanear código o buscar servicio" autoComplete="off" />
            </div>
            {sugerencias.length > 0 && (
              <ul className="sugerencias" role="listbox">
                {sugerencias.map((p, i) => (
                  <li key={p.id}><button type="button" onClick={() => elegirProducto(p)} className={i === 0 ? 'primera' : ''}>
                    <Icono n={iconoProducto(p.nombre)} size={18} /> {p.nombre}{i === 0 && <kbd>Enter</kbd>}
                  </button></li>))}
              </ul>)}
          </div>

          <p className={`estado ${aviso.tipo}`} aria-live="polite">{aviso.texto || '\u00a0'}</p>

          {producto && (
            <div className="elegido">
              <span className="chip-prod"><Icono n={iconoProducto(producto.nombre)} size={18} /> {producto.nombre}</span>
              <button type="button" className="quitar" onClick={() => setF(v => ({ ...v, producto_id: '' }))} aria-label="Quitar servicio">Cambiar</button>
            </div>)}

          <div className="rejilla">
            <label>{etiquetaMonto}
              <input ref={valorRef} type="number" min="0" step="any" inputMode="numeric" value={f.monto}
                onChange={e => setF({ ...f, monto: e.target.value })} disabled={!producto} /></label>
            <label>Referencia (opcional)
              <input value={f.referencia} onChange={e => setF({ ...f, referencia: e.target.value })} disabled={!producto} /></label>
          </div>

          <div className="desglose">
            {!producto && <p className="suave">Escanea el recibo o busca el servicio para empezar.</p>}
            {producto && extra === undefined && <p className="suave">Escribe el valor para ver el adicional y el total.</p>}
            {extra === null && <p className="error">No hay tarifa configurada para ese valor.</p>}
            {typeof extra === 'number' && <>
              <div><small>Valor</small><b>{pesos(monto)}</b></div>
              <div><small>Adicional</small><b>{pesos(extra)}</b></div>
              <div className="gran"><small>Total a cobrar</small><b>{pesos(total)}</b></div>
            </>}
          </div>

          {total !== null && (
            <div className="efectivo">
              <label>Recibido en efectivo
                <input type="number" min="0" step="any" inputMode="numeric" value={f.recibido}
                  onChange={e => setF({ ...f, recibido: e.target.value })} placeholder="Escribe o toca un billete" /></label>
              <div className="billetes">
                {BILLETES.map(b => <button type="button" key={b} onClick={() => setF(v => ({ ...v, recibido: String(b) }))}>{pesos(b)}</button>)}
              </div>
              <div className={`vueltas ${vuelta !== null && vuelta < 0 ? 'falta' : ''}`}>
                {vuelta === null && <span className="suave">Escribe cuánto recibes para ver las vueltas.</span>}
                {vuelta !== null && vuelta >= 0 && <><small>Vueltas para el cliente</small><b>{pesos(vuelta)}</b></>}
                {vuelta !== null && vuelta < 0 && <><small>Falta recibir</small><b>{pesos(-vuelta)}</b></>}
              </div>
            </div>)}

          <div className="acciones-form">
            <button className="p grande" disabled={ocupado || !producto}><Icono n="check" size={20} sw={2.6} /> Registrar operación</button>
            {yo.rol === 'admin' && clave && producto && (
              <button type="button" className="s" onClick={asociar}>Guardar código {clave} en {producto.nombre}</button>)}
            <button type="button" className="s" onClick={limpiar}>Limpiar</button>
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
            <th className="num">Valor</th><th className="num">Adicional</th><th className="num">Total</th>
            <th>Estado</th>{yo.rol === 'admin' && <th></th>}
          </tr></thead>
          <tbody>
            {hoy.slice(0, limite).map(x => (
              <tr key={x.id} className={x.anulada ? 'anulada' : ''}>
                <td data-label="Hora">{hora(x.fecha)}</td>
                <td data-label="Producto"><span className="chip-prod"><Icono n={iconoProducto(x.producto)} size={16} /> {x.producto}</span></td>
                <td data-label="Referencia">{x.referencia || '—'}</td>
                <td data-label="Valor" className="num">{pesos(x.monto)}</td>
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
