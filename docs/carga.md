# Prueba de carga

Mide cuánta gente aguanta el sistema a la vez. Hay dos:

| Comando                       | Dónde corre                         | Para qué                                            |
| ----------------------------- | ----------------------------------- | --------------------------------------------------- |
| `npm run load`                | En contenedores de esta computadora | Comparar antes y después de un cambio, sin internet |
| `npm run load:stage -- stage` | En stage, por internet              | Saber qué da el servidor de verdad                  |

La de stage solo se corre con el visto bueno de Gerardo. **Nunca en producción:** crea cuentas, y puede poner lento el sistema.

## Qué hace la de stage

1. Abre el puerto 22 del servidor solo para la dirección de internet de esta computadora.
2. Cuenta las filas de cada tabla.
3. Crea 30 cuentas inventadas con 19.500 personas, una de 5.000, y 810 celulares de portería.
4. Manda unos 27.000 escaneos, de 50 a 800 a la vez, y abre listas, pantallas y fotos.
5. Borra lo creado, cuenta otra vez y dice si el resto quedó igual.
6. Cierra el puerto, aunque algo haya fallado.

Dura unos 4 minutos. Si falla más del 10 % de un paso, se detiene sola.

Cuidados que ya tiene:

- Las cuentas llevan una marca, `10ad10ad` en su número y `carga-` en su dirección. Solo se borra lo que tiene las dos.
- Todos los escaneos pasan, porque uno detenido manda un correo. Los administradores inventados usan la dirección de pruebas de Amazon.
- La clave del dueño de la base no sale del servidor.

## Cómo repetirla

Hace falta `jq`, la sesión de AWS (`aws login --profile radarepp --region us-east-1`) y haber corrido `npm ci`.

1. Ensayarla aquí, con el sistema arriba:

   ```bash
   npm run up
   ```

   ```bash
   npm run load:stage -- here
   ```

2. Correrla en stage, sin publicar nada mientras tanto y con la computadora sin otro trabajo pesado:

   ```bash
   npm run load:stage -- stage
   ```

3. Confirmar las últimas líneas: `failed 0`, `scans saved` igual a los enviados, `The rest is as it was` y `The entrance of the server is closed`.
4. Anotar los resultados abajo.

Si se cortó la conexión y no borró, esto borra lo que quedó:

```bash
npm run load:stage -- clean
```

Si dice `NOT AS BEFORE`, muestra las tablas distintas. Puede ser que alguien haya usado stage mientras tanto.

Cuando se agrega una tabla con datos de una cuenta, no hay que cambiar nada: se cuenta sola. Si la portería empieza a pedir algo nuevo, se agrega en `infra/load/stage/measure.mjs`.

## Cómo leer un resultado

`scans, 200 at once: 3000 in 9.1s, 330/s, half 544, 95% 836, worst 2125 ms, 0 KB, failed 0`

Fueron 3.000 escaneos, 200 a la vez. Se atendieron 330 por segundo. La mitad tardó menos de 544 milisegundos y el 95 %, menos de 836. Ninguno falló. El tiempo incluye el viaje por internet, unos 85 milisegundos desde Costa Rica.

## Resultados en stage

Servidor de 2 GB y 2 procesadores ($12) y base de 1 GB ($15).

| Prueba                                          | 31 dic 2026       |
| ----------------------------------------------- | ----------------- |
| Un escaneo solo, la mitad en menos de           | 0,1 s             |
| 50 escaneos a la vez, el 95 % en menos de       | 0,4 s             |
| 200 a la vez, el 95 % en menos de               | 0,8 s             |
| 400 a la vez, el 95 % en menos de               | 1,6 s             |
| 800 a la vez, el 95 % en menos de               | 4,6 s             |
| Más escaneos atendidos por segundo              | 330               |
| Lo mismo, con listas y pantallas abiertas       | 92                |
| Listas de portería de 500 personas, por segundo | 20                |
| Usuarios, en una cuenta de 5.000                | 0,7 s             |
| Fotos pequeñas por segundo                      | 165               |
| Pedidos que fallaron                            | 0                 |
| Escaneos guardados                              | 26.820 de 26.820  |
| Procesador de la base, lo más alto              | 32 %              |
| Memoria libre del servidor, lo más bajo         | 1.067 MB de 2.000 |

**Qué limita:** el programa del servidor usa un solo procesador, y ese llegó a su tope. La base y la memoria tienen espacio. Lo primero, cuando haga falta, es correr dos copias del programa para usar los dos procesadores, antes de pagar un servidor más grande.

**Qué no mide:** la comparación de caras, los correos, los videos, los PDF, ni horas seguidas de uso. Todo sale de una sola computadora y una sola conexión.
