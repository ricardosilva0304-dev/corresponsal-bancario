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
  const datos = x => [new Date(x.fecha).toLocaleString('es-CO', { timeZone: 'America/Bogota' }), x.producto, x.monto, x.adicional, x.referencia, x.perfiles?.nombre, x.anulada ? 'Anulada' : 'Válida'];
  const titulos = ['Fecha', 'Producto', 'Monto', 'Adicional', 'Referencia', 'Usuario', 'Estado'];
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
    <section className="card">
      <div className="total">Adicionales {pesos(suma('adicional'))}</div>
      <p>{validas.length} operaciones, {pesos(suma('monto'))} movidos</p>
      <table><thead><tr>{titulos.map(t => <th key={t}>{t}</th>)}</tr></thead>
        <tbody>{filas.map(x => <tr key={x.id}>{datos(x).map((v, i) => <td key={i}>{i === 2 || i === 3 ? pesos(v) : v}</td>)}</tr>)}</tbody></table>
    </section>
  </>);
}
