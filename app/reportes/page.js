'use client';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../components/Shell';
import { Icono, iconoProducto } from '../../components/Iconos';
import { db, ok } from '../../lib/supabase';
import { dia, pesos } from '../../lib/utils';

// Fechas YYYY-MM-DD en hora de Colombia
const restarDias = n => dia(Date.now() - n * 86400000);
const hoy = () => dia(Date.now());
const primerDiaMes = () => hoy().slice(0, 8) + '01';
const RANGOS = [
  ['Hoy', () => [hoy(), hoy()]],
  ['Ayer', () => [restarDias(1), restarDias(1)]],
  ['Últimos 7 días', () => [restarDias(6), hoy()]],
  ['Este mes', () => [primerDiaMes(), hoy()]],
];

// Los retiros (egreso) restan del valor; el adicional siempre suma
const signo = x => (x.tipo === 'egreso' ? -1 : 1);

// Agrupa por una clave y suma recibo, adicional y cantidad
function agrupar(filas, clave) {
  const m = {};
  for (const x of filas) {
    const k = clave(x);
    (m[k] ??= { nombre: k, n: 0, monto: 0, adic: 0 });
    m[k].n++; m[k].monto += signo(x) * +x.monto; m[k].adic += +x.adicional;
  }
  return Object.values(m).sort((a, b) => (b.monto + b.adic) - (a.monto + a.adic));
}

export default function Reportes() {
  const { productos, yo, caja } = useApp();
  // Un cajero solo ve su caja; el administrador ve todas
  const soloMiCaja = yo?.rol !== 'admin' && !!caja;
  const [f, setF] = useState({ de: hoy(), ha: hoy(), prod: '', caja: soloMiCaja ? String(caja.id) : '' });
  const [modo, setModo] = useState('resumen');
  const [cajas, setCajas] = useState([]);
  const [filas, setFilas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [tick, setTick] = useState(0); // se incrementa en cada cambio en tiempo real

  useEffect(() => {
    db.from('cajas').select().order('id').then(({ data }) => setCajas(data ?? []));
  }, []);

  useEffect(() => {
    const canal = db.channel('reportes-tiempo-real')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transacciones' }, () => setTick(t => t + 1))
      .subscribe();
    return () => { db.removeChannel(canal); };
  }, []);

  useEffect(() => {
    let vigente = true;
    setCargando(true);
    (async () => {
      const todo = [];
      try {
        for (let i = 0; ; i += 1000) {
          let q = db.from('transacciones').select('*, perfiles(nombre)')
            .gte('fecha', f.de + 'T00:00:00-05:00').lte('fecha', f.ha + 'T23:59:59.999-05:00')
            .order('fecha', { ascending: false }).range(i, i + 999);
          if (f.prod) q = q.eq('producto_id', f.prod);
          if (soloMiCaja) q = q.eq('caja_id', caja.id);
          else if (f.caja) q = q.eq('caja_id', f.caja);
          const d = ok(await q); todo.push(...d);
          if (d.length < 1000) break;
        }
      } catch { /* ok() ya mostró el error */ }
      if (vigente) { setFilas(todo); setCargando(false); }
    })();
    return () => { vigente = false; };
  }, [f, tick, soloMiCaja, caja?.id]);

  const nombreCaja = id => cajas.find(c => String(c.id) === String(id))?.nombre ?? 'Sin caja';
  const validas = useMemo(() => filas.filter(x => !x.anulada), [filas]);
  const suma = k => validas.reduce((a, x) => a + (k === 'monto' ? signo(x) : 1) * +x[k], 0);
  const porCaja = useMemo(() => agrupar(validas, x => nombreCaja(x.caja_id)), [validas, cajas]);
  const porProducto = useMemo(() => agrupar(validas, x => x.producto), [validas]);
  const campo = k => ({ value: f[k], onChange: e => setF({ ...f, [k]: e.target.value }) });
  const rangoActivo = r => { const [de, ha] = r(); return f.de === de && f.ha === ha; };

  const titulosDetalle = ['Fecha', 'Caja', 'Servicio', 'Valor', 'Adicional', 'Total', 'Referencia', 'Estado'];
  const datosDetalle = x => [new Date(x.fecha).toLocaleString('es-CO', { timeZone: 'America/Bogota' }), nombreCaja(x.caja_id), x.producto, signo(x) * +x.monto, x.adicional, signo(x) * +x.monto + +x.adicional, x.referencia, x.anulada ? 'Anulada' : 'Válida'];
  const titulosResumen = ['Nombre', 'Operaciones', 'Recibo', 'Adicional', 'Total'];
  const datosResumen = g => [g.nombre, g.n, g.monto, g.adic, g.monto + g.adic];

  function descargar() {
    const c = v => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
    const filasCsv = modo === 'detalle'
      ? [titulosDetalle, ...filas.map(datosDetalle)]
      : [['Por caja'], titulosResumen, ...porCaja.map(datosResumen), [], ['Por producto'], titulosResumen, ...porProducto.map(datosResumen)];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + filasCsv.map(r => r.map(c).join(';')).join('\n')], { type: 'text/csv' }));
    a.download = `reporte_${modo}_${f.de}_${f.ha}.csv`; a.click();
  }

  const MONEDA_DETALLE = [3, 4, 5];
    return (
    <div className="reg-pro rep-pro">
      <header className="reg-cabeza fila-cabeza">
        <div>
          <span className="pill-vivo"><i /> EN VIVO · Hora de Colombia</span>
          <h1>Reportes</h1>
          <p>Por defecto se muestra el día de hoy.</p>
        </div>
        <button className="s" onClick={descargar} disabled={!filas.length}><Icono n="bajar" size={18} /> Descargar CSV</button>
      </header>

      <section className="tarjeta filtros-rep">
        <div className="cuerpo">
          <div className="segmento" role="tablist" aria-label="Rango de fechas">
            {RANGOS.map(([n, r]) => (
              <button key={n} type="button" role="tab" aria-selected={rangoActivo(r)} className={rangoActivo(r) ? 'on' : ''}
                onClick={() => { const [de, ha] = r(); setF({ ...f, de, ha }); }}>{n}</button>))}
          </div>
          <div className="rejilla-rep">
            <label>Desde<input type="date" {...campo('de')} /></label>
            <label>Hasta<input type="date" {...campo('ha')} /></label>
            {!soloMiCaja && <label>Caja<select {...campo('caja')}><option value="">Todas las cajas</option>
              {cajas.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></label>}
            <label>Servicio<select {...campo('prod')}><option value="">Todos</option>
              {productos.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>
          </div>
          <div className="segmento" role="tablist" aria-label="Tipo de reporte">
            <button type="button" role="tab" aria-selected={modo === 'resumen'} className={modo === 'resumen' ? 'on' : ''} onClick={() => setModo('resumen')}>Resumido</button>
            <button type="button" role="tab" aria-selected={modo === 'detalle'} className={modo === 'detalle' ? 'on' : ''} onClick={() => setModo('detalle')}>Detallado</button>
          </div>
        </div>
      </section>

      <section className="kpis-rep">
        <div className="kpi-rep"><small>Operaciones válidas</small><b>{validas.length}</b></div>
        <div className="kpi-rep"><small>Valor neto (retiros restan)</small><b>{pesos(suma('monto'))}</b></div>
        <div className="kpi-rep"><small>Adicionales</small><b>{pesos(suma('adicional'))}</b></div>
        <div className="kpi-rep destacado"><small>Total cobrado</small><b>{pesos(suma('monto') + suma('adicional'))}</b></div>
      </section>

      {modo === 'resumen' ? (
        <div className="rep-grid">
          <section className="tarjeta">
            <header className="cab"><Icono n="pantalla" size={20} /> Por caja</header>
            <div className="sin-pad">
              <div className="tabla-wrap"><table className="tabla-pro">
                <thead><tr><th>Caja</th><th className="num">Operaciones</th><th className="num">Valor neto</th><th className="num">Adicional</th><th className="num">Total</th></tr></thead>
                <tbody>{porCaja.map(g => (
                  <tr key={g.nombre}>
                    <td data-label="Caja">{g.nombre}</td>
                    <td data-label="Operaciones" className="num">{g.n}</td>
                    <td data-label="Valor neto" className="num">{pesos(g.monto)}</td>
                    <td data-label="Adicional" className="num">{pesos(g.adic)}</td>
                    <td data-label="Total" className="num"><b>{pesos(g.monto + g.adic)}</b></td>
                  </tr>))}</tbody>
              </table></div>
              {!porCaja.length && <p className="suave vacio">{cargando ? 'Cargando…' : 'No hay operaciones en este rango.'}</p>}
            </div>
          </section>
          <section className="tarjeta">
            <header className="cab"><Icono n="codigo" size={20} /> Por servicio</header>
            <div className="sin-pad">
              <div className="tabla-wrap"><table className="tabla-pro">
                <thead><tr><th>Servicio</th><th className="num">Operaciones</th><th className="num">Valor neto</th><th className="num">Adicional</th><th className="num">Total</th></tr></thead>
                <tbody>{porProducto.map(g => (
                  <tr key={g.nombre}>
                    <td data-label="Servicio"><span className="caja-srv"><Icono n={iconoProducto(g.nombre)} size={16} /></span> {g.nombre}</td>
                    <td data-label="Operaciones" className="num">{g.n}</td>
                    <td data-label="Valor neto" className="num">{pesos(g.monto)}</td>
                    <td data-label="Adicional" className="num">{pesos(g.adic)}</td>
                    <td data-label="Total" className="num"><b>{pesos(g.monto + g.adic)}</b></td>
                  </tr>))}</tbody>
              </table></div>
              {!porProducto.length && <p className="suave vacio">{cargando ? 'Cargando…' : 'No hay operaciones en este rango.'}</p>}
            </div>
          </section>
        </div>
      ) : (
        <section className="tarjeta">
          <header className="cab"><Icono n="grafico" size={20} /> Detalle de operaciones
            <span className="cuenta">{filas.length} registros</span></header>
          <div className="sin-pad">
            <div className="tabla-wrap"><table className="tabla-pro">
              <thead><tr>{titulosDetalle.map((t, i) => <th key={t} className={MONEDA_DETALLE.includes(i) ? 'num' : ''}>{t}</th>)}</tr></thead>
              <tbody>{filas.map(x => (
                <tr key={x.id} className={x.anulada ? 'anulada' : ''}>
                  <td data-label="Fecha">{new Date(x.fecha).toLocaleString('es-CO', { timeZone: 'America/Bogota', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
                  <td data-label="Caja">{nombreCaja(x.caja_id)}</td>
                  <td data-label="Servicio"><span className="caja-srv"><Icono n={iconoProducto(x.producto)} size={16} /></span> {x.producto}</td>
                  <td data-label="Valor" className="num">{pesos(signo(x) * +x.monto)}</td>
                  <td data-label="Adicional" className="num">{pesos(x.adicional)}</td>
                  <td data-label="Total" className="num"><b>{pesos(signo(x) * +x.monto + +x.adicional)}</b></td>
                  <td data-label="Referencia">{x.referencia || '—'}</td>
                  <td data-label="Estado">{x.anulada ? <span className="chip peligro">Anulada</span> : <span className="chip exito">Exitoso</span>}</td>
                </tr>))}</tbody>
            </table></div>
            {!filas.length && <p className="suave vacio">{cargando ? 'Cargando operaciones…' : 'No hay operaciones en este rango.'}</p>}
          </div>
        </section>)}
    </div>);
}
