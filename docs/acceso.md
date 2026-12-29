# Acceso

## Entrar en local

`npm run up` crea dos encargados inventados. La contraseña de los dos es `SEED_PASSWORD`, en `.env`:

| Empresa             | Correo                               |
| ------------------- | ------------------------------------ |
| Planta Ejemplo      | `encargada@planta-ejemplo.test`      |
| Planta Demostración | `encargado@planta-demostracion.test` |

Con el correo y la contraseña alcanza. El segundo paso es opcional y se enciende en Ajustes.

`administracion@radarepp.test` administra las empresas, con la misma contraseña. Esa cuenta no ve los datos de las plantas y pide encender el segundo paso al entrar.

## Reglas

- La cuenta la crea quien administra el sistema. Nadie se registra solo, tampoco con Google o Microsoft.
- El administrador invita a cada encargado. La invitación llega por correo, vale 7 días y sirve una vez para elegir la contraseña.
- El administrador necesita siempre el segundo paso. Ninguna pantalla crea administradores: se nombran desde el servidor.
- El segundo paso es opcional para cada encargado y empieza apagado. Al encenderlo se cierran las sesiones que no lo usaron; para apagarlo se pide la contraseña.
- Con Google o Microsoft no se pide otro paso: lo pone esa cuenta.
- Una cuenta externa entra solo si el correo ya está registrado y el proveedor lo da por verificado.
- Quien olvida su contraseña pide un enlace en la entrada. En local llega a http://localhost:54331, el buzón de prueba: ningún mensaje sale de la computadora.
- La sesión vence a las 12 horas sin uso. Se pueden cerrar las demás desde Ajustes.
- Límites: 10 intentos de contraseña cada 5 minutos, 5 enlaces para recuperarla cada 5 minutos y 20 consultas del segundo paso por minuto, por dirección de red; 10 códigos malos seguidos bloquean la cuenta 15 minutos.

## Nombrar un administrador

```bash
npm run compose -- run --rm prepare node dist/db/prepare.js --administrator nombre@ejemplo.test --name "Nombre Completo"
```

Se crea sin contraseña. Esa persona la elige con «¿Olvidaste tu contraseña?».

## Encender Google

1. En [Google Cloud](https://console.cloud.google.com/auth/clients), crear un cliente OAuth de tipo aplicación web.
2. Dirección de retorno: `http://localhost:8080/api/auth/callback/google`.
3. Poner `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` en `.env` y correr `npm run up`.

## Encender Microsoft

1. En [Microsoft Entra](https://entra.microsoft.com), registrar una aplicación para cuentas de cualquier organización y personales.
2. Dirección de retorno, de tipo web: `http://localhost:8080/api/auth/callback/microsoft`.
3. En configuración del token, agregar al token de identidad las notificaciones opcionales `email` y `verified_primary_email`. Sin la segunda, nadie entra: cualquier organización puede escribir un correo ajeno en una cuenta suya, y ese dato es el que confirma que es propio.
4. Poner `MICROSOFT_CLIENT_ID` y `MICROSOFT_CLIENT_SECRET` en `.env` y correr `npm run up`.
