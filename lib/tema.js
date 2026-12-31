// Apariencia de la aplicación. Se guarda en `ajustes` (clave 'tema') como JSON y aplica a todos los usuarios.

export const FUENTES = {
  sistema: { nombre: 'Sistema (recomendada)', familia: 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif' },
  arial: { nombre: 'Arial', familia: 'Arial, Helvetica, sans-serif' },
  trebuchet: { nombre: 'Trebuchet MS', familia: '"Trebuchet MS", Helvetica, sans-serif' },
  verdana: { nombre: 'Verdana', familia: 'Verdana, Geneva, sans-serif' },
  tahoma: { nombre: 'Tahoma', familia: 'Tahoma, Geneva, sans-serif' },
  georgia: { nombre: 'Georgia (con serif)', familia: 'Georgia, "Times New Roman", serif' },
};

export const DENSIDAD = {
  compacta: { tarj: 14, ctl: 8, gap: 8 },
  normal: { tarj: 20, ctl: 11, gap: 12 },
  amplia: { tarj: 26, ctl: 14, gap: 16 },
};

// Colores de los 5 botones de operación (uno por producto, en orden)
export const PRESETS = {
  Profesional: { primario: '#1d4ed8', acento: '#f59e0b', fondo: '#eef3fa', superficie: '#ffffff', texto: '#0f172a', suave: '#64748b', borde: '#dbe2ec', exito: '#15803d', peligro: '#dc2626', encabezado: 'barra', acciones: ['#1d4ed8', '#15803d', '#7c3aed', '#0891b2', '#ea580c'] },
  'Verde bancario': { primario: '#047857', acento: '#facc15', fondo: '#f0f6f3', superficie: '#ffffff', texto: '#0f2a1f', suave: '#5b6f66', borde: '#d3e2da', exito: '#047857', peligro: '#dc2626', encabezado: 'barra', acciones: ['#047857', '#0ea5e9', '#7c3aed', '#ca8a04', '#dc2626'] },
  'Gris elegante': { primario: '#374151', acento: '#2563eb', fondo: '#f5f5f4', superficie: '#ffffff', texto: '#1c1917', suave: '#78716c', borde: '#e7e5e4', exito: '#15803d', peligro: '#be123c', encabezado: 'lineal', acciones: ['#374151', '#2563eb', '#0f766e', '#b45309', '#be123c'] },
  Oscuro: { primario: '#3b82f6', acento: '#facc15', fondo: '#0b1120', superficie: '#131c2e', texto: '#e8ecf3', suave: '#94a3b8', borde: '#26334a', exito: '#4ade80', peligro: '#f87171', encabezado: 'lineal', acciones: ['#3b82f6', '#22c55e', '#a855f7', '#06b6d4', '#f97316'] },
};

export const COLOR_KEYS = ['primario', 'acento', 'fondo', 'superficie', 'texto', 'suave', 'borde', 'exito', 'peligro'];
export const NOMBRES_ACCION = ['Botón 1 (ej. Depósito)', 'Botón 2 (ej. Retiro)', 'Botón 3 (ej. Servicios)', 'Botón 4 (ej. Recarga)', 'Botón 5 (ej. Otro)'];

export const BASE = {
  preset: 'Profesional', ...PRESETS.Profesional,
  radio: 14, tamano: 16, densidad: 'normal', ancho: 1240, fuente: 'sistema',
  rayas: false, logo: '', mostrar_logo: false,
};

const hex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const num = (v, min, max, def) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def; };

// Une lo guardado (JSON o null) con los valores por defecto, validando cada campo
export function combinar(json) {
  let g = {};
  try { g = JSON.parse(json || '{}') || {}; } catch { g = {}; }
  const base = { ...BASE, ...(PRESETS[g.preset] || {}) };
  const t = { ...base, ...g };
  for (const k of COLOR_KEYS) if (!hex(t[k])) t[k] = base[k];
  const acc = Array.isArray(t.acciones) ? t.acciones : [];
  t.acciones = base.acciones.map((c, i) => (hex(acc[i]) ? acc[i] : c));
  t.radio = num(t.radio, 0, 28, BASE.radio);
  t.tamano = num(t.tamano, 12, 22, BASE.tamano);
  t.ancho = num(t.ancho, 700, 1800, BASE.ancho);
  if (!DENSIDAD[t.densidad]) t.densidad = BASE.densidad;
  if (!FUENTES[t.fuente]) t.fuente = BASE.fuente;
  if (!['barra', 'lineal'].includes(t.encabezado)) t.encabezado = 'barra';
  t.rayas = !!t.rayas;
  t.mostrar_logo = !!t.mostrar_logo;
  t.logo = /^https?:\/\//.test(t.logo || '') ? t.logo : '';
  return t;
}

// Luminancia relativa (0 negro, 1 blanco)
const lum = h => {
  const n = parseInt(h.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};

// Texto legible sobre un color de fondo
export const textoSobre = h => (lum(h) > 0.35 ? '#111827' : '#ffffff');

const oscurecer = (h, f) => {
  const n = parseInt(h.slice(1), 16);
  return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(v * (1 - f)).toString(16).padStart(2, '0')).join('');
};

// Escribe las variables CSS en <html>
export function aplicarTema(t) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement, s = root.style;
  const d = DENSIDAD[t.densidad] || DENSIDAD.normal;
  const set = (k, v) => s.setProperty(k, v);
  set('--primario', t.primario);
  set('--primario-2', oscurecer(t.primario, 0.28));
  set('--primario-texto', textoSobre(t.primario));
  set('--acento', t.acento);
  set('--fondo', t.fondo);
  set('--superficie', t.superficie);
  set('--texto', t.texto);
  set('--suave', t.suave);
  set('--borde', t.borde);
  set('--exito', t.exito);
  set('--peligro', t.peligro);
  t.acciones.forEach((c, i) => { set(`--acc${i + 1}`, c); set(`--acc${i + 1}-t`, textoSobre(c)); });
  set('--radio', t.radio + 'px');
  set('--tam', t.tamano + 'px');
  set('--ancho', t.ancho + 'px');
  set('--pad-tarj', d.tarj + 'px');
  set('--pad-ctl', `${d.ctl}px 14px`);
  set('--hueco', d.gap + 'px');
  set('--fuente', FUENTES[t.fuente].familia);
  s.colorScheme = lum(t.fondo) < 0.2 ? 'dark' : 'light';
  root.dataset.rayas = t.rayas ? 'si' : 'no';
  root.dataset.encabezado = t.encabezado;
}
