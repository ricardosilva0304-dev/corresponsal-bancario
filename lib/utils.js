// Utilidades compartidas: formato, lectura de códigos de barras y tarifas.

export const pesos = n => '$' + Number(n || 0).toLocaleString('es-CO', { maximumFractionDigits: 2 });
export const dia = d => new Date(d).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
// Inicio del día de hoy en Colombia (UTC-5, sin horario de verano)
export const inicioHoy = () => dia(Date.now()) + 'T00:00:00-05:00';
export const hora = f => new Date(f).toLocaleTimeString('es-CO', { timeZone: 'America/Bogota', hour: '2-digit', minute: '2-digit' });

// Pitido corto de confirmación (solo si la configuración lo activa)
export function pitido(freq = 880) {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const c = new Ctx(), o = c.createOscillator(), g = c.createGain();
    o.frequency.value = freq; g.gain.value = 0.08;
    o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + 0.15);
    setTimeout(() => c.close(), 400);
  } catch { /* sin audio: no pasa nada */ }
}

// ---- Lectura de códigos de barras de recibos ----
// Identificadores GS1 (AI) que usan los recibos de servicios:
//   415   código de la empresa que recibe el pago (13 dígitos)
//   8020  referencia de pago del cliente (longitud variable)
//   390n  valor a pagar; n = cantidad de decimales (3900 = pesos enteros)
//   96    fecha límite de pago (AAMMDD o AAAAMMDD)
const FECHA = f => {
  const d = f.length === 6 ? '20' + f : f.length === 8 ? f : null;
  if (!d) return undefined;
  const mes = +d.slice(4, 6), dia = +d.slice(6, 8);
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return undefined;
  return `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
};

// Convierte pares [AI, valor] en los datos del recibo
function desdePares(pares) {
  const r = {};
  for (const [ai, v] of pares) {
    if (ai === '415') r.clave = v.replace(/\D/g, '');
    else if (ai === '8020') r.ref = v.replace(/[^0-9A-Za-z]/g, '');
    else if (/^390\d$/.test(ai)) r.valor = Number(v.replace(/\D/g, '') || 0) / 10 ** Number(ai[3]);
    else if (ai === '96') r.fecha = FECHA(v.replace(/\D/g, ''));
  }
  return r;
}

// Separa el código con AI entre paréntesis "(415)...(8020)..." o con separador GS (\x1d)
function pares(s) {
  if (s.includes('(')) return [...s.matchAll(/\((\d{2,4})\)([^(]*)/g)].map(m => [m[1], m[2]]);
  return s.split('\x1d').filter(Boolean)
    .map(seg => seg.match(/^(390\d|8020|415|96)(.*)$/)).filter(Boolean)
    .map(m => [m[1], m[2]]);
}

// Sin separadores: 415 + 8020 + 390n + 96, en ese orden (lo habitual en los recibos)
const SIN_SEPARADORES = /^415(\d{13})(?:8020(\d+?))?(?:390(\d)(\d+?))?(?:96(\d{8}|\d{6}))?$/;

export function leerCodigo(raw) {
  // Quita el prefijo del lector: ]C1 (GS1-128), ]I2 (2 de 5 entrelazado), etc.
  const s = String(raw ?? '').trim().replace(/^\][A-Za-z]\d/, '').replace(/\s+/g, '');
  let d;
  if (s.includes('(') || s.includes('\x1d')) {
    d = desdePares(pares(s));
  } else {
    const m = s.match(SIN_SEPARADORES);
    const p = [];
    if (m) {
      p.push(['415', m[1]]);
      if (m[2]) p.push(['8020', m[2]]);
      if (m[4]) p.push(['390' + m[3], m[4]]);
      if (m[5]) p.push(['96', m[5]]);
    }
    d = desdePares(p);
  }
  // Si no es GS1 (EAN, código de barras de producto, etc.) se usa el texto tal cual
  if (!d.clave) d.clave = s;
  return d;
}

// Mismo cálculo que el trigger de la base de datos (adicional = tarifa fija + porcentaje)
export function calcular(tarifas, id, monto) {
  const lista = tarifas.filter(t => String(t.producto_id) === String(id));
  if (!lista.length) return 0;
  const t = lista.find(t => monto >= +t.desde && (t.hasta === null || monto <= +t.hasta));
  return t ? Math.round(+t.valor + monto * t.porcentaje / 100) : null;
}
