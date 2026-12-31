// Apariencia de la aplicación: colores, forma, tipografía y densidad.
// Se guarda en la tabla `ajustes` (clave 'tema') como JSON y se aplica a todos los usuarios.

export const FUENTES = {
  sistema: { nombre: 'Sistema (recomendada)', familia: 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif' },
  arial: { nombre: 'Arial', familia: 'Arial, Helvetica, sans-serif' },
  trebuchet: { nombre: 'Trebuchet MS', familia: '"Trebuchet MS", Helvetica, sans-serif' },
  verdana: { nombre: 'Verdana', familia: 'Verdana, Geneva, sans-serif' },
  tahoma: { nombre: 'Tahoma', familia: 'Tahoma, Geneva, sans-serif' },
  georgia: { nombre: 'Georgia (con serif)', familia: 'Georgia, "Times New Roman", serif' },
};

export const DENSIDAD = {
  compacta: { tarj: 12, ctl: 6, gap: 6 },
  normal: { tarj: 16, ctl: 9, gap: 8 },
  amplia: { tarj: 22, ctl: 13, gap: 12 },
};

export const PRESETS = {
  Profesional: { primario: '#1d4ed8', acento: '#f59e0b', fondo: '#f4f6fa', superficie: '#ffffff', texto: '#111827', suave: '#6b7280', borde: '#d6dce6', exito: '#15803d', peligro: '#b91c1c', encabezado: 'barra' },
  'Verde bancario': { primario: '#047857', acento: '#facc15', fondo: '#f3f7f5', superficie: '#ffffff', texto: '#0f2a1f', suave: '#5b6f66', borde: '#cfdcd5', exito: '#047857', peligro: '#b91c1c', encabezado: 'barra' },
  'Gris elegante': { primario: '#374151', acento: '#2563eb', fondo: '#f5f5f4', superficie: '#ffffff', texto: '#1c1917', suave: '#78716c', borde: '#e7e5e4', exito: '#15803d', peligro: '#b91c1c', encabezado: 'lineal' },
  Oscuro: { primario: '#7ea6ff', acento: '#facc15', fondo: '#0f141d', superficie: '#1a2130', texto: '#e8ecf3', suave: '#9aa4b5', borde: '#343e52', exito: '#4ade80', peligro: '#f87171', encabezado: 'lineal' },
};

export const COLOR_KEYS = ['primario', 'acento', 'fondo', 'superficie', 'texto', 'suave', 'borde', 'exito', 'peligro'];

export const BASE = {
  preset: 'Profesional', ...PRESETS.Profesional,
  radio: 8, tamano: 16, densidad: 'normal', ancho: 1100, fuente: 'sistema',
  rayas: false, logo: '', mostrar_logo: false,
};

const hex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const num = (v, min, max, def) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def; };

// Une lo guardado (JSON o null) con los valores por defecto, validando cada campo
export function combinar(json) {
  let g = {};
  try { g = JSON.parse(json || '{}') || {}; } catch { g = {}; }
  const t = { ...BASE, ...(PRESETS[g.preset] || {}), ...g };
  for (const k of COLOR_KEYS) if (!hex(t[k])) t[k] = (PRESETS[g.preset] || {})[k] || BASE[k];
  t.radio = num(t.radio, 0, 24, BASE.radio);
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

// Luminancia relativa (0 negro, 1 blanco) para elegir texto legible sobre el color principal
const lum = h => {
  const n = parseInt(h.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};

// Escribe las variables CSS en <html>. Cada campo de la configuración tiene su variable.
export function aplicarTema(t) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement, s = root.style;
  const d = DENSIDAD[t.densidad] || DENSIDAD.normal;
  const set = (k, v) => s.setProperty(k, v);
  set('--primario', t.primario);
  set('--primario-texto', lum(t.primario) > 0.35 ? '#111827' : '#ffffff');
  set('--acento', t.acento);
  set('--fondo', t.fondo);
  set('--superficie', t.superficie);
  set('--texto', t.texto);
  set('--suave', t.suave);
  set('--borde', t.borde);
  set('--exito', t.exito);
  set('--peligro', t.peligro);
  set('--radio', t.radio + 'px');
  set('--tam', t.tamano + 'px');
  set('--ancho', t.ancho + 'px');
  set('--pad-tarj', d.tarj + 'px');
  set('--pad-ctl', `${d.ctl}px 12px`);
  set('--hueco', d.gap + 'px');
  set('--fuente', FUENTES[t.fuente].familia);
  s.colorScheme = lum(t.fondo) < 0.2 ? 'dark' : 'light';
  root.dataset.rayas = t.rayas ? 'si' : 'no';
  root.dataset.encabezado = t.encabezado;
}
