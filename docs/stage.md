# Stage

Un ambiente de pruebas en AWS, solo con datos inventados. Producción se crea después, en otra cuenta o con otros recursos, con estos mismos archivos.

**Todavía no existe nada en AWS.** Cada recurso se crea solo cuando Gerardo lo pide.

## Qué se crea

Todo en Virginia (`us-east-1`), en Lightsail:

| Recurso                   | Detalle                                     | Al mes       |
| ------------------------- | ------------------------------------------- | ------------ |
| Servidor `radarepp-stage` | Ubuntu, 2 GB, con dirección fija            | $12          |
| Base `radarepp-stage`     | PostgreSQL 16, 1 GB, sin acceso público     | $15          |
| Archivos                  | Privados, 100 GB, abiertos solo al servidor | $3           |
| Copias del servidor       | 7 días, estimado                            | $2           |
| Correo                    | Amazon SES                                  | centavos     |
| **Total**                 |                                             | **unos $32** |

Además, sin costo: un permiso para que GitHub publique y una alerta de gasto.

## Lo que hace Gerardo

1. Crear una cuenta de AWS solo para RadarEPP y encender el segundo paso en el usuario principal.
2. Crear un usuario para el trabajo diario, con segundo paso y los permisos `AdministratorAccess` y `SignInLocalDevelopmentAccess`.
3. Entrar desde la terminal con ese usuario. Abre el navegador, y el acceso [vence en 12 horas como máximo](https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-sign-in.html):

   ```bash
   aws login --profile radarepp --region us-east-1
   ```

4. Decir qué dominio se usa y agregar los registros que hagan falta donde esté comprado.

Nadie pasa contraseñas ni claves por chat.

## Orden para crearlo

1. Alerta de gasto en $60.
2. Base, con `radarepp` como nombre de la base y `radarepp_owner` como dueño.
3. Servidor con dirección fija. En la entrada, solo los puertos 80 y 443; el 22 se abre unos minutos al publicar.
4. Archivos privados, unidos al servidor. Como el sistema corre en contenedores, el servidor necesita `http-put-response-hop-limit` en 2 para leerlos sin claves.
5. Correo: verificar el dominio y pedir que AWS quite el límite inicial.
6. Dentro del servidor, correr una vez `infra/server/setup.sh` y llenar `/opt/radarepp/.env` a partir de `infra/server/env.example`.
7. Permiso de GitHub. AWS confía solo en este repositorio y en el ambiente `stage`:

   ```
   repo:gSoto23@15147780/cascoaldia@1515955197:environment:stage
   ```

   Puede pedir la entrada al servidor `radarepp-stage` y abrir o cerrar su puerto 22. Nada más.

8. En GitHub, crear el ambiente `stage` y las variables `STAGE_DOMAIN`, `AWS_ROLE` e `INSTANCE`. No son secretas.

## Publicar

En GitHub: Actions, «Publicar en stage», Run workflow. Solo publica `main`, y solo si esa versión pasó todas las revisiones.

Si la versión nueva no responde en 90 segundos, vuelve sola la anterior. La base no vuelve: cada migración tiene que servir también con la versión anterior.

## Primer ingreso

En el servidor, como root:

```bash
cd /opt/radarepp/current && source common.sh
```

```bash
compose run --rm prepare node dist/db/prepare.js --administrator correo@ejemplo.test --name "Nombre Completo"
```

Para agregar las dos plantas inventadas, con una contraseña que se escribe en el momento:

```bash
read -rs SEED_PASSWORD && export SEED_PASSWORD && compose run --rm -e SEED_PASSWORD prepare node dist/db/prepare.js --seed
```

## Vigilancia

| Qué                                     | Cada cuánto             | Cómo avisa                                          |
| --------------------------------------- | ----------------------- | --------------------------------------------------- |
| El sistema responde, visto desde afuera | 20 minutos, aproximados | Correo de GitHub                                    |
| Errores y disco lleno                   | 15 minutos              | Correo a `ALERT_EMAIL`, con la cantidad y sin datos |
| Falló la copia de respaldo              | Cada noche              | Correo a `ALERT_EMAIL`                              |

## Copia de respaldo

Lightsail guarda 7 días de la base. La copia externa, en otra cuenta de AWS, no hace falta mientras los datos sean inventados: con `COPY_BUCKET` vacío no se hace.

**Antes del primer dato real** hay que encenderla:

- Un espacio privado en la otra cuenta, con versiones, que borre a los 35 días lo que está en `database/` y las versiones viejas de `files/`.
- Una clave que solo pueda listar, guardar y borrar ahí, sin borrar versiones.
- Un par de llaves para cifrar. `copy.pem` va en `/opt/radarepp`; `copy.key` se guarda fuera de AWS. **Sin `copy.key`, la copia de la base no se puede abrir.**

  ```bash
  openssl req -x509 -newkey rsa:4096 -days 3650 -subj /CN=radarepp-copy -keyout copy.key -out copy.pem
  ```

Para abrir y restaurar una copia:

```bash
openssl cms -decrypt -binary -inform DER -in FECHA.dump.cms -inkey copy.key -out dump
```

```bash
pg_restore --dbname "$BASE_NUEVA" --exit-on-error dump
```

## Ensayo

`npm run rehearsal` publica en esta computadora igual que en el servidor, con una base cifrada cuyo dueño no es superusuario, como en AWS. Revisa el arranque, una versión rota, la copia restaurada y las alertas. Al final detiene sus contenedores y no borra nada. GitHub lo corre en cada cambio.
