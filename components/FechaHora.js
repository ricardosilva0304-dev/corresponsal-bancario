'use client';
import { useEffect, useState } from 'react';
import { Icono } from './Iconos';

// Fecha y hora de Colombia (America/Bogota), siempre, sin importar la zona del dispositivo
export function FechaHora() {
  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setAhora(new Date()), 15000);
    return () => clearInterval(t);
  }, []);
  const zona = { timeZone: 'America/Bogota' };
  const fecha = ahora.toLocaleDateString('es-CO', { ...zona, day: 'numeric', month: 'long', year: 'numeric' });
  const hora = ahora.toLocaleTimeString('es-CO', { ...zona, hour: 'numeric', minute: '2-digit' });
  return (
    <div className="fecha-hora">
      <span><Icono n="calendario" size={20} /> Hoy: <b>{fecha}</b></span>
      <i aria-hidden="true" />
      <span><Icono n="reloj" size={20} /> <b>{hora}</b></span>
    </div>);
}
