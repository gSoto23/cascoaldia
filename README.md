# Casco al Día

Sistema para el encargado de salud ocupacional: personal, inducción, equipo de protección y portería.

El plan y las decisiones están en [docs/plan.md](docs/plan.md).

## Levantarlo

Hace falta Docker y Node.js 26.

```bash
npm run up
```

La primera vez crea `.env` con claves locales al azar. Al terminar, el sistema queda en http://localhost:8080 con datos inventados.

## Probarlo

```bash
npm ci
npm run db
npm test
npm run check
```
