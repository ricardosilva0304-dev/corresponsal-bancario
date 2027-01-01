// Iconos de trazo (estilo línea), sin librerías externas
const rect = (x, y, w, h, r) => `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
const circ = (cx, cy, r) => `M${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}Z`;

const PATHS = {
  banco: ['M3 9.5L12 4l9 5.5', 'M4 9.5h16', 'M5.5 11v7', 'M9.5 11v7', 'M14.5 11v7', 'M18.5 11v7', 'M3 20.5h18'],
  usuario: [circ(12, 8, 4), 'M4 21c.8-4 4-6 8-6s7.2 2 8 6'],
  salir: ['M14 4h4a2 2 0 012 2v12a2 2 0 01-2 2h-4', 'M10 8l-4 4 4 4', 'M6 12h10'],
  calendario: [rect(3, 5, 18, 16, 2), 'M3 10h18', 'M8 3v4', 'M16 3v4'],
  reloj: [circ(12, 12, 9), 'M12 7v5l3 2'],
  bajar: ['M12 4v15', 'M6 13l6 6 6-6'],
  subir: ['M12 20V5', 'M6 11l6-6 6 6'],
  tarjeta: [rect(2, 5, 20, 14, 2), 'M2 10h20', 'M6 15h4'],
  transferir: ['M4 8h14l-4-4', 'M20 16H6l4 4'],
  codigo: ['M4 5v14', 'M7 5v14', 'M10 5v14', 'M13 5v14', 'M17 5v14', 'M20 5v14'],
  billetera: [rect(3, 6, 18, 13, 2), 'M3 10h18', 'M16 14.5h2'],
  monedas: ['M5 6c0 1.7 3.1 3 7 3s7-1.3 7-3-3.1-3-7-3-7 1.3-7 3z', 'M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6', 'M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6'],
  lista: ['M9 6h11', 'M9 12h11', 'M9 18h11', 'M4 6h.01', 'M4 12h.01', 'M4 18h.01'],
  calculadora: [rect(5, 3, 14, 18, 2), 'M9 7h6', 'M9 12h.01', 'M12 12h.01', 'M15 12h.01', 'M9 16h.01', 'M12 16h.01', 'M15 16h.01'],
  celular: [rect(7, 2, 10, 20, 2), 'M11 18h2'],
  candado: [rect(5, 11, 14, 10, 2), 'M8 11V8a4 4 0 018 0v3'],
  sobre: [rect(3, 5, 18, 14, 2), 'M3.5 7l8.5 6 8.5-6'],
  ajustes: [circ(12, 12, 3), 'M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1'],
  grafico: ['M4 20V10', 'M10 20V4', 'M16 20v-7', 'M22 20H2'],
  check: ['M5 12.5l4.5 4.5L19 7.5'],
  cerrar: ['M6 6l12 12', 'M18 6L6 18'],
  recibo: ['M6 3h12v18l-3-2-3 2-3-2-3 2z', 'M9 8h6', 'M9 12h6'],
  flecha: ['M5 12h14', 'M13 6l6 6-6 6'],
  alerta: [circ(12, 12, 9), 'M12 8v5', 'M12 16h.01'],
  escudo: ['M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z', 'M9 12l2 2 4-4'],
  menu: ['M4 7h16', 'M4 12h16', 'M4 17h16'],
  cambio: ['M7 7h12l-3-3', 'M17 17H5l3 3'],
  pantalla: [rect(3, 4, 18, 12, 2), 'M8 20h8', 'M12 16v4'],
  basura: ['M4 7h16', 'M9 7V4.5h6V7', 'M6.5 7l1 12.5h9l1-12.5'],
  clip: ['M20.5 11.5l-8.2 8.2a5.2 5.2 0 01-7.4-7.4l8.6-8.6a3.5 3.5 0 015 5l-8.6 8.6a1.8 1.8 0 01-2.6-2.6l7.9-7.9'],
  buscar: [circ(11, 11, 7), 'M20 20l-4.2-4.2'],
  imagen: [rect(3, 4, 18, 16, 2), 'M3 16l5.5-5.5 4.5 4.5 3-3L21 17', circ(8.5, 9, 1.6)],
};

export function Icono({ n, size = 22, sw = 2, className = '' }) {
  const d = PATHS[n] || PATHS.recibo;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw}
      strokeLinecap="round" strokeLinejoin="round" className={`ico ${className}`} aria-hidden="true">
      {d.map((p, i) => <path key={i} d={p} />)}
    </svg>);
}

// Icono según el nombre del producto (Retiro, Depósito, Recaudo de factura, Recarga...)
export function iconoProducto(nombre = '') {
  const n = nombre.toLowerCase();
  if (/retir/.test(n)) return 'subir';
  if (/consign|dep[oó]s/.test(n)) return 'bajar';
  if (/transfer/.test(n)) return 'transferir';
  if (/recarg|celular|saldo/.test(n)) return 'celular';
  if (/recaud|factur/.test(n)) return 'codigo';
  if (/servicio|pago/.test(n)) return 'tarjeta';
  return 'recibo';
}
