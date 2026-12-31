# Corresponsal

## Puesta en marcha
1. Copia `.env.local.example` como `.env.local` y completa las tres variables con los datos de tu proyecto de Supabase.
2. `npm install` y `npm run dev` (http://localhost:3000).
3. En Vercel importa el repositorio y agrega las mismas variables de entorno.

La primera cuenta que se registra queda como administradora. Los cajeros los crea el administrador desde Configuración > Usuarios.

## Módulos
- **Registrar**: escanea el código de barras del recibo y presiona Enter. Se llenan producto, valor, referencia y fecha límite. Muestra el adicional y el total a cobrar, y una tabla con los servicios del día con sus totales.
- **Reportes**: filtra por fechas y producto, y descarga CSV.
- **Configuración** (solo administrador):
  - *Apariencia*: temas listos, colores, esquinas, tamaño de letra, ancho, densidad, tipografía, encabezado, filas alternadas y logo. Se ve en vivo y se guarda para todos.
  - *Negocio*: nombre, subtítulo, NIT, dirección, teléfono y mensaje para cajeros.
  - *Operación*: sonido, confirmación antes de registrar, producto preseleccionado y filas visibles.
  - Tarifas por monto, productos, usuarios y operaciones (con anulación).
  - Copia de seguridad en JSON.

## Lectura de códigos de barras
Acepta los formatos GS1-128 de los recibos: con paréntesis `(415)…(8020)…(3900)…(96)…`, pegado `415…8020…3900…96…`, con separador GS, y con prefijos del lector `]C1` / `]I2`.
- `415` código de la empresa: se compara con el campo *Código de empresa (GS1)* del producto.
- `8020` referencia de pago.
- `390n` valor a pagar (n = decimales).
- `96` fecha límite (AAMMDD o AAAAMMDD).

Si un código no se reconoce, elige el producto y, como administrador, usa el botón para guardar el código en ese producto.
