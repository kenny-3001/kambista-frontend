# Kambista — Frontend

Aplicación web para cambiar dólares y soles con el tipo de cambio oficial de SUNAT. Consume la API de [kambista-backend](https://github.com/kenny-3001/kambista-backend).

Stack: Vue 3, Vite, TypeScript, Vue Router, Pinia, Tailwind CSS y Vitest.

## Requisitos

- Node.js 22.18 o superior (o 24.12 o superior).
- La API de `kambista-backend` corriendo (por defecto en `http://localhost:3000`).

## Levantar en local

```bash
cp .env.example .env   # opcional: sin .env se usa http://localhost:3000/v1
npm install
npm run dev
```

La aplicación queda en `http://localhost:5173`, el origen que la API permite por defecto en CORS.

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
