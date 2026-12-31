// Apariencia de la aplicación. Se guarda en `ajustes` (clave 'tema') como JSON y aplica a todos los usuarios.
// La tipografía es fija: Plus Jakarta Sans (se carga en app/layout.js).

export const DENSIDAD = {
  compacta: { tarj: 14, ctl: 8, gap: 8 },
  normal: { tarj: 20, ctl: 11, gap: 12 },
  amplia: { tarj: 26, ctl: 14, gap: 16 },
};

// acciones: colores de los botones de operación (uno por producto, en orden)
// side_*: colores del menú lateral
export const PRESETS = {
  Profesional: { primario: '#1d4ed8', acento: '#f59e0b', fondo: '#eef3fa', superficie: '#ffffff', texto: '#0f172a', suave: '#64748b', borde: '#dbe2ec', exito: '#15803d', peligro: '#dc2626', acciones: ['#1d4ed8', '#15803d', '#7c3aed', '#0891b2', '#ea580c'], side_fondo: '#0c1222', side_texto: '#94a3b8', side_activo: '#1d4ed8', side_acento: '#f97316' },
  'Verde bancario': { primario: '#047857', acento: '#facc15', fondo: '#f0f6f3', superficie: '#ffffff', texto: '#0f2a1f', suave: '#5b6f66', borde: '#d3e2da', exito: '#047857', peligro: '#dc2626', acciones: ['#047857', '#0ea5e9', '#7c3aed', '#ca8a04', '#dc2626'], side_fondo: '#05261c', side_texto: '#9fc9b5', side_activo: '#047857', side_acento: '#facc15' },
  'Gris elegante': { primario: '#374151', acento: '#2563eb', fondo: '#f5f5f4', superficie: '#ffffff', texto: '#1c1917', suave: '#78716c', borde: '#e7e5e4', exito: '#15803d', peligro: '#be123c', acciones: ['#374151', '#2563eb', '#0f766e', '#b45309', '#be123c'], side_fondo: '#1c1917', side_texto: '#a8a29e', side_activo: '#374151', side_acento: '#f59e0b' },
  Oscuro: { primario: '#3b82f6', acento: '#facc15', fondo: '#0b1120', superficie: '#131c2e', texto: '#e8ecf3', suave: '#94a3b8', borde: '#26334a', exito: '#4ade80', peligro: '#f87171', acciones: ['#3b82f6', '#22c55e', '#a855f7', '#06b6d4', '#f97316'], side_fondo: '#070b14', side_texto: '#8b97ab', side_activo: '#2563eb', side_acento: '#22c55e' },
};

export const COLOR_KEYS = ['primario', 'acento', 'fondo', 'superficie', 'texto', 'suave', 'borde', 'exito', 'peligro', 'side_fondo', 'side_texto', 'side_activo', 'side_acento'];
export const NOMBRES_ACCION = ['Botón 1 (ej. Depósito)', 'Botón 2 (ej. Retiro)', 'Botón 3 (ej. Servicios)', 'Botón 4 (ej. Recarga)', 'Botón 5 (ej. Otro)'];

export const BASE = {
  preset: 'Profesional', ...PRESETS.Profesional,
  radio: 14, tamano: 16, densidad: 'normal', ancho: 1240,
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
  set('--side-fondo', t.side_fondo);
  set('--side-texto', t.side_texto);
  set('--side-activo', t.side_activo);
  set('--side-acento', t.side_acento);
  t.acciones.forEach((c, i) => { set(`--acc${i + 1}`, c); set(`--acc${i + 1}-t`, textoSobre(c)); });
  set('--radio', t.radio + 'px');
  set('--tam', t.tamano + 'px');
  set('--ancho', t.ancho + 'px');
  set('--pad-tarj', d.tarj + 'px');
  set('--pad-ctl', `${d.ctl}px 14px`);
  set('--hueco', d.gap + 'px');
  s.colorScheme = lum(t.fondo) < 0.2 ? 'dark' : 'light';
  root.dataset.rayas = t.rayas ? 'si' : 'no';
}
