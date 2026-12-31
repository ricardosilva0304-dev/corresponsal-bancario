'use client';
import { useEffect, useState } from 'react';
import { useApp } from '../../components/Shell';
import { Icono, iconoProducto } from '../../components/Iconos';
import { db, ok } from '../../lib/supabase';
import { dia, pesos } from '../../lib/utils';

// Fechas YYYY-MM-DD en hora de Colombia
const restarDias = n => dia(Date.now() - n * 86400000);
const primerDiaMes = () => dia(Date.now()).slice(0, 8) + '01';
const RANGOS = [
  ['Hoy', () => [dia(Date.now()), dia(Date.now())]],
  ['Ayer', () => [restarDias(1), restarDias(1)]],
  ['Últimos 7 días', () => [restarDias(6), dia(Date.now())]],
  ['Este mes', () => [primerDiaMes(), dia(Date.now())]],
];

export default function Reportes() {
  const { productos } = useApp();
  const [f, setF] = useState({ de: dia(Date.now()), ha: dia(Date.now()), prod: '' });
  const [filas, setFilas] = useState([]);
  const [cargando, setCargando] = useState(true);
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
          const d = ok(await q); todo.push(...d);
          if (d.length < 1000) break;
        }
      } catch { /* ok() ya mostró el error */ }
      if (vigente) { setFilas(todo); setCargando(false); }
    })();
    return () => { vigente = false; };
  }, [f]);

  const validas = filas.filter(x => !x.anulada);
  const suma = k => validas.reduce((a, x) => a + +x[k], 0);
  const campo = k => ({ value: f[k], onChange: e => setF({ ...f, [k]: e.target.value }) });
  const titulos = ['Fecha', 'Producto', 'Recibo', 'Adicional', 'Total', 'Referencia', 'Cajero', 'Estado'];
  const MONEDA = [2, 3, 4];
  const datos = x => [new Date(x.fecha).toLocaleString('es-CO', { timeZone: 'America/Bogota' }), x.producto, x.monto, x.adicional, +x.monto + +x.adicional, x.referencia, x.perfiles?.nombre, x.anulada ? 'Anulada' : 'Válida'];

  function descargar() {
    const c = v => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + [titulos, ...filas.map(datos)].map(r => r.map(c).join(';')).join('\n')], { type: 'text/csv' }));
    a.download = `reporte_${f.de}_${f.ha}.csv`; a.click();
  }

  return (<>
    <section className="hero compacto">
      <div>
        <h1>Reportes</h1>
        <p>Consulta y descarga las operaciones por fecha y producto. Horario de Colombia.</p>
      </div>
    </section>

    <section className="panel">
      <div className="panel-body">
        <div className="rangos">
          {RANGOS.map(([n, r]) => (
            <button key={n} type="button" className={f.de === r()[0] && f.ha === r()[1] ? 'p' : 's'}
              onClick={() => { const [de, ha] = r(); setF({ ...f, de, ha }); }}>{n}</button>))}
        </div>
        <div className="rejilla">
          <label>Desde<input type="date" {...campo('de')} /></label>
          <label>Hasta<input type="date" {...campo('ha')} /></label>
          <label>Producto<select {...campo('prod')}><option value="">Todos</option>
            {productos.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>
          <button className="p" onClick={descargar} disabled={!filas.length}><Icono n="bajar" size={18} /> Descargar CSV</button>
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
        <div><small>Valor de recibos</small><b>{pesos(suma('monto'))}</b></div>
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

    <section className="panel">
      <header className="panel-head"><Icono n="grafico" size={20} /> Detalle de operaciones
        <span className="cuenta">{filas.length} registros</span></header>
      <div className="tabla-wrap">
        <table className="tabla-resp">
          <thead><tr>{titulos.map((t, i) => <th key={t} className={MONEDA.includes(i) ? 'num' : ''}>{t}</th>)}</tr></thead>
          <tbody>{filas.map(x => (
            <tr key={x.id} className={x.anulada ? 'anulada' : ''}>
              <td data-label="Fecha">{new Date(x.fecha).toLocaleString('es-CO', { timeZone: 'America/Bogota', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
              <td data-label="Producto"><span className="chip-prod"><Icono n={iconoProducto(x.producto)} size={16} /> {x.producto}</span></td>
              <td data-label="Recibo" className="num">{pesos(x.monto)}</td>
              <td data-label="Adicional" className="num">{pesos(x.adicional)}</td>
              <td data-label="Total" className="num"><b>{pesos(+x.monto + +x.adicional)}</b></td>
              <td data-label="Referencia">{x.referencia || '—'}</td>
              <td data-label="Cajero">{x.perfiles?.nombre || '—'}</td>
              <td data-label="Estado">{x.anulada ? <span className="chip peligro">Anulada</span> : <span className="chip exito">Válida</span>}</td>
            </tr>))}</tbody>
        </table>
      </div>
      {!filas.length && <p className="suave vacio">{cargando ? 'Cargando operaciones…' : 'No hay operaciones en este rango.'}</p>}
    </section>
  </>);
}
