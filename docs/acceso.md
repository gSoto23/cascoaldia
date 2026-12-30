# Acceso

## Entrar en local

`npm run up` crea tres administradores inventados. La contraseña de los tres es `SEED_PASSWORD`, en `.env`. Cada cuenta tiene su propia dirección:

| Cuenta              | Dirección                                 | Correo                               | Tipo              |
| ------------------- | ----------------------------------------- | ------------------------------------ | ----------------- |
| Planta Ejemplo      | http://planta-ejemplo.localhost:8080      | `encargada@planta-ejemplo.test`      | Salud ocupacional |
| Planta Ejemplo      | http://planta-ejemplo.localhost:8080      | `bodega@planta-ejemplo.test`         | Bodega            |
| Planta Demostración | http://planta-demostracion.localhost:8080 | `encargado@planta-demostracion.test` | Salud ocupacional |

Con el correo y la contraseña alcanza. El segundo paso es opcional y se enciende en Ajustes.

`administracion@radarepp.test` administra la plataforma en http://localhost:8080, con la misma contraseña. No ve los datos de las plantas y pide encender el segundo paso al entrar.

## Quién es quién

| Nombre                           | Quién es                                                       | Cómo entra                        |
| -------------------------------- | -------------------------------------------------------------- | --------------------------------- |
| Cuenta                           | La empresa que compra el servicio                              | Por su propia dirección           |
| Administrador, salud ocupacional | Hace todo en su cuenta y decide quién entra                    | Correo y contraseña               |
| Administrador, bodega            | Solo entrega equipo y maneja los pedidos                       | Correo y contraseña               |
| Contratista                      | Empresa o grupo de personas que trabaja para la cuenta         | Enlace que vence                  |
| Usuario                          | Quien usa el equipo y toma los cursos, de planta o contratista | Cédula y PIN                      |
| Quien administra la plataforma   | Crea y apaga cuentas, y no ve lo que hay adentro               | Correo, contraseña y segundo paso |

## La dirección de cada cuenta

- Es una palabra única y el dominio: `planta-ejemplo.radarepp.com`. La elige quien administra la plataforma.
- Ahí entran solo sus administradores. A los demás les sale lo mismo que con una contraseña mala, para no revelar que existen.
- La sesión se revisa contra la dirección en cada pedido: en la de otra cuenta no sirve.
- Los enlaces de usuarios, contratistas y portería también abren solo en la dirección de su cuenta.
- En la dirección de la plataforma, un administrador de cuenta solo ve cuál es la suya.
- Esto se suma a la seguridad por fila de la base, que es lo que separa los datos.

Una ruta nueva queda cerrada para bodega hasta que se marque con `@AlsoForWarehouse()`.

## Reglas

- La cuenta la crea quien administra el sistema. Nadie se registra solo, tampoco con Google o Microsoft.
- Cada cuenta invita, cambia y quita a sus administradores desde Ajustes, y también se puede desde la plataforma. Nadie cambia su propio acceso, así siempre queda alguien. La invitación llega por correo, vale 7 días y sirve una vez para elegir la contraseña.
- Quien administra la plataforma necesita siempre el segundo paso. Ninguna pantalla lo crea: se nombra desde el servidor.
- El segundo paso es opcional para cada administrador de cuenta y empieza apagado. Al encenderlo se cierran las sesiones que no lo usaron; para apagarlo se pide la contraseña.
- Con Google o Microsoft no se pide otro paso: lo pone esa cuenta.
- Una cuenta externa entra solo si el correo ya está registrado y el proveedor lo da por verificado.
- Quien olvida su contraseña pide un enlace en la entrada. En local llega a http://localhost:54331, el buzón de prueba: ningún mensaje sale de la computadora.
- La sesión vence a las 12 horas sin uso. Se pueden cerrar las demás desde Ajustes.
- Límites: 10 intentos de contraseña cada 5 minutos, 5 enlaces para recuperarla cada 5 minutos y 20 consultas del segundo paso por minuto, por dirección de red; 10 códigos malos seguidos bloquean la cuenta 15 minutos.

## Nombrar a quien administra la plataforma

```bash
npm run compose -- run --rm prepare node dist/db/prepare.js --administrator nombre@ejemplo.test --name "Nombre Completo"
```

Se crea sin contraseña. Esa persona la elige con «¿Olvidaste tu contraseña?».

## Encender Google

1. En [Google Cloud](https://console.cloud.google.com/auth/clients), crear un cliente OAuth de tipo aplicación web.
2. Una dirección de retorno por cuenta, porque Google no acepta `*`: `http://planta-ejemplo.localhost:8080/api/auth/callback/google`.
3. Poner `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` en `.env` y correr `npm run up`.

## Encender Microsoft

1. En [Microsoft Entra](https://entra.microsoft.com), registrar una aplicación para cuentas de cualquier organización y personales.
2. Una dirección de retorno por cuenta, de tipo web: `http://planta-ejemplo.localhost:8080/api/auth/callback/microsoft`.
3. En configuración del token, agregar al token de identidad las notificaciones opcionales `email` y `verified_primary_email`. Sin la segunda, nadie entra: cualquier organización puede escribir un correo ajeno en una cuenta suya, y ese dato es el que confirma que es propio.
4. Poner `MICROSOFT_CLIENT_ID` y `MICROSOFT_CLIENT_SECRET` en `.env` y correr `npm run up`.
