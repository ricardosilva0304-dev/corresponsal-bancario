'use client';
import { useCallback, useEffect, useState } from 'react';
import { db } from '../lib/supabase';
import { Icono } from './Iconos';

// Pantalla para elegir caja. Se actualiza en tiempo real cuando otro equipo ocupa o libera una caja.
export function CajaPicker({ sesion, operador, onElegir, onConfig }) {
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

  const lista = cajas ?? [];
  return (
    <div className="picker-pro">
      <header className="picker-cab">
        <span className="picker-marca"><Icono n="banco" size={28} sw={2} /></span>
        <div>
          <h1>Elige tu caja</h1>
          <p>Toca tu caja para empezar. Las ocupadas aparecen bloqueadas y se actualizan solas.</p>
        </div>
      </header>

      <div className="cuadros">
        {lista.map(c => {
          if (c.mia) return (
            <button key={c.id} className="cuadro mia" disabled={trabajando} onClick={() => onElegir({ id: c.id, nombre: c.nombre })}>
              <span className="cuadro-ico"><Icono n="pantalla" size={44} sw={1.8} /></span>
              <strong>{c.nombre}</strong>
              <small>Tu caja en este equipo</small>
              <span className="etiqueta">Continuar</span>
            </button>);
          if (c.ocupada) return (
            <div key={c.id} className="cuadro ocupada" aria-disabled="true">
              <span className="cuadro-ico"><Icono n="candado" size={44} sw={1.8} /></span>
              <strong>{c.nombre}</strong>
              <small>Ocupada · {c.operador || 'otro equipo'}</small>
            </div>);
          return (
            <button key={c.id} className="cuadro libre" disabled={trabajando} onClick={() => tomar(c)}>
              <span className="cuadro-ico"><Icono n="pantalla" size={44} sw={1.8} /></span>
              <strong>{c.nombre}</strong>
              <small>Libre</small>
              <span className="etiqueta">Entrar</span>
            </button>);
        })}

        <button className="cuadro config" onClick={onConfig}>
          <span className="cuadro-ico"><Icono n="ajustes" size={44} sw={1.8} /></span>
          <strong>Configuración</strong>
          <small>Tarifas, productos y usuarios</small>
        </button>
      </div>

      {msg && <p className="estado error">{msg}</p>}
    </div>);
}
