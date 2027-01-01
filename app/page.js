'use client';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../components/Shell';
import { Icono, iconoProducto } from '../components/Iconos';
import { db, ok } from '../lib/supabase';
import { calcular, leerCodigo, pesos, pitido } from '../lib/utils';

const BILLETES = [2000, 5000, 10000, 20000, 50000, 100000];
// Un retiro saca dinero de la caja: resta del total
const esRetiro = p => p && (/^retiro/i.test(p.nombre) || p.categoria === 'Retiros');
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// Un lector de código de barras manda la lectura completa; una persona escribe texto
const esCodigo = v => /\x1d/.test(v) || /^\](C1|I2)/.test(v) || /^\(\d{2,4}\)/.test(v) || /^\d{14,}$/.test(v);

export default function Registrar() {
  const { yo, productos, tarifas, ajustes, cargar, caja } = useApp();
  const activos = productos.filter(p => p.activo);
  const vacio = () => ({ producto_id: '', monto: '', codigo: '', vence: '' });
  const [f, setF] = useState(vacio);
  const [carrito, setCarrito] = useState([]);       // servicios del cliente en este movimiento
  const [recibido, setRecibido] = useState('');
  const [busq, setBusq] = useState('');
  const [clave, setClave] = useState('');
  const [aviso, setAviso] = useState({ tipo: '', texto: '' });
  const [ocupado, setOcupado] = useState(false);
  const buscador = useRef(null);
  const valorRef = useRef(null);

  // Servicio que se está escribiendo (todavía no agregado)
  const producto = activos.find(p => String(p.id) === String(f.producto_id));
  const monto = f.monto === '' ? NaN : Number(f.monto);
  const extra = producto && !Number.isNaN(monto) && monto > 0 ? calcular(tarifas, producto.id, monto) : undefined;
  const total = typeof extra === 'number' ? monto + extra : null;
  const franja = producto && monto > 0
    ? tarifas.find(t => t.producto_id === producto.id && monto >= Number(t.desde) && (t.hasta == null || monto <= Number(t.hasta))) : null;
  const fijo = franja ? Number(franja.valor) : 0;
  const porc = franja ? Number(franja.porcentaje) : 0;

  // Totales del movimiento completo
  const pagos = carrito.filter(i => !i.retiro).reduce((a, i) => a + i.monto, 0);   // entra a caja
  const retiros = carrito.filter(i => i.retiro).reduce((a, i) => a + i.monto, 0);   // sale de caja
  const totAdic = carrito.reduce((a, i) => a + i.adicional, 0);
  const neto = pagos + totAdic - retiros;        // > 0: el cliente paga · < 0: se le entrega
  const totCobrar = Math.abs(neto);
  const rec = recibido === '' ? NaN : Number(recibido);
  const vuelta = carrito.length && neto > 0 && !Number.isNaN(rec) ? rec - neto : null;

  const sugerencias = busq.trim() && !esCodigo(busq.trim())
    ? activos.filter(p => norm(p.nombre).includes(norm(busq.trim()))).slice(0, 6) : [];

  useEffect(() => { buscador.current?.focus(); }, []);

  const etiquetaMonto = /retiro|dep[oó]sito|recarga/i.test(producto?.nombre || '') ? 'Monto' : 'Valor del recibo';

  function elegirProducto(p) {
    setF(v => ({ ...v, producto_id: p.id }));
    setBusq('');
    setAviso({ tipo: 'ok', texto: `${p.nombre}: escribe el valor y agrégalo.` });
    valorRef.current?.focus();
  }

  function escanear(codigo) {
    const d = leerCodigo(codigo);
    const p = activos.find(x => x.codigo_barras && x.codigo_barras === d.clave);
    setF({ producto_id: p ? p.id : '', monto: d.valor ?? '', codigo, vence: d.fecha ?? '' });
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

  function agregar(e) {
    e?.preventDefault();
    if (!producto) return setAviso({ tipo: 'error', texto: 'Elige el servicio.' });
    if (!(monto > 0)) return setAviso({ tipo: 'error', texto: 'Escribe el valor (mayor que cero).' });
    if (extra === null) return setAviso({ tipo: 'error', texto: 'No hay tarifa configurada para ese valor.' });
    setCarrito(c => [...c, {
      k: Date.now() + Math.random(), producto_id: producto.id, nombre: producto.nombre,
      monto, adicional: extra, retiro: esRetiro(producto), codigo: f.codigo || null, vence: f.vence || '',
    }]);
    setF(vacio()); setClave('');
    setAviso({ tipo: 'ok', texto: `Agregado: ${producto.nombre}. Sigue con el siguiente servicio o cobra.` });
    buscador.current?.focus();
  }

  function quitar(k) {
    setCarrito(c => c.filter(i => i.k !== k));
  }

  function limpiar() {
    setF(vacio()); setCarrito([]); setRecibido(''); setBusq(''); setClave(''); setAviso({ tipo: '', texto: '' });
    buscador.current?.focus();
  }

  async function cobrar() {
    if (!carrito.length) return setAviso({ tipo: 'error', texto: 'Agrega al menos un servicio.' });
    if (ajustes.confirmar === 'si' && !confirm(`¿Registrar ${carrito.length} ${carrito.length === 1 ? 'servicio' : 'servicios'}?\n\nPagos: ${pesos(pagos)}\nRetiros: ${pesos(retiros)}\nAdicionales: ${pesos(totAdic)}\n${neto >= 0 ? 'Total a cobrar' : 'Se entrega al cliente'}: ${pesos(totCobrar)}`)) return;
    setOcupado(true);
    try {
      const filas = carrito.map(i => ({
        producto_id: i.producto_id, caja_id: caja.id, monto: i.monto, referencia: null,
        codigo: i.codigo, nota: i.vence ? `Vence ${i.vence}` : null,
      }));
      ok(await db.from('transacciones').insert(filas));
      if (ajustes.sonido === 'si') pitido();
      const cambio = vuelta !== null && vuelta >= 0 ? ` · vueltas ${pesos(vuelta)}` : '';
      setAviso({ tipo: 'ok', texto: `Registrado: ${carrito.length} ${carrito.length === 1 ? 'servicio' : 'servicios'} · ${neto >= 0 ? 'cobrado' : 'entregado'} ${pesos(totCobrar)}${cambio}` });
      setCarrito([]); setRecibido(''); setF(vacio()); setClave('');
      buscador.current?.focus();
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

  return (<div className="registrar-completo">
    <section className="dos">
      <form className="panel" onSubmit={agregar}>
        <header className="panel-head"><Icono n="codigo" size={20} /> Nueva operación</header>
        <div className="panel-body">
          <div className="buscar">
            <div className="escaner">
              <Icono n="codigo" size={26} />
              <input ref={buscador} value={busq} onChange={e => setBusq(e.target.value)} onKeyDown={alEnter}
                placeholder="Escanea el código o escribe el servicio (ej: nequi, crédito, luz)"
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

          <div className="rejilla rejilla-una">
            <label>{etiquetaMonto}
              <input ref={valorRef} type="number" min="0" step="any" inputMode="numeric" value={f.monto}
                onChange={e => setF({ ...f, monto: e.target.value })} disabled={!producto} /></label>
          </div>

          <div className="acciones-form">
            <button className="p grande" disabled={!producto || !(monto > 0) || extra === null}><Icono n="check" size={20} sw={2.6} /> Agregar al cliente</button>
            {yo.rol === 'admin' && clave && producto && (
              <button type="button" className="s" onClick={asociar}>Guardar código {clave} en {producto.nombre}</button>)}
            <button type="button" className="s" onClick={limpiar}>Limpiar todo</button>
          </div>
        </div>
      </form>

      <aside className="panel">
        <header className="panel-head"><Icono n="calculadora" size={20} /> Resumen del cliente</header>
        <div className="panel-body">

          {producto && (
            <div className="detalle-actual">
              <div className="resumen-op-servicio"><Icono n={iconoProducto(producto.nombre)} size={20} /> {producto.nombre}</div>
              {extra === undefined && <p className="suave">Escribe el valor para ver el adicional.</p>}
              {extra === null && <p className="error">No hay tarifa configurada para ese valor.</p>}
              {typeof extra === 'number' && (
                <div className="detalle-lista">
                  <div><span>Valor</span><b>{pesos(monto)}</b></div>
                  <div><span>Adicional fijo</span><b>{pesos(fijo)}</b></div>
                  {porc > 0 && <div><span>Adicional {porc}% del valor</span><b>{pesos(extra - fijo)}</b></div>}
                  <div className="sub"><span>Adicional de este servicio</span><b className="exito-t">{pesos(extra)}</b></div>
                  <div className="sub"><span>Total de este servicio</span><b>{pesos(total)}</b></div>
                </div>)}
              {typeof extra === 'number' && franja && <p className="resumen-franja">Tarifa: {franja.hasta == null
                ? `desde ${pesos(franja.desde)} en adelante`
                : `de ${pesos(franja.desde)} a ${pesos(franja.hasta)}`}</p>}
            </div>)}

          <div className="lista-cliente">
            <h3>Servicios del cliente {carrito.length > 0 && <span>({carrito.length})</span>}</h3>
            {!carrito.length && <p className="suave">Aún no hay servicios. Agrega uno y el total irá sumando aquí.</p>}
            {carrito.map(i => (
              <div className="linea-cliente" key={i.k}>
                <div>
                  <b>{i.nombre}</b>
                  <small>{i.retiro ? 'Sale de caja' : 'Entra a caja'} · valor {pesos(i.monto)} · adicional {pesos(i.adicional)}</small>
                </div>
                <div className="derecha">
                  <b className={i.retiro ? 'neg' : ''}>{i.retiro ? '−' : ''}{pesos(i.retiro ? i.monto : i.monto + i.adicional)}</b>
                  <button type="button" className="quitar-linea" onClick={() => quitar(i.k)} aria-label={`Quitar ${i.nombre}`}>Quitar</button>
                </div>
              </div>))}
          </div>

          {carrito.length > 0 && (
            <div className="totales-movimiento">
              <div><span>Pagos del cliente</span><b>{pesos(pagos)}</b></div>
              {retiros > 0 && <div><span>Retiros (salen de caja)</span><b className="neg">−{pesos(retiros)}</b></div>}
              <div><span>Adicionales</span><b className="exito-t">{pesos(totAdic)}</b></div>
              <div className="total-op">
                <span>{neto >= 0 ? 'Total a cobrar' : 'Se entrega al cliente'}</span>
                <b>{pesos(totCobrar)}</b>
              </div>

              {neto > 0 && (
                <div className="efectivo">
                  <label>Recibido en efectivo
                    <input type="number" min="0" step="any" inputMode="numeric" value={recibido}
                      onChange={e => setRecibido(e.target.value)} placeholder="Escribe o toca un billete" /></label>
                  <div className="billetes">
                    {BILLETES.map(b => <button type="button" key={b} onClick={() => setRecibido(String(b))}>{pesos(b)}</button>)}
                  </div>
                </div>)}

              {vuelta !== null && vuelta >= 0 && (
                <div className="vueltas"><div><small>Vueltas para el cliente</small><b>{pesos(vuelta)}</b></div></div>)}
              {vuelta !== null && vuelta < 0 && (
                <div className="vueltas falta"><div><small>Falta recibir</small><b>{pesos(-vuelta)}</b></div></div>)}

              <button type="button" className="p grande bloque cobrar" disabled={ocupado} onClick={cobrar}>
                <Icono n="check" size={20} sw={2.6} /> {neto >= 0 ? 'Cobrar' : 'Entregar y registrar'} {carrito.length} {carrito.length === 1 ? 'servicio' : 'servicios'}
              </button>
            </div>)}
        </div>
      </aside>
    </section>
  </div>);
}

