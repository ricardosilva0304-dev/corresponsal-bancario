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

// Reloj grande del menú lateral: hora, minutos y segundos de Colombia, en vivo
export function RelojLateral() {
  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setAhora(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  const partes = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Bogota', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(ahora);
  const v = t => partes.find(x => x.type === t)?.value ?? '00';
  const fecha = ahora.toLocaleDateString('es-CO', { timeZone: 'America/Bogota', weekday: 'long', day: 'numeric', month: 'short' });
  const dia = fecha.charAt(0).toUpperCase() + fecha.slice(1);
  return (
    <div className="side-reloj">
      <small>{dia}</small>
      <div className="digitos"><b>{v('hour')}</b><b className="mm">{v('minute')}</b><sup>{v('second')}</sup></div>
    </div>);
}
