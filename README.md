# RadarEPP

Sistema para administradores de salud ocupacional y de bodega: personal, inducción, equipo de protección, portería, pedidos y reportes.

## Documentos

| Documento                                        | Qué tiene                                                        |
| ------------------------------------------------ | ---------------------------------------------------------------- |
| [CLAUDE.md](CLAUDE.md)                           | Reglas de trabajo, de código y de datos                          |
| [docs/plan.md](docs/plan.md)                     | El plan, la arquitectura y las decisiones con su porqué          |
| [docs/acceso.md](docs/acceso.md)                 | Cómo entra cada perfil                                           |
| [docs/stage.md](docs/stage.md)                   | El ambiente de pruebas en AWS: publicar, respaldar y recuperar   |
| [docs/estacion.md](docs/estacion.md)             | La estación RADAR: cómo se prueba y qué hace                     |
| [docs/modelo-equipo.md](docs/modelo-equipo.md)   | El modelo que reconoce el equipo: fotos, medidas y entrenamiento |
| [docs/capacitaciones.md](docs/capacitaciones.md) | El banco de capacitaciones, su voz y sus fuentes                 |
| [docs/incidentes.md](docs/incidentes.md)         | Qué hacer si datos personales se pierden o los ve otra persona   |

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

Para probar la portería, entrá a Ajustes, conectá un celular y abrí el enlace en otra ventana. En otro teléfono la cámara y el modo sin internet necesitan HTTPS: usá stage.

Para probar la carga desde Excel hay una planta inventada en [docs/ejemplos/planta-400-personas.xlsx](docs/ejemplos/planta-400-personas.xlsx).
