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
  const { productos } = useApp();
  const [f, setF] = useState({ de: hoy(), ha: hoy(), prod: '', caja: '' });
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
          if (f.caja) q = q.eq('caja_id', f.caja);
          const d = ok(await q); todo.push(...d);
          if (d.length < 1000) break;
        }
      } catch { /* ok() ya mostró el error */ }
      if (vigente) { setFilas(todo); setCargando(false); }
    })();
    return () => { vigente = false; };
  }, [f, tick]);

  const nombreCaja = id => cajas.find(c => String(c.id) === String(id))?.nombre ?? 'Sin caja';
  const validas = useMemo(() => filas.filter(x => !x.anulada), [filas]);
  const suma = k => validas.reduce((a, x) => a + (k === 'monto' ? signo(x) : 1) * +x[k], 0);
  const porCaja = useMemo(() => agrupar(validas, x => nombreCaja(x.caja_id)), [validas, cajas]);
  const porProducto = useMemo(() => agrupar(validas, x => x.producto), [validas]);
  const campo = k => ({ value: f[k], onChange: e => setF({ ...f, [k]: e.target.value }) });
  const rangoActivo = r => { const [de, ha] = r(); return f.de === de && f.ha === ha; };

  const titulosDetalle = ['Fecha', 'Caja', 'Producto', 'Recibo', 'Adicional', 'Total', 'Referencia', 'Estado'];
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
  return (<>
    <section className="hero compacto">
      <div>
        <h1>Reportes</h1>
        <p>Por defecto se muestra el día de hoy. Hora de Colombia.</p>
      </div>
      <span className="en-vivo"><i /> En vivo</span>
    </section>

    <section className="panel">
      <div className="panel-body">
        <div className="rangos">
          {RANGOS.map(([n, r]) => (
            <button key={n} type="button" className={rangoActivo(r) ? 'p' : 's'}
              onClick={() => { const [de, ha] = r(); setF({ ...f, de, ha }); }}>{n}</button>))}
        </div>
        <div className="rejilla">
          <label>Desde<input type="date" {...campo('de')} /></label>
          <label>Hasta<input type="date" {...campo('ha')} /></label>
          <label>Caja<select {...campo('caja')}><option value="">Todas las cajas</option>
            {cajas.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}</select></label>
          <label>Producto<select {...campo('prod')}><option value="">Todos</option>
            {productos.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>
        </div>
        <div className="fila reporte-acciones">
          <div className="segmento" role="tablist" aria-label="Tipo de reporte">
            <button type="button" className={modo === 'resumen' ? 'p' : 's'} onClick={() => setModo('resumen')}>Resumido</button>
            <button type="button" className={modo === 'detalle' ? 'p' : 's'} onClick={() => setModo('detalle')}>Detallado</button>
          </div>
          <button className="s" onClick={descargar} disabled={!filas.length}><Icono n="bajar" size={18} /> Descargar CSV</button>
        </div>
      </div>
    </section>

    <section className="kpis">
      <div className="kpi" style={{ '--c': 'var(--primario)' }}>
        <span className="kpi-ico"><Icono n="lista" size={24} /></span>
        <div><small>Operaciones válidas</small><b>{validas.length}</b></div>
      </div>
      <div className="kpi" style={{ '--c': 'var(--acc4)' }}>
        <span className="kpi-ico"><Icono n="billetera" size={24} /></span>
        <div><small>Valor neto (retiros restan)</small><b>{pesos(suma('monto'))}</b></div>
      </div>
      <div className="kpi" style={{ '--c': 'var(--exito)' }}>
        <span className="kpi-ico"><Icono n="monedas" size={24} /></span>
        <div><small>Adicionales</small><b>{pesos(suma('adicional'))}</b></div>
      </div>
      <div className="kpi destacado">
        <span className="kpi-ico"><Icono n="calculadora" size={24} /></span>
        <div><small>Total cobrado</small><b>{pesos(suma('monto') + suma('adicional'))}</b></div>
      </div>
    </section>

    {modo === 'resumen' ? (
      <section className="dos">
        <div className="panel">
          <header className="panel-head"><Icono n="pantalla" size={20} /> Por caja</header>
          <div className="tabla-wrap"><table className="tabla-resp">
            <thead><tr><th>Caja</th><th className="num">Operaciones</th><th className="num">Recibo</th><th className="num">Adicional</th><th className="num">Total</th></tr></thead>
            <tbody>{porCaja.map(g => (
              <tr key={g.nombre}>
                <td data-label="Caja">{g.nombre}</td>
                <td data-label="Operaciones" className="num">{g.n}</td>
                <td data-label="Recibo" className="num">{pesos(g.monto)}</td>
                <td data-label="Adicional" className="num">{pesos(g.adic)}</td>
                <td data-label="Total" className="num"><b>{pesos(g.monto + g.adic)}</b></td>
              </tr>))}</tbody>
          </table></div>
          {!porCaja.length && <p className="suave vacio">{cargando ? 'Cargando…' : 'No hay operaciones en este rango.'}</p>}
        </div>
        <div className="panel">
          <header className="panel-head"><Icono n="codigo" size={20} /> Por producto</header>
          <div className="tabla-wrap"><table className="tabla-resp">
            <thead><tr><th>Producto</th><th className="num">Operaciones</th><th className="num">Recibo</th><th className="num">Adicional</th><th className="num">Total</th></tr></thead>
            <tbody>{porProducto.map(g => (
              <tr key={g.nombre}>
                <td data-label="Producto"><span className="chip-prod"><Icono n={iconoProducto(g.nombre)} size={16} /> {g.nombre}</span></td>
                <td data-label="Operaciones" className="num">{g.n}</td>
                <td data-label="Recibo" className="num">{pesos(g.monto)}</td>
                <td data-label="Adicional" className="num">{pesos(g.adic)}</td>
                <td data-label="Total" className="num"><b>{pesos(g.monto + g.adic)}</b></td>
              </tr>))}</tbody>
          </table></div>
        </div>
      </section>
    ) : (
      <section className="panel">
        <header className="panel-head"><Icono n="grafico" size={20} /> Detalle de operaciones
          <span className="cuenta">{filas.length} registros</span></header>
        <div className="tabla-wrap"><table className="tabla-resp">
          <thead><tr>{titulosDetalle.map((t, i) => <th key={t} className={MONEDA_DETALLE.includes(i) ? 'num' : ''}>{t}</th>)}</tr></thead>
          <tbody>{filas.map(x => (
            <tr key={x.id} className={x.anulada ? 'anulada' : ''}>
              <td data-label="Fecha">{new Date(x.fecha).toLocaleString('es-CO', { timeZone: 'America/Bogota', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
              <td data-label="Caja">{nombreCaja(x.caja_id)}</td>
              <td data-label="Producto"><span className="chip-prod"><Icono n={iconoProducto(x.producto)} size={16} /> {x.producto}</span></td>
              <td data-label="Recibo" className="num">{pesos(signo(x) * +x.monto)}</td>
              <td data-label="Adicional" className="num">{pesos(x.adicional)}</td>
              <td data-label="Total" className="num"><b>{pesos(signo(x) * +x.monto + +x.adicional)}</b></td>
              <td data-label="Referencia">{x.referencia || '—'}</td>
              <td data-label="Estado">{x.anulada ? <span className="chip peligro">Anulada</span> : <span className="chip exito">Válida</span>}</td>
            </tr>))}</tbody>
        </table></div>
        {!filas.length && <p className="suave vacio">{cargando ? 'Cargando operaciones…' : 'No hay operaciones en este rango.'}</p>}
      </section>)}
  </>);
}
