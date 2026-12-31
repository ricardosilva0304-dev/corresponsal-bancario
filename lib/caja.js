// Identidad de cada equipo y de la caja que ocupa. Se guardan solo en este navegador.
export function sesionDispositivo() {
  try {
    let s = localStorage.getItem('multipagos-sesion');
    if (!s) {
      s = (globalThis.crypto?.randomUUID?.()) ?? (Math.random().toString(36).slice(2) + Date.now().toString(36));
      localStorage.setItem('multipagos-sesion', s);
    }
    return s;
  } catch {
    return 'temporal-' + Date.now().toString(36);
  }
}

export function cajaGuardada() {
  try { return JSON.parse(localStorage.getItem('multipagos-caja') || 'null'); } catch { return null; }
}

export function guardarCaja(c) {
  try {
    if (c) localStorage.setItem('multipagos-caja', JSON.stringify(c));
    else localStorage.removeItem('multipagos-caja');
  } catch { /* sin almacenamiento */ }
}
