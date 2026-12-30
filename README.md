# RadarEPP

Sistema para administradores de salud ocupacional y de bodega: personal, inducción, equipo de protección, portería, pedidos y reportes.

El plan y las decisiones están en [docs/plan.md](docs/plan.md).

## Levantarlo

Hace falta Docker y Node.js 26.

```bash
npm run up
```

La primera vez crea `.env` con claves locales al azar. Al terminar, el sistema queda en http://localhost:8080 con datos inventados. Cómo entrar: [docs/acceso.md](docs/acceso.md). El ambiente de pruebas en AWS: [docs/stage.md](docs/stage.md).

## Probarlo

```bash
npm ci
npm run db
npm test
npm run check
```

El recorrido en el navegador necesita el sistema levantado:

```bash
npx playwright install --no-shell chromium
npm run e2e
```

Los datos de ejemplo traen un contratista sin documentos, para probar pólizas, personas y el enlace.

Para probar la portería, entrá a Ajustes, conectá un celular y abrí el enlace en otra ventana. En otro teléfono la cámara y el modo sin internet necesitan HTTPS, así que esa prueba queda para el primer despliegue.

Para probar la carga desde Excel hay una planta inventada en [docs/ejemplos/planta-400-personas.xlsx](docs/ejemplos/planta-400-personas.xlsx).
