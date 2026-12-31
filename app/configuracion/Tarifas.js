'use client';
import { useEffect, useMemo, useState } from 'react';
import { db } from '../../lib/supabase';
import { calcular, pesos } from '../../lib/utils';
import { Icono } from '../../components/Iconos';

const fmt = n => (n === Infinity ? 'sin límite' : pesos(n));
const aFila = t => ({ key: t.id, id: t.id, desde: String(t.desde), hasta: t.hasta == null ? '' : String(t.hasta), valor: String(t.valor), porcentaje: String(t.porcentaje) });
const nueva = () => ({ key: 'n' + Math.random().toString(36).slice(2), id: null, desde: '', hasta: '', valor: '0', porcentaje: '0' });

// Editor visual de adicionales por franja de monto, con simulador y validación
export function Tarifas({ productos, cargar }) {
  const activos = productos.filter(p => p.activo);
  const [pid, setPid] = useState('');
  const [filas, setFilas] = useState([]);
  const [originales, setOriginales] = useState([]);
  const [simulado, setSimulado] = useState('100000');
  const [msg, setMsg] = useState({ tipo: '', texto: '' });
  const [guardando, setGuardando] = useState(false);

  useEffect(() => { if (!pid && activos.length) setPid(String(activos[0].id)); }, [activos, pid]);

  async function leer(id) {
    if (!id) return;
    const { data, error } = await db.from('tarifas').select().eq('producto_id', id).order('desde');
    if (error) return setMsg({ tipo: 'error', texto: error.message });
    setFilas(data.map(aFila));
    setOriginales(data.map(t => t.id));
    setMsg({ tipo: '', texto: '' });
  }
  useEffect(() => { leer(pid); }, [pid]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (key, campo, v) => setFilas(fs => fs.map(f => (f.key === key ? { ...f, [campo]: v } : f)));

  // Franjas ordenadas y numéricas
  const ordenadas = useMemo(() => filas
    .map(f => ({ ...f, d: Number(f.desde || 0), h: f.hasta === '' ? Infinity : Number(f.hasta), v: Number(f.valor || 0), p: Number(f.porcentaje || 0) }))
    .sort((a, b) => a.d - b.d), [filas]);

  const problemas = useMemo(() => {
    const out = [];
    ordenadas.forEach((f, i) => {
      if (f.h < f.d) out.push(`La franja desde ${fmt(f.d)} tiene el límite «Hasta» menor que «Desde».`);
      if (i > 0) {
        const p = ordenadas[i - 1];
        if (f.d <= p.h) out.push(`Las franjas desde ${fmt(p.d)} y desde ${fmt(f.d)} se cruzan. Un mismo monto no puede tener dos adicionales.`);
        else if (f.d > p.h + 1) out.push(`No hay cobro para montos entre ${fmt(p.h + 1)} y ${fmt(f.d - 1)}.`);
      }
    });
    if (ordenadas.length && ordenadas[0].d > 0) out.push(`No hay cobro para montos entre $0 y ${fmt(ordenadas[0].d - 1)}.`);
    if (ordenadas.length && ordenadas[ordenadas.length - 1].h !== Infinity) out.push('La última franja debe dejar «Hasta» vacío para cubrir montos altos.');
    return out;
  }, [ordenadas]);

  const lista = ordenadas.map(f => ({ producto_id: pid, desde: f.d, hasta: f.h === Infinity ? null : f.h, valor: f.v, porcentaje: f.p }));
  const extra = pid ? calcular(lista, pid, Number(simulado || 0)) : undefined;

  async function guardar() {
    if (problemas.length) return setMsg({ tipo: 'error', texto: 'Corrige los puntos marcados antes de guardar.' });
    setGuardando(true);
    try {
      const ids = filas.filter(f => f.id).map(f => f.id);
      const borrar = originales.filter(id => !ids.includes(id));
      if (borrar.length) { const r = await db.from('tarifas').delete().in('id', borrar); if (r.error) throw r.error; }
      // Actualizar las existentes (sin enviar id a una inserción)
      const actualizar = ordenadas.filter(f => f.id).map(f => db.from('tarifas').update({
        desde: f.d, hasta: f.h === Infinity ? null : f.h, valor: f.v, porcentaje: f.p,
      }).eq('id', f.id));
      for (const r of await Promise.all(actualizar)) if (r.error) throw r.error;
      const nuevas = ordenadas.filter(f => !f.id).map(f => ({
        producto_id: Number(pid), desde: f.d, hasta: f.h === Infinity ? null : f.h, valor: f.v, porcentaje: f.p,
      }));
      if (nuevas.length) { const r = await db.from('tarifas').insert(nuevas); if (r.error) throw r.error; }
      setMsg({ tipo: 'ok', texto: 'Tarifas guardadas. Ya se aplican en Registrar.' });
      await leer(pid);
      cargar?.();
    } catch (e) {
      setMsg({ tipo: 'error', texto: e.message });
    } finally { setGuardando(false); }
  }

  if (!activos.length) return <section className="card"><p className="suave">No hay productos activos. Agrégalos primero en Productos.</p></section>;
  const producto = activos.find(p => String(p.id) === pid);
  return (
    <section className="card tarifas">
      <h2 className="titulo"><Icono n="monedas" size={22} /> Adicionales por monto</h2>
      <p className="suave">El adicional del corresponsal depende del valor del recibo. Cada franja cubre un rango: el cobro es <b>adicional fijo + % del valor</b>. Las franjas no pueden cruzarse ni dejar huecos.</p>

      <div className="rejilla">
        <label>Producto
          <select value={pid} onChange={e => setPid(e.target.value)}>
            {activos.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select></label>
        <div className="fila-botones"><button className="s" onClick={() => setFilas(fs => [...fs, nueva()])}><Icono n="check" size={18} /> Agregar franja</button></div>
      </div>

      {!filas.length && <p className="aviso-info">{producto?.nombre} no tiene franjas: su adicional es $0.</p>}

      {filas.length > 0 && (
        <div className="tabla-wrap">
          <table className="tabla-tarifas">
            <thead><tr>
              <th>Desde $</th><th>Hasta $</th><th>Adicional fijo $</th><th>Más %</th>
              <th className="num">Ejemplo: recibo {pesos(simulado)}</th><th></th>
            </tr></thead>
            <tbody>
              {ordenadas.map(f => (
                <tr key={f.key}>
                  <td><input type="number" min="0" step="any" value={f.desde} onChange={e => set(f.key, 'desde', e.target.value)} /></td>
                  <td><input type="number" min="0" step="any" value={f.hasta} placeholder="sin límite" onChange={e => set(f.key, 'hasta', e.target.value)} /></td>
                  <td><input type="number" min="0" step="any" value={f.valor} onChange={e => set(f.key, 'valor', e.target.value)} /></td>
                  <td><input type="number" min="0" step="any" value={f.porcentaje} onChange={e => set(f.key, 'porcentaje', e.target.value)} /></td>
                  <td className="num">{(() => {
                    const x = Number(simulado || 0);
                    const ok = x >= f.d && (f.h === Infinity || x <= f.h);
                    return ok ? `adicional ${pesos(Math.round(f.v + x * f.p / 100))}` : <span className="suave">—</span>;
                  })()}</td>
                  <td><button className="peligro-btn" onClick={() => setFilas(fs => fs.filter(x => x.key !== f.key))}>Quitar</button></td>
                </tr>))}
            </tbody>
          </table>
        </div>)}

      <div className="simulador">
        <label>Probar un recibo de…
          <input type="number" min="0" step="any" value={simulado} onChange={e => setSimulado(e.target.value)} /></label>
        <div className="resultado">
          {extra === null ? <span className="error">Ese valor no tiene franja: no se podrá registrar.</span>
            : <><span>Adicional <b>{pesos(extra)}</b></span><span>Total a cobrar <b>{pesos(Number(simulado || 0) + extra)}</b></span></>}
        </div>
      </div>

      {problemas.length > 0 && (
        <ul className="problemas">{problemas.map((p, i) => <li key={i}><Icono n="alerta" size={16} /> {p}</li>)}</ul>)}

      <div className="acciones-form">
        <button className="p" onClick={guardar} disabled={guardando}><Icono n="check" size={18} sw={2.6} /> Guardar tarifas de {producto?.nombre}</button>
        {msg.texto && <p className={`estado ${msg.tipo}`}>{msg.texto}</p>}
      </div>
    </section>);
}
