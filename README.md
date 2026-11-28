# Kambista — Frontend

Aplicación web para cambiar dólares y soles con el tipo de cambio oficial de SUNAT. Consume la API de [kambista-backend](https://github.com/kenny-3001/kambista-backend).

Stack: Vue 3, Vite, TypeScript (estricto), Vue Router, Pinia, Tailwind CSS, decimal.js y Vitest.

## Prueba técnica

Este repositorio es la solución a la prueba técnica Fullstack de Kambista y sigue lo que pide su enunciado.

- **Inicio:** recibí el enunciado por correo el 24 de noviembre de 2026 a las 8:00.
- **Plazo:** las instrucciones de entrega indican un tiempo estimado de 5 días desde el inicio, es decir, hasta el 29 de noviembre de 2026.
- **Entrega:** 28 de noviembre de 2026, dentro del plazo.

## Funcionalidades

- **Registro e inicio de sesión**, con los mismos mensajes de validación que la API y sus errores mostrados en el campo que corresponde (email ya registrado, credenciales incorrectas, bloqueo temporal tras varios intentos fallidos con los minutos a esperar). Al registrarse, la contraseña se escribe dos veces y una lista muestra, mientras se escribe, qué requisitos ya cumple: al menos 8 caracteres, una letra, un número y ningún espacio, las mismas reglas que exige la API. Los campos de email y contraseña ignoran los espacios: al escribir o pegar, nunca llegan al campo ni cuentan como carácter, así que un espacio que se cuela no impide registrarse ni entrar.
- **Cambio de divisas** USD ↔ PEN con el tipo de cambio vigente, que se actualiza cada 30 segundos. Mientras se escribe se muestra el monto estimado, el tipo aplicado (resaltado también en la tarjeta del tipo de cambio) y el cálculo. Antes de registrar, un resumen pide confirmar la operación.
- **Historial** por rango de fechas, elegido en un calendario propio, con paginación numerada y un botón para limpiar los filtros. Un encabezado indica de quién son las operaciones, cuántas hay y el rango. El administrador puede consultar el historial de otro usuario, buscándolo por nombre o email.
- **Sesión**: se renueva sola mientras se usa la aplicación; si expira, se vuelve al login con un aviso y, al entrar de nuevo, a la página donde estaba.

## Requisitos

- Node.js 22.18 o superior dentro de la versión 22, o Node.js 24.12 o superior (la 23 no está soportada).
- npm (incluido con Node.js).
- La API de `kambista-backend` corriendo (por defecto en `http://localhost:3000`), con su MongoDB: ver [su README](https://github.com/kenny-3001/kambista-backend#readme).

## Levantar en local

```bash
cp .env.example .env   # opcional: sin .env se usa http://localhost:3000/v1
npm install
npm run dev
```

La aplicación queda en `http://localhost:5173`, el origen que la API permite por defecto en CORS.

Para probar como administrador, crea uno en el backend con `npm run seed:admin` (ver su README).

## Variables de entorno

| Variable       | Descripción                           | Por defecto                |
| -------------- | ------------------------------------- | -------------------------- |
| `VITE_API_URL` | URL base de la API, incluido el `/v1` | `http://localhost:3000/v1` |

## Scripts

| Comando                 | Qué hace                                    |
| ----------------------- | ------------------------------------------- |
| `npm run dev`           | Servidor de desarrollo                      |
| `npm run build`         | Chequeo de tipos y build de producción      |
| `npm run preview`       | Sirve el build de producción                |
| `npm test`              | Pruebas unitarias y de componentes (Vitest) |
| `npm run test:coverage` | Pruebas con reporte de cobertura            |
| `npm run type-check`    | Chequeo de tipos (`vue-tsc`)                |
| `npm run lint`          | Oxlint y ESLint, sin modificar archivos     |
| `npm run lint:fix`      | Corrige automáticamente lo que se pueda     |
| `npm run format:check`  | Verifica el formato con Prettier            |

## Estructura

```
src/
├── app/          # Arranque: router, guards, cabecera común, foco al navegar
├── features/
│   ├── auth/     # Login, registro, sesión y renovación de tokens
│   ├── exchange/ # Tipo de cambio vigente y formulario de cambio
│   └── history/  # Historial con filtros y paginación
└── shared/       # Cliente HTTP, formularios, formato de montos y fechas, UI base
```

Cada funcionalidad agrupa su API, componentes, composables, vistas y pruebas. La lógica que no depende de Vue (cálculo del cambio, validaciones, fechas, lectura de la URL) está en módulos de TypeScript simples, probados por separado.

## Decisiones de diseño

### Sesión y tokens

- El **access token** vive solo en memoria. El **refresh token** se guarda en `localStorage` para mantener la sesión al recargar; el riesgo frente a XSS sería menor con una cookie `httpOnly`, pero la API entrega el refresh token en el cuerpo de la respuesta, como pide el enunciado.
- Ante un 401 por token vencido, el cliente HTTP renueva la sesión **una sola vez** aunque varias peticiones fallen a la vez, y repite las que fallaron. La renovación se serializa también **entre pestañas** (Web Locks API): como la API rota el refresh token y detecta su reutilización, dos pestañas renovando a la vez cerrarían la sesión.
- Una renovación que termina después de un logout o de otro login se descarta y su token se revoca en el servidor.
- Cerrar sesión en una pestaña la cierra en las demás. Todas las pestañas comparten una sola sesión: si en otra pestaña se inicia sesión con otra cuenta, esta pasa al login con un aviso y nunca reenvía una petición a nombre de la otra cuenta.
- Cerrar sesión revoca el refresh token, pero el access token ya emitido sigue siendo válido hasta que vence (15 minutos): es un JWT sin estado.

### Montos y tipo de cambio

- Se acepta la coma decimal (`500,50`), pero no una coma que podría separar miles (`1,500`, que la app muestra como `1,500.00`): en lugar de adivinar, se pide escribir `1500.50`.
- El estimado se calcula igual que la API: USD → PEN `monto × venta`, PEN → USD `monto ÷ compra`, con decimal.js y redondeo `ROUND_HALF_UP` a 2 decimales. Con números de JavaScript, `155 × 3.739` daría `579.54` en lugar de `579.55`. El monto que se muestra al confirmar es siempre el que registró la API.
- El tipo de cambio se consulta cada 30 segundos, la misma frecuencia con que la API guarda uno nuevo. Se pausa con la pestaña oculta y se actualiza al volver. Si una actualización falla, se sigue mostrando el último tipo conocido, marcado como "Sin actualizar".
- **Si la tasa cambia al confirmar.** La API aplica el tipo de cambio más reciente en el momento de registrar, como pide el enunciado. Justo antes de registrar, el formulario vuelve a consultarlo: si cambió desde que se mostró el resumen, no registra; avisa "El tipo de cambio cambió de 3.465 a 3.470", actualiza los montos y pide confirmar otra vez. Así nadie confirma un resumen con una tasa que ya no rige.
- **Mejora posible en producción: congelar la cotización.** Una casa de cambio real suele reservar la tasa unos segundos (una cotización con expiración y de un solo uso). No se hizo aquí porque cambiaría el contrato de `POST /v1/transactions` y la regla del enunciado de usar el tipo de cambio más reciente; además, la tasa de SUNAT cambia una vez al día, así que el aviso anterior cubre el caso.

### Historial

- Los filtros y la página viven en la URL (`/historial?startDate=…&endDate=…&page=2`): recargar, usar el botón Atrás o compartir el enlace muestra lo mismo.
- Las fechas son días completos en **hora de Perú**, igual que en la API, sea cual sea la zona horaria del dispositivo. Sin rango elegido se muestran los últimos 7 días.
- Se piden 10 operaciones por página; el total llega en la cabecera `X-Total-Count`. La barra de paginación se muestra siempre, con los números de página (los lejanos se resumen con "…"), Anterior y Siguiente.
- Las fechas se eligen en un calendario propio: un clic marca el inicio y otro el fin, con el rango resaltado; los días futuros no se pueden elegir. Muestra dos meses en pantallas anchas y uno en el teléfono, y se usa con el teclado (flechas por día y semana, Re Pág y Av Pág por mes, Escape para cerrar). "Aplicar" consulta de inmediato.
- "Limpiar filtros" vuelve a los últimos 7 días del propio historial; está deshabilitado cuando no hay nada que limpiar.
- El campo de usuario solo se muestra al administrador, que elige a la persona por nombre o email (ver "Selector de usuario" más abajo).

### Formularios

- Los errores aparecen al enviar y, desde ahí, se actualizan mientras se escribe. No se valida al salir de un campo: el mensaje que aparece desplaza el botón de enviar bajo el puntero y el clic se pierde.
- Al enviar con errores, el foco va al primer campo inválido.
- En el formulario de cambio, mientras el monto no permite calcular (más de 2 decimales, más de 9,999,999.99, una coma ambigua o monedas iguales), el motivo aparece en la caja "Recibes", donde iría el estimado. Esa caja tiene alto fijo, así que nada se mueve; el error formal sigue apareciendo al enviar.
- El campo del monto solo admite números: al escribir o pegar se descartan letras, símbolos y espacios, y solo quedan los dígitos, un punto decimal y la coma. Un monto pegado con formato, como `$ 1,500.50`, queda `1500.50`. Los decimales o dígitos de más no se bloquean, para que la validación explique el límite.
- Al salir del campo, el monto se muestra con separador de miles (`1,500.50`); al volver a editarlo, aparece tal como se escribió.
- Se puede escribir en cualquiera de los dos montos: el último que se escribe calcula el otro (mejora propia; el enunciado pide el monto a cambiar, y ese campo sigue siendo el que llega a la API como `monto`). Desde "Recibes" se calcula el menor monto a enviar que da **al menos** lo pedido (USD → PEN `recibes ÷ venta`, PEN → USD `recibes × compra`, ajustado al céntimo con el mismo cálculo de la API). Como los montos van en céntimos, algunos resultados no se pueden alcanzar exactos: con venta 3.465, $ 5.77 da S/ 19.99 y $ 5.78 da S/ 20.03, así que pedir S/ 20.00 envía $ 5.78. En ese caso, al salir del campo "Recibes" muestra lo que realmente se recibirá y una nota lo explica.
- Al entrar a un monto calculado por la app, o a uno que cambia de formato, se selecciona entero: lo que se escribe lo reemplaza en vez de sumarse.
- Registrar un cambio son dos pasos: "Continuar" muestra un resumen (envías, recibes y tipo de cambio) y "Confirmar cambio" lo registra. "Editar" o Escape vuelven al formulario, y cambiar cualquier dato descarta el resumen para que nunca muestre montos viejos.

## Accesibilidad y móvil

- Diseño adaptable desde 320 px de ancho sin desplazamiento horizontal; en móvil el historial se muestra como tarjetas y el tipo de cambio aparece en una franja compacta, para que el formulario quede a la vista sin desplazarse.
- Áreas táctiles de al menos 44 px en móvil.
- Al cambiar de página, el foco pasa al título de la nueva para que los lectores de pantalla la anuncien; cambiar filtros o página del historial no mueve el foco. Un enlace "Saltar al contenido" evita recorrer la cabecera con el teclado.
- Los errores de cada campo están asociados a él (`aria-invalid`, `aria-describedby`); los avisos se anuncian (`role="alert"` para errores, `role="status"` para el resto) y el resultado de cada búsqueda del historial también.
- Contraste según WCAG 2.2 AA. Revisado con axe-core en todas las páginas y estados, a 1280, 390 y 320 px.

## Pruebas

```bash
npm test
```

Las pruebas de componentes montan la aplicación completa (router, guards, sesión y cliente HTTP reales) y simulan solo la API, así que cubren flujos como "la sesión expira y el usuario vuelve a la página donde estaba".

## Tema claro y oscuro, animaciones y marca

- **Claro y oscuro.** El botón del encabezado (sol/luna) alterna entre ambos. Sin elección guardada, la app sigue el tema del sistema y lo acompaña si cambia. La elección se recuerda en `localStorage` (si el navegador lo bloquea, igual funciona en esa visita). Un script en `index.html` fija el tema antes del primer pintado, así que nunca parpadea en blanco. Los colores son variables CSS (`src/assets/main.css`): el tema oscuro solo redefine los mismos nombres, por lo que ningún componente sabe qué tema está activo.
- **Cambio de tema.** Fondo, tarjetas, textos y sombras se funden juntos en menos de un tercio de segundo. Cada tema tiene sus propias sombras, definidas como variables CSS y no en `@theme`: Tailwind copia las sombras de `@theme` dentro de sus utilidades, y así el tema oscuro nunca podría reemplazarlas.
- **Animaciones.** Entradas suaves: cada página aparece con un fundido y sus tarjetas suben 8 px una tras otra; las filas del historial llegan en cascada breve. Además, el resaltado cuando cambia el tipo de cambio, la aparición del monto estimado, los mensajes de error y los esqueletos mientras carga. Con `prefers-reduced-motion` activado, todas se desactivan.
- **Campos del login y del registro.** Estilo relleno con etiqueta flotante: la etiqueta está dentro del campo y sube al enfocarlo o al escribir; con el foco, el campo se ilumina con una línea del color de la marca. La tarjeta flota sobre el fondo con una sombra.
- **Marca.** El logo está en `public/` (ícono y texto, con una versión blanca para el tema oscuro). La paleta sale de los colores del logo: turquesa y azul como acentos planos y un verde azulado más profundo para botones y enlaces, con contraste suficiente para texto blanco. La tipografía es la del sistema (Segoe UI, San Francisco o Roboto), sin fuentes descargadas.
- **Selector de usuario (admin).** En el historial, el admin busca a la persona por nombre o email (combobox accesible, con teclado y lector de pantalla) en lugar de pegar un ID. Usa `GET /v1/users`, un endpoint extra del backend solo para el rol `admin`.
