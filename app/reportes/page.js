'use client';
import { useEffect, useState } from 'react';
import { useApp } from '../../components/Shell';
import { db, ok } from '../../lib/supabase';
import { dia, pesos } from '../../lib/utils';

export default function Reportes() {
  const { productos } = useApp();
  const [f, setF] = useState({ de: dia(Date.now()), ha: dia(Date.now()), prod: '' });
  const [filas, setFilas] = useState([]);
  useEffect(() => {
    let vigente = true;
    (async () => {
      const todo = [];
      for (let i = 0; ; i += 1000) {
        let q = db.from('transacciones').select('*, perfiles(nombre)')
          .gte('fecha', f.de + 'T00:00:00-05:00').lte('fecha', f.ha + 'T23:59:59.999-05:00')
          .order('fecha', { ascending: false }).range(i, i + 999);
        if (f.prod) q = q.eq('producto_id', f.prod);
        const d = ok(await q); todo.push(...d);
        if (d.length < 1000) break;
      }
      if (vigente) setFilas(todo);
    })();
    return () => { vigente = false; };
  }, [f]);
  const validas = filas.filter(x => !x.anulada);
  const suma = k => validas.reduce((a, x) => a + +x[k], 0);
  const campo = k => ({ value: f[k], onChange: e => setF({ ...f, [k]: e.target.value }) });
  const datos = x => [new Date(x.fecha).toLocaleString('es-CO', { timeZone: 'America/Bogota' }), x.producto, x.monto, x.adicional, +x.monto + +x.adicional, x.referencia, x.perfiles?.nombre, x.anulada ? 'Anulada' : 'Válida'];
  const titulos = ['Fecha', 'Producto', 'Recibo', 'Adicional', 'Total', 'Referencia', 'Cajero', 'Estado'];
  const MONEDA = [2, 3, 4];
  function descargar() {
    const c = v => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + [titulos, ...filas.map(datos)].map(r => r.map(c).join(';')).join('\n')], { type: 'text/csv' }));
    a.download = `reporte_${f.de}_${f.ha}.csv`; a.click();
  }
  return (<>
    <section className="card fila">
      <label>Desde<input type="date" {...campo('de')} /></label>
      <label>Hasta<input type="date" {...campo('ha')} /></label>
      <label>Producto<select {...campo('prod')}><option value="">Todos</option>
        {productos.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>
      <button onClick={descargar}>Descargar CSV</button>
    </section>
    <section className="resumen">
      <div className="tarjeta"><span>Operaciones válidas</span><b>{validas.length}</b></div>
      <div className="tarjeta"><span>Valor de recibos</span><b>{pesos(suma('monto'))}</b></div>
      <div className="tarjeta"><span>Adicionales</span><b>{pesos(suma('adicional'))}</b></div>
      <div className="tarjeta destacada"><span>Total cobrado</span><b>{pesos(suma('monto') + suma('adicional'))}</b></div>
    </section>
    <section className="card">
      <div className="tabla-wrap"><table>
        <thead><tr>{titulos.map((t, i) => <th key={t} className={MONEDA.includes(i) ? 'num' : ''}>{t}</th>)}</tr></thead>
        <tbody>{filas.map(x => <tr key={x.id} className={x.anulada ? 'anulada' : ''}>
          {datos(x).map((v, i) => <td key={i} className={MONEDA.includes(i) ? 'num' : ''}>{i === 0 ? v : MONEDA.includes(i) ? pesos(v) : v}</td>)}
        </tr>)}</tbody>
      </table></div>
      {!filas.length && <p className="suave">No hay operaciones en este rango.</p>}
    </section>
  </>);
}
