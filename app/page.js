'use client';
import { useRef, useState } from 'react';
import { useApp } from '../components/Shell';
import { db, ok } from '../lib/supabase';
import { leerCodigo, calcular, pesos } from '../lib/utils';

const vacio = { producto_id: '', monto: '', referencia: '', codigo: null };

export default function Registrar() {
  const { productos, tarifas, ajustes } = useApp();
  const [f, setF] = useState(vacio);
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const scan = useRef();
  const activos = productos.filter(p => p.activo);
  const extra = f.producto_id && f.monto !== '' ? calcular(tarifas, f.producto_id, +f.monto) : undefined;
  const campo = k => ({ value: f[k], onChange: e => setF({ ...f, [k]: e.target.value }) });

  function escanear(e) {
    if (e.key !== 'Enter') return;
    const codigo = e.target.value.trim();
    if (!codigo) return;
    const d = leerCodigo(codigo);
    const p = activos.find(p => p.codigo_barras === d.clave);
    setF({ producto_id: p?.id ?? '', monto: d.valor ?? '', referencia: d.ref ?? '', codigo });
    setAviso((p ? `Detectado: ${p.nombre}` : `Código nuevo: ${d.clave}. Elige el producto.`) + (d.fecha ? ` Vence ${d.fecha}.` : ''));
    e.target.value = '';
  }
  async function guardar() {
    if (!f.producto_id || f.monto === '') return alert('Elige el producto y escribe el monto.');
    setOcupado(true);
    try {
      const r = ok(await db.from('transacciones').insert({ ...f, monto: +f.monto }).select().single());
      setAviso(`Registrado: ${r.producto}, adicional ${pesos(r.adicional)}`);
      setF(vacio); scan.current.focus();
    } finally { setOcupado(false); }
  }
  return (
    <section className="card">
      {ajustes.mensaje && <p>{ajustes.mensaje}</p>}
      <input ref={scan} className="scan" autoFocus placeholder="Escanea el código de barras" onKeyDown={escanear} />
      <p aria-live="polite">{aviso}</p>
      <div className="fila">
        <label>Producto<select {...campo('producto_id')}><option value="">Elige…</option>
          {activos.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>
        <label>Monto<input type="number" min="0" {...campo('monto')} /></label>
        <label>Referencia<input {...campo('referencia')} /></label>
      </div>
      <div className="total">{extra === undefined ? '' : extra === null ? 'No hay tarifa para ese monto' : `Adicional ${pesos(extra)} · Total ${pesos(+f.monto + extra)}`}</div>
      <button className="p" onClick={guardar} disabled={ocupado}>Registrar operación</button>
    </section>);
}
