'use client';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../components/Shell';
import { Icono, iconoProducto } from '../components/Iconos';
import { FechaHora } from '../components/FechaHora';
import { db, ok } from '../lib/supabase';
import { calcular, leerCodigo, pesos, pitido } from '../lib/utils';

const BILLETES = [2000, 5000, 10000, 20000, 50000, 100000];
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// Un lector de código de barras manda la lectura completa; una persona escribe texto
const esCodigo = v => /\x1d/.test(v) || /^\](C1|I2)/.test(v) || /^\(\d{2,4}\)/.test(v) || /^\d{14,}$/.test(v);

export default function Registrar() {
  const { yo, productos, tarifas, ajustes, cargar, caja } = useApp();
  const activos = productos.filter(p => p.activo);
  const vacio = () => ({ producto_id: '', monto: '', codigo: '', vence: '', recibido: '' });
  const [f, setF] = useState(vacio);
  const [busq, setBusq] = useState('');
  const [clave, setClave] = useState('');
  const [aviso, setAviso] = useState({ tipo: '', texto: '' });
  const [ocupado, setOcupado] = useState(false);
  const buscador = useRef(null);
  const valorRef = useRef(null);

  const producto = activos.find(p => String(p.id) === String(f.producto_id));
  const monto = f.monto === '' ? NaN : Number(f.monto);
  const extra = producto && !Number.isNaN(monto) && monto > 0 ? calcular(tarifas, producto.id, monto) : undefined;
  const total = typeof extra === 'number' ? monto + extra : null;
  const franja = producto && monto > 0
    ? tarifas.find(t => t.producto_id === producto.id && monto >= Number(t.desde) && (t.hasta == null || monto <= Number(t.hasta))) : null;
  const fijo = franja ? Number(franja.valor) : 0;
  const porc = franja ? Number(franja.porcentaje) : 0;
  const recibido = f.recibido === '' ? NaN : Number(f.recibido);
  const vuelta = total !== null && !Number.isNaN(recibido) ? recibido - total : null;

  const sugerencias = busq.trim() && !esCodigo(busq.trim())
    ? activos.filter(p => norm(p.nombre).includes(norm(busq.trim()))).slice(0, 6) : [];

  useEffect(() => { buscador.current?.focus(); }, []);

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
    setF({ producto_id: p ? p.id : '', monto: d.valor ?? '', codigo, vence: d.fecha ?? '', recibido: '' });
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
        producto_id: producto.id, caja_id: caja.id, monto, referencia: null,
        codigo: f.codigo || null, nota: f.vence ? `Vence ${f.vence}` : null,
      }).select().single());
      if (ajustes.sonido === 'si') pitido();
      setAviso({ tipo: 'ok', texto: `Registrado: ${r.producto} · total ${pesos(+r.monto + +r.adicional)}${vuelta !== null && vuelta >= 0 ? ` · vueltas ${pesos(vuelta)}` : ''}` });
      setF(vacio()); setClave('');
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

    <section className="dos">
      <form className="panel" onSubmit={guardar}>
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

          {total !== null && (
            <div className="efectivo">
              <label>Recibido en efectivo
                <input type="number" min="0" step="any" inputMode="numeric" value={f.recibido}
                  onChange={e => setF({ ...f, recibido: e.target.value })} placeholder="Escribe o toca un billete" /></label>
              <div className="billetes">
                {BILLETES.map(b => <button type="button" key={b} onClick={() => setF(v => ({ ...v, recibido: String(b) }))}>{pesos(b)}</button>)}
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
        <header className="panel-head"><Icono n="calculadora" size={20} /> Resumen de la operación</header>
        <div className="panel-body">
          {!producto && <p className="suave">Escanea el recibo o busca el servicio. Aquí verás el detalle, el total y las vueltas del cliente.</p>}
          {producto && (
            <>
              <div className="resumen-op-servicio"><Icono n={iconoProducto(producto.nombre)} size={20} /> {producto.nombre}</div>
              <p className="resumen-cat">{producto.categoria || 'Servicio'}{f.vence ? ` · vence ${f.vence}` : ''}</p>

              {extra === undefined && <p className="suave">Escribe el valor para ver el adicional y el total.</p>}
              {extra === null && <p className="error">No hay tarifa configurada para ese valor.</p>}

              {typeof extra === 'number' && (
                <>
                  <div className="detalle-lista">
                    <div><span>Valor {etiquetaMonto === 'Monto' ? 'del monto' : 'del recibo'}</span><b>{pesos(monto)}</b></div>
                    <div><span>Adicional fijo</span><b>{pesos(fijo)}</b></div>
                    {porc > 0 && (
                      <div><span>Adicional {porc}% del valor</span><b>{pesos(extra - fijo)}</b></div>)}
                    <div className="sub"><span>Total adicional</span><b className="exito-t">{pesos(extra)}</b></div>
                  </div>
                  {franja && <p className="resumen-franja">Tarifa aplicada: {franja.hasta == null
                    ? `desde ${pesos(franja.desde)} en adelante`
                    : `de ${pesos(franja.desde)} a ${pesos(franja.hasta)}`}</p>}

                  <div className="total-op"><span>Total a cobrar</span><b>{pesos(total)}</b></div>

                  {!Number.isNaN(recibido) && (
                    <div className="detalle-lista">
                      <div><span>Recibido en efectivo</span><b>{pesos(recibido)}</b></div>
                    </div>)}
                </>)}

              {vuelta !== null && vuelta >= 0 && (
                <div className="vueltas"><div><small>Vueltas para el cliente</small><b>{pesos(vuelta)}</b></div></div>)}
              {vuelta !== null && vuelta < 0 && (
                <div className="vueltas falta"><div><small>Falta recibir</small><b>{pesos(-vuelta)}</b></div></div>)}
            </>)}
        </div>
      </aside>
    </section>
  </div>);
}
