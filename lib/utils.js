export const pesos = n => '$' + Number(n || 0).toLocaleString('es-CO');
export const dia = d => new Date(d).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });

// GS1-128: 415 empresa, 8020 referencia, 3900 valor, 96 fecha límite
export function leerCodigo(raw) {
  const s = raw.replace(/^\]C1/, '').replace(/[()\s]/g, '');
  const m = s.match(/^415(\d{13})8020(.+)$/);
  if (!m) return { clave: s };
  let r = m[2], fecha, valor;
  const f = r.match(/96(20\d{6})$/);
  if (f) { fecha = f[1]; r = r.slice(0, f.index); }
  const i = r.lastIndexOf('3900');
  if (i > 0) { valor = Number(r.slice(i + 4).replace(/\D/g, '')); r = r.slice(0, i); }
  return { clave: m[1], ref: r.replace(/[^0-9A-Za-z]/g, ''), valor, fecha };
}

export function calcular(tarifas, id, monto) {
  const lista = tarifas.filter(t => t.producto_id == id);
  if (!lista.length) return 0;
  const t = lista.find(t => monto >= +t.desde && (t.hasta === null || monto <= +t.hasta));
  return t ? Math.round(+t.valor + monto * t.porcentaje / 100) : null;
}
