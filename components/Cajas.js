'use client';
import { useCallback, useEffect, useState } from 'react';
import { db } from '../lib/supabase';
import { Icono } from './Iconos';

// Pantalla para elegir caja. Se actualiza en tiempo real cuando otro equipo ocupa o libera una caja.
export function CajaPicker({ sesion, operador, onElegir, onSalir }) {
  const [cajas, setCajas] = useState(null);
  const [trabajando, setTrabajando] = useState(false);
  const [msg, setMsg] = useState('');

  const cargar = useCallback(async () => {
    const { data, error } = await db.rpc('estado_cajas', { p_sesion: sesion });
    if (error) setMsg(error.message); else setCajas(data);
  }, [sesion]);

  useEffect(() => {
    if (!sesion) return;
    cargar();
    const canal = db.channel('picker-cajas')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'cajas' }, () => cargar())
      .subscribe();
    return () => { db.removeChannel(canal); };
  }, [sesion, cargar]);

  async function tomar(c) {
    setTrabajando(true); setMsg('');
    const { error } = await db.rpc('tomar_caja', { p_caja: c.id, p_sesion: sesion, p_operador: operador });
    setTrabajando(false);
    if (error) { setMsg(error.message); return cargar(); }
    onElegir({ id: c.id, nombre: c.nombre });
  }

  async function habilitar() {
    setTrabajando(true); setMsg('');
    const { data, error } = await db.rpc('abrir_caja_nueva', { p_sesion: sesion, p_operador: operador });
    if (error) { setTrabajando(false); return setMsg(error.message); }
    const { data: fila } = await db.from('cajas').select('nombre').eq('id', data).single();
    setTrabajando(false);
    onElegir({ id: data, nombre: fila?.nombre ?? `Caja ${data}` });
  }

  const lista = cajas ?? [];
  const todasOcupadas = lista.length > 0 && lista.every(c => c.ocupada && !c.mia);
  return (
    <div className="picker">
      <section className="picker-card">
        <div className="picker-marca"><Icono n="banco" size={30} sw={2} /></div>
        <h1>¿En qué caja trabajas?</h1>
        <p className="suave">Elige una caja libre. Las ocupadas por otro equipo aparecen bloqueadas y se actualizan solas.</p>

        <div className="cajas-grid">
          {lista.map(c => {
            const clase = c.mia ? 'mia' : c.ocupada ? 'ocupada' : 'libre';
            return (
              <div key={c.id} className={`caja-card ${clase}`}>
                <div className="caja-ico"><Icono n="pantalla" size={28} /></div>
                <div className="caja-info">
                  <strong>{c.nombre}</strong>
                  <small>
                    {c.mia ? 'Tu caja en este equipo' : c.ocupada ? `Ocupada · ${c.operador || 'otro equipo'}` : 'Libre'}
                  </small>
                </div>
                {c.mia && <button className="p" disabled={trabajando} onClick={() => onElegir({ id: c.id, nombre: c.nombre })}>Continuar</button>}
                {!c.mia && !c.ocupada && <button className="p" disabled={trabajando} onClick={() => tomar(c)}>Entrar</button>}
                {!c.mia && c.ocupada && <span className="bloqueada"><Icono n="candado" size={18} /></span>}
              </div>);
          })}
        </div>

        {todasOcupadas && (
          <div className="habilitar">
            <p>Todas las cajas están ocupadas.</p>
            <button className="p bloque" disabled={trabajando} onClick={habilitar}>
              <Icono n="check" size={18} sw={2.6} /> Habilitar una caja nueva
            </button>
          </div>)}

        {msg && <p className="estado error">{msg}</p>}
        <button className="s bloque salir-picker" onClick={onSalir}><Icono n="salir" size={18} /> Cerrar sesión</button>
      </section>
    </div>);
}
