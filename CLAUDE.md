# RadarEPP

Reglas de trabajo para Claude en este repositorio. El plan completo está en `docs/plan.md`; leelo antes de empezar una fase.

## Cómo se trabaja

- Una fase a la vez. Al cerrarla se muestra el resultado y se espera la aprobación de Gerardo antes de seguir.
- Ramas cortas con solicitud de cambio. Nada directo a `main`.
- No se agrega código, capa, opción ni dependencia que la fase no pida. Toda dependencia nueva se justifica en la solicitud que la agrega, con versión exacta.
- No se crea nada en AWS hasta que Gerardo lo pida.
- Este proyecto no se mezcla con ningún otro: ni código, ni datos, ni contenedores.

## Código

- TypeScript estricto. Código, nombres y comentarios en inglés.
- Los controladores no tienen reglas de negocio; los servicios sí. Sin repositorios genéricos ni clases base.
- Cada módulo es dueño de sus tablas. Los demás lo usan solo por su interfaz pública.
- Quién pasa lo decide solo `packages/rules`, sin dependencias. Un caso nuevo va en `packages/rules/test/cases.ts`.
- Los datos que cruzan entre web y servidor se definen una vez, con Zod, en `packages/schema`.

## Interfaz

- Español de Costa Rica, con vos. Primero para celular.
- Estilo Reflectivo, el del chaleco de alta visibilidad: lima `--lime` para la acción principal, tinta `--ink`, cinta plateada y la persona dibujada con su equipo (`Worker.tsx`). Se conservan las señales: círculo azul es lo que hay que hacer, cuadro verde pasa, octágono rojo no pasa, triángulo amarillo está por vencer.
- Sin logos ni material de terceros. Nunca decir que un curso está avalado.

## Datos y seguridad

- El repositorio es público: ninguna clave y ningún dato real, tampoco en pruebas, capturas o mensajes de commit. Solo datos inventados.
- Toda tabla de `public` lleva `company_id`, seguridad por fila y su política en la misma migración. `apps/api/test/isolation.test.ts` falla si falta.
- Los datos de una empresa se leen y se escriben solo con `Database.withCompany`.
- La API nunca recibe la conexión del dueño de la base; esa la usan solo las migraciones y los datos de ejemplo.
- Las tablas de Better Auth viven en el esquema `auth`, que solo lee el rol `radarepp_auth`.
- Una ruta nueva exige sesión y empresa. Abrirla requiere `@Public()` y una razón.

## Comandos

| Comando                         | Qué hace                                                       |
| ------------------------------- | -------------------------------------------------------------- |
| `npm run up`                    | Crea `.env` si falta y levanta todo en http://localhost:8080   |
| `npm run down`                  | Detiene los contenedores y conserva los datos                  |
| `npm run check`                 | Formato, reglas de código y tipos                              |
| `npm test`                      | Pruebas contra una base temporal; antes, `npm run db`          |
| `npm run e2e`                   | Recorridos en el navegador; antes, `npm run up`                |
| `npm run load`                  | Muchas personas escaneando a la vez, en contenedores aparte    |
| `npm run migration -w apps/api` | Genera la migración a partir de los `schema.ts` de cada módulo |
