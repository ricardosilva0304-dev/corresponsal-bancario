'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../components/Shell';
import { Icono, iconoProducto } from '../components/Iconos';
import { db, ok } from '../lib/supabase';
import { calcular, hora, leerCodigo, pesos, pitido } from '../lib/utils';

const BILLETES = [2000, 5000, 10000, 20000, 50000, 100000];
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// Un lector de código de barras manda la lectura completa; una persona escribe texto
const esCodigo = v => /\x1d/.test(v) || /^\](C1|I2)/.test(v) || /^\(\d{2,4}\)/.test(v) || /^\d{14,}$/.test(v);
const esRetiro = p => !!p && (p.tipo === 'egreso' || /^retiro/i.test(p.nombre));
const vacio = () => ({ producto_id: '', monto: '', codigo: '', vence: '', foto: null, fotoUrl: '' });

export default function Registrar() {
  const { yo, productos, tarifas, ajustes, cargar, caja } = useApp();
  const activos = productos.filter(p => p.activo);
  const [f, setF] = useState(vacio);
  const [carrito, setCarrito] = useState([]);
  const [recibido, setRecibido] = useState('');
  const [tab, setTab] = useState('Todos');
  const [busq, setBusq] = useState('');
  const [clave, setClave] = useState('');
  const [aviso, setAviso] = useState({ tipo: '', texto: '' });
  const [ocupado, setOcupado] = useState(false);
  const [ultimas, setUltimas] = useState([]);
  const buscador = useRef(null);
  const valorRef = useRef(null);
  const fotoRef = useRef(null);

  const categorias = ['Todos', ...[...new Set(activos.map(p => p.categoria || 'Otros'))].sort()];
  const producto = activos.find(p => String(p.id) === String(f.producto_id));
  const monto = f.monto === '' ? NaN : Number(f.monto);
  const extra = producto && !Number.isNaN(monto) && monto > 0 ? calcular(tarifas, producto.id, monto) : undefined;
  const total = typeof extra === 'number' ? monto + extra : null;
  const franja = producto && monto > 0
    ? tarifas.find(t => t.producto_id === producto.id && monto >= Number(t.desde) && (t.hasta == null || monto <= Number(t.hasta))) : null;
  const fijo = franja ? Number(franja.valor) : 0;
  const porc = franja ? Number(franja.porcentaje) : 0;

  const pagos = carrito.filter(i => !i.retiro).reduce((a, i) => a + i.monto, 0);
  const retiros = carrito.filter(i => i.retiro).reduce((a, i) => a + i.monto, 0);
  const totAdic = carrito.reduce((a, i) => a + i.adicional, 0);
  const neto = pagos + totAdic - retiros;
  const totCobrar = Math.abs(neto);
  const rec = recibido === '' ? NaN : Number(recibido);
  const vuelta = carrito.length && neto > 0 && !Number.isNaN(rec) ? rec - neto : null;

  const sugerencias = busq.trim() && !esCodigo(busq.trim())
    ? activos.filter(p => norm(p.nombre).includes(norm(busq.trim()))).slice(0, 6) : [];
  const tiles = activos.filter(p => tab === 'Todos' || (p.categoria || 'Otros') === tab).slice(0, 12);

  // Últimas operaciones de ESTA caja, en tiempo real
  const cargarUltimas = useCallback(async () => {
    const { data } = await db.from('transacciones').select().eq('caja_id', caja.id)
      .order('fecha', { ascending: false }).limit(12);
    setUltimas(data || []);
  }, [caja.id]);
  useEffect(() => { cargarUltimas(); }, [cargarUltimas]);
  useEffect(() => {
    const canal = db.channel(`caja-${caja.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transacciones', filter: `caja_id=eq.${caja.id}` }, () => cargarUltimas())
      .subscribe();
    return () => { db.removeChannel(canal); };
  }, [caja.id, cargarUltimas]);

  useEffect(() => { buscador.current?.focus(); }, []);

  const etiquetaMonto = /retiro|dep[oó]sito|recarga/i.test(producto?.nombre || '') ? 'Monto' : 'Valor del recibo';

  function elegirProducto(p) {
    setF(v => ({ ...v, producto_id: p.id }));
    setBusq('');
    setAviso({ tipo: 'ok', texto: `${p.nombre}: escribe el valor y continúa.` });
    valorRef.current?.focus();
  }

  function escanear(codigo) {
    const d = leerCodigo(codigo);
    const p = activos.find(x => x.codigo_barras && x.codigo_barras === d.clave);
    setF(v => ({ ...v, producto_id: p ? p.id : '', monto: d.valor ?? '', codigo, vence: d.fecha ?? '' }));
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

  function elegirFoto(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) return setAviso({ tipo: 'error', texto: 'Elige una imagen (foto o captura).' });
    if (file.size > 5 * 1024 * 1024) return setAviso({ tipo: 'error', texto: 'La imagen pasa de 5 MB. Usa una más liviana.' });
    if (f.fotoUrl) URL.revokeObjectURL(f.fotoUrl);
    setF(v => ({ ...v, foto: file, fotoUrl: URL.createObjectURL(file) }));
  }

  function quitarFoto() {
    if (f.fotoUrl) URL.revokeObjectURL(f.fotoUrl);
    setF(v => ({ ...v, foto: null, fotoUrl: '' }));
  }

  function agregar(e) {
    e?.preventDefault();
    if (!producto) return setAviso({ tipo: 'error', texto: 'Elige el servicio.' });
    if (!(monto > 0)) return setAviso({ tipo: 'error', texto: 'Escribe el valor (mayor que cero).' });
    if (extra === null) return setAviso({ tipo: 'error', texto: 'No hay tarifa configurada para ese valor.' });
    setCarrito(c => [...c, {
      k: Date.now() + Math.random(), producto_id: producto.id, nombre: producto.nombre, categoria: producto.categoria,
      monto, adicional: extra, retiro: esRetiro(producto), codigo: f.codigo || null, vence: f.vence || '',
      foto: f.foto, fotoUrl: f.fotoUrl,
    }]);
    setF(vacio()); setClave('');
    setAviso({ tipo: 'ok', texto: `Agregado: ${producto.nombre}. Sigue con el siguiente servicio o cobra.` });
    buscador.current?.focus();
  }

  function quitar(k) {
    setCarrito(c => {
      const it = c.find(i => i.k === k);
      if (it?.fotoUrl) URL.revokeObjectURL(it.fotoUrl);
      return c.filter(i => i.k !== k);
    });
  }

  function limpiar() {
    carrito.forEach(i => i.fotoUrl && URL.revokeObjectURL(i.fotoUrl));
    if (f.fotoUrl) URL.revokeObjectURL(f.fotoUrl);
    setF(vacio()); setCarrito([]); setRecibido(''); setBusq(''); setClave(''); setAviso({ tipo: '', texto: '' });
    buscador.current?.focus();
  }

  async function subirFoto(file) {
    const ext = (file.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg');
    const ruta = `${caja.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await db.storage.from('comprobantes').upload(ruta, file, { contentType: file.type });
    if (error) throw error;
    return ruta;
  }

  async function cobrar() {
    if (!carrito.length) return setAviso({ tipo: 'error', texto: 'Agrega al menos un servicio.' });
    if (ajustes.confirmar === 'si' && !confirm(`¿Registrar ${carrito.length} ${carrito.length === 1 ? 'servicio' : 'servicios'}?\n\nPagos: ${pesos(pagos)}\nRetiros: ${pesos(retiros)}\nAdicionales: ${pesos(totAdic)}\n${neto >= 0 ? 'Total a cobrar' : 'Se entrega al cliente'}: ${pesos(totCobrar)}`)) return;
    setOcupado(true);
    try {
      const filas = [];
      for (const i of carrito) {
        const imagen = i.foto ? await subirFoto(i.foto) : null;
        filas.push({
          producto_id: i.producto_id, caja_id: caja.id, monto: i.monto, referencia: null,
          codigo: i.codigo, nota: i.vence ? `Vence ${i.vence}` : null, imagen,
        });
      }
      ok(await db.from('transacciones').insert(filas));
      if (ajustes.sonido === 'si') pitido();
      const cambio = vuelta !== null && vuelta >= 0 ? ` · vueltas ${pesos(vuelta)}` : '';
      setAviso({ tipo: 'ok', texto: `Registrado: ${carrito.length} ${carrito.length === 1 ? 'servicio' : 'servicios'} · ${neto >= 0 ? 'cobrado' : 'entregado'} ${pesos(totCobrar)}${cambio}` });
      carrito.forEach(i => i.fotoUrl && URL.revokeObjectURL(i.fotoUrl));
      setCarrito([]); setRecibido(''); setClave('');
      buscador.current?.focus();
      cargarUltimas();
    } catch (err) {
      setAviso({ tipo: 'error', texto: `No se pudo registrar: ${err.message || err}` });
    } finally { setOcupado(false); }
  }

  async function verFoto(ruta) {
    try {
      const { data, error } = await db.storage.from('comprobantes').createSignedUrl(ruta, 600);
      if (error) throw error;
      window.open(data.signedUrl, '_blank', 'noopener');
    } catch (err) { setAviso({ tipo: 'error', texto: `No se pudo abrir la imagen: ${err.message || err}` }); }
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
    try { ok(await db.from('transacciones').update({ anulada: true }).eq('id', id)); cargarUltimas(); }
    catch { /* ok() ya mostró el error */ }
  }

  return (
    <div className="reg-pro">
      <header className="reg-cabeza">
        <div>
          <span className="pill-vivo"><i /> EN VIVO · {caja.nombre}</span>
          <h1>Registrar operación</h1>
          <p>{(() => { const t = new Date().toLocaleDateString('es-CO', { timeZone: 'America/Bogota', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); return t.charAt(0).toUpperCase() + t.slice(1); })()}</p>
        </div>
      </header>
      <div className="reg-grid">
        <div className="reg-izq">
          <form className="tarjeta" onSubmit={agregar}>
            <header className="cab"><Icono n="tarjeta" size={20} /> Nueva operación</header>
            <div className="cuerpo">
              <div className="buscar">
                <div className="buscar-caja">
                  <Icono n="buscar" size={20} />
                  <input ref={buscador} value={busq} onChange={e => setBusq(e.target.value)} onKeyDown={alEnter}
                    placeholder="Escanea el código o escribe el servicio (ej. nequi, crédito, luz)"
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

              <div className="segmento" role="tablist">
                {categorias.map(c => {
                  const n = c === 'Todos' ? activos.length : activos.filter(p => (p.categoria || 'Otros') === c).length;
                  return (
                    <button key={c} type="button" role="tab" aria-selected={tab === c} className={tab === c ? 'on' : ''} onClick={() => setTab(c)}>
                      {c === 'Todos' ? 'Todos' : c} <span>· {n}</span>
                    </button>);
                })}
              </div>

              <div className="mosaico">
                {tiles.map(p => (
                  <button key={p.id} type="button" className={`servicio ${String(f.producto_id) === String(p.id) ? 'elegido' : ''}`} onClick={() => elegirProducto(p)}>
                    <Icono n={iconoProducto(p.nombre)} size={26} sw={1.9} />
                    <span>{p.nombre}</span>
                  </button>))}
                {!tiles.length && <p className="suave">No hay servicios en esta categoría.</p>}
              </div>

              <p className={`estado ${aviso.tipo}`} aria-live="polite">{aviso.texto || '\u00a0'}</p>

              {producto && (
                <div className="continuar">
                  <div className="continuar-datos">
                    <label>{etiquetaMonto}
                      <input ref={valorRef} type="number" min="0" step="any" inputMode="numeric" value={f.monto}
                        onChange={e => setF({ ...f, monto: e.target.value })} /></label>
                    <div className="foto-linea">
                      {f.fotoUrl ? (
                        <>
                          <img src={f.fotoUrl} alt="Comprobante adjunto" className="miniatura" />
                          <button type="button" className="enlace-peligro" onClick={quitarFoto}>Quitar imagen</button>
                        </>
                      ) : (
                        <button type="button" className="adjuntar" onClick={() => fotoRef.current?.click()}>
                          <Icono n="clip" size={18} /> Adjuntar imagen de referencia
                        </button>)}
                      <input ref={fotoRef} type="file" accept="image/*" hidden onChange={elegirFoto} />
                    </div>
                  </div>
                  <div className="continuar-acciones">
                    <span className="chip-prod"><Icono n={iconoProducto(producto.nombre)} size={16} /> {producto.nombre}</span>
                    <button className="boton-continuar" disabled={!(monto > 0) || extra === null}>
                      <Icono n="flecha" size={18} sw={2.4} /> Continuar
                    </button>
                    <button type="button" className="enlace" onClick={() => setF(v => ({ ...v, producto_id: '' }))}>Cambiar servicio</button>
                  </div>
                  {typeof extra === 'number' && (
                    <p className="detalle-linea">Adicional {pesos(extra)}{porc > 0 ? ` (fijo ${pesos(fijo)} + ${porc}% del valor)` : ''} · total {pesos(total)}</p>)}
                  {extra === null && <p className="error">No hay tarifa configurada para ese valor.</p>}
                  {yo.rol === 'admin' && clave && (
                    <button type="button" className="enlace" onClick={asociar}>Guardar código {clave} en {producto.nombre}</button>)}
                </div>)}
            </div>
          </form>

          <section className="tarjeta">
            <header className="cab"><Icono n="reloj" size={20} /> Últimas operaciones</header>
            <div className="cuerpo sin-pad">
              <div className="tabla-wrap">
                <table className="tabla-pro">
                  <thead><tr>
                    <th>Fecha y hora</th><th>Servicio</th><th className="num">Valor</th><th className="num">Adicional</th><th>Estado</th><th></th>
                  </tr></thead>
                  <tbody>
                    {ultimas.map(x => (
                      <tr key={x.id} className={x.anulada ? 'anulada' : ''}>
                        <td data-label="Fecha y hora">{hora(x.fecha)}</td>
                        <td data-label="Servicio"><span className="caja-srv"><Icono n={iconoProducto(x.producto)} size={16} /></span> {x.producto}</td>
                        <td data-label="Valor" className="num">{x.tipo === 'egreso' ? '−' : ''}{pesos(x.monto)}</td>
                        <td data-label="Adicional" className="num">{pesos(x.adicional)}</td>
                        <td data-label="Estado">{x.anulada ? <span className="chip peligro">Anulada</span> : <span className="chip exito">Exitoso</span>}</td>
                        <td data-label="">
                          {x.imagen && <button type="button" className="icono-btn" title="Ver imagen" onClick={() => verFoto(x.imagen)}><Icono n="imagen" size={18} /></button>}
                          {yo.rol === 'admin' && !x.anulada && <button type="button" className="enlace-peligro" onClick={() => anular(x.id)}>Anular</button>}
                        </td>
                      </tr>))}
                  </tbody>
                </table>
              </div>
              {!ultimas.length && <p className="suave vacio">Aún no hay operaciones en esta caja.</p>}
            </div>
          </section>
        </div>

        <aside className="tarjeta resumen-venta">
          <header className="cab"><Icono n="calculadora" size={20} /> Resumen de la venta</header>
          <div className="cuerpo">
            {!carrito.length && <p className="suave">Aún no hay servicios. Elige uno a la izquierda y continúa.</p>}
            <ul className="lista-venta">
              {carrito.map(i => (
                <li key={i.k}>
                  <span className="ico-srv"><Icono n={iconoProducto(i.nombre)} size={20} /></span>
                  <div className="texto">
                    <b>{i.nombre}</b>
                    <small>Valor: {pesos(i.monto)} · Adicional: {pesos(i.adicional)}{i.fotoUrl ? ' · con imagen' : ''}</small>
                  </div>
                  <b className={i.retiro ? 'neg' : ''}>{i.retiro ? '−' : ''}{pesos(i.retiro ? i.monto : i.monto + i.adicional)}</b>
                  <button type="button" className="icono-btn peligro" onClick={() => quitar(i.k)} aria-label={`Quitar ${i.nombre}`}><Icono n="basura" size={18} /></button>
                </li>))}
            </ul>

            {carrito.length > 0 && (
              <div className="totales-venta">
                <div><span>Pagos del cliente</span><b>{pesos(pagos)}</b></div>
                {retiros > 0 && <div><span>Retiros (salen de caja)</span><b className="neg">−{pesos(retiros)}</b></div>}
                <div><span>Adicionales</span><b>{pesos(totAdic)}</b></div>
                <div className="total-venta">
                  <span>{neto >= 0 ? 'Total a cobrar' : 'Se entrega al cliente'}</span>
                  <b>{pesos(totCobrar)}</b>
                </div>

                {neto > 0 && (
                  <div className="recibido">
                    <label>Recibido en efectivo
                      <input type="number" min="0" step="any" inputMode="numeric" value={recibido}
                        onChange={e => setRecibido(e.target.value)} placeholder="Ingresa el valor recibido" /></label>
                    <div className="billetes">
                      {BILLETES.map(b => <button type="button" key={b} onClick={() => setRecibido(String(b))}>{pesos(b)}</button>)}
                    </div>
                  </div>)}

                {vuelta !== null && vuelta >= 0 && (
                  <div className="vuelta-ok"><span>Vueltas para el cliente</span><b>{pesos(vuelta)}</b></div>)}
                {vuelta !== null && vuelta < 0 && (
                  <div className="vuelta-falta"><span>Falta recibir</span><b>{pesos(-vuelta)}</b></div>)}

                <button type="button" className="cobrar-op" disabled={ocupado} onClick={cobrar}>
                  <Icono n="check" size={20} sw={2.4} /> {neto >= 0 ? 'Cobrar operación' : 'Entregar y registrar'}
                </button>
                <button type="button" className="enlace centro" onClick={limpiar}>Limpiar todo</button>
              </div>)}

            {carrito.length === 0 && (
              <button type="button" className="enlace centro" onClick={limpiar}>Limpiar</button>)}
          </div>
        </aside>
      </div>
    </div>
  );
}
