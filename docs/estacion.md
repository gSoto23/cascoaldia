# Estación RADAR: prototipo de mesa

Una computadora con cámara hace de estación. Sirve para probar la dinámica completa antes de comprar o fabricar algo. No es para usar con trabajadores todavía.

## Cómo se prueba

1. Bajar los dos archivos de la tabla a `apps/station/models/`. El programa revisa la huella de cada uno y no arranca si no coincide.
2. Levantar el sistema con `npm run up`.
3. Arrancar la estación con `npm start -w apps/station`.
4. Abrir <http://localhost:8090/station/test> para probar solo el equipo.
5. Abrir `http://localhost:8090/<cuenta>/estacion` para la dinámica completa. Se conecta con un código de Ajustes, igual que un celular de portería.

Con `SITE=https://stage.radarepp.com npm start -w apps/station` usa el sitio publicado en vez del local.

## Qué hace

Mientras espera, un dibujo animado repite los pasos: escanear, retroceder a la marca, quedarse quieto y pasar con el verde. Muestra solo los pasos de esa estación. Si nadie tiene que contestar por guantes o lentes, ese paso no sale. Debajo, la cámara sigue leyendo carnés.

1. La persona escanea su carné con el lector o con la cámara. Primero corre la regla de ingreso de siempre.
2. Si pasa, la pantalla pregunta por el equipo que la cámara no reconoce, como guantes o lentes. La persona contesta antes de retroceder. Si no contesta en 20 segundos, cuenta como que le falta.
3. Después la cámara busca el casco, el chaleco y la cara. El equipo cuenta como visto cuando sale en dos fotos seguidas.
4. A los 10 segundos pide mostrar lo que falta, y espera 10 más. Un dibujo al lado de la cámara enseña cómo: ponerse el casco, ponerse el chaleco o mirar de frente.
5. Si algo no se vio o no se confirmó, la persona pasa con un aviso o no pasa. Lo decide el administrador para cada tipo de equipo.
6. Cuando no pasa, la pantalla le dice que busque a su supervisor. Si le falta equipo, también que lo pida en la bodega. La estación no tiene ningún botón para dejar pasar a alguien.

### Revisión manual

La estación funciona sin guarda. A quien ella detuvo lo revisa una persona:

- Sale en «Detenidos en la estación», en Hoy, y les llega un correo a los administradores, una vez al día por persona. A la bodega no le llega nada: solo entrega equipo y maneja pedidos.
- El equipo de salud ocupacional puede ser de varias personas. Con que una lo marque como listo basta: se quita para todas y queda escrito quién fue y a qué hora.
- También se cierra solo cuando la persona pasa después, o cuando la revisan con un celular de portería. Sin revisar, deja de salir a los 30 días.
- Para dejarla entrar, se escanea su carné con un celular de portería. Ahí se marca si la estación se equivocó.

### Con el celular de portería

La cámara del celular solo lee el carné. El teléfono enseña el equipo que pide el puesto y cuál es obligatorio, y el encargado de seguridad lo revisa con los ojos. Si falta algo que no es obligatorio puede entrar con aviso. Si es obligatorio, no entra.

### Qué revisa

Qué se revisa se escoge en Ajustes, entre el equipo que piden los puestos. A cada persona se le revisa solo lo de su puesto. En Ingresos se distingue lo que la cámara no vio de lo que la persona no confirmó. Una respuesta en la pantalla no es una revisión: nadie comprueba que sea cierta.

Si el programa no responde, se trata como si no hubiera visto nada, con el motivo «La cámara no pudo revisar».

## La cara

- Está apagada hasta que el administrador la encienda en Ajustes.
- Después, cada persona decide en su perfil. Puede quitar el permiso cuando quiera, y queda escrito cuándo lo dio y cuándo lo quitó.
- Se compara solo con la foto de su carné. Quien no acepta igual pasa por la revisión de equipo.
- Ni la estación ni el servidor guardan la imagen con la que se compara la cara.
- Los términos y la política de privacidad dicen que la imagen y la foto del carné pueden enviarse a Amazon.
- El texto del permiso es provisional: falta la aprobación del abogado.

## Fotos para mejorar el modelo

Si la planta lo enciende, se guarda la foto cuando el modelo dudó o se equivocó con el equipo, solo de quien aceptó los términos. Las condiciones están en [modelo-equipo.md](modelo-equipo.md#fotos-de-los-portales).

## Internet

La estación trabaja con la última lista, igual que un celular de portería, y revisa el equipo sin internet. La cara sí lo necesita. Donde no hay conexión, se usa el wifi de un celular que comparta datos. Con una lista de más de 24 horas, nadie pasa por la estación.

## Seguimiento

Cada estación y cada celular de portería dice cada minuto cómo está. El súper administrador los ve todos, por cuenta, en **Estaciones**. Las plantas no entran ahí.

- Se guarda solo lo último: si es estación o celular, la versión de la página, el modelo, si la cámara abre y cuántos ingresos le faltan por enviar. No se manda nada de las personas.
- Sin señal por 15 minutos, una estación cuenta como detenida si a esa hora se usa. Eso sale de sus propios ingresos: los de ese día de la semana y esa hora, en las últimas 4 semanas. En su primera semana cuenta esa hora de cualquier día.
- Una estación que nunca se ha usado a esa hora no manda aviso, solo sale sin señal en la pantalla. Un celular tampoco: es normal que esté guardado.
- El aviso es un correo para cada súper administrador, una vez cada vez que una estación se detiene. La revisión corre cada 5 minutos. Si un correo falla queda en los registros y no se repite.
- Versión «Anterior» quiere decir que esa página está abierta desde antes de la última publicación. Se pone al día al volver a abrirla.
- Desconectar desde ahí hace lo mismo que desde Ajustes de la cuenta. La lista se borra cuando el aparato tiene señal.

## Modelos

No están en el repositorio. Cómo les fue, y cómo se va a entrenar el propio, está en [modelo-equipo.md](modelo-equipo.md).

| Archivo                    | Para qué                            | Licencia   | De dónde                                                                         |
| -------------------------- | ----------------------------------- | ---------- | -------------------------------------------------------------------------------- |
| `ppe_rfdetr_small_v1.onnx` | Encontrar persona, cabeza y chaleco | Apache 2.0 | [infra-intelligence](https://huggingface.co/infra-intelligence/ppe-rfdetr-small) |
| `ppe_head_cls_v1.onnx`     | Decir si la cabeza lleva casco      | Apache 2.0 | La misma página                                                                  |

Límites conocidos:

- El de equipo reconoce solo casco y chaleco. Sus autores miden que detecta 86 de cada 100 personas sin casco, y piden no usarlo para sancionar ni para reemplazar la revisión de una persona. Confunde gorras y capuchas con cascos.

## Amazon

Amazon Rekognition compara solo la cara, y solo donde la planta lo encendió y la persona lo aceptó. Lo demás lo ve el modelo de la estación.

1. La estación le manda la imagen a nuestro servidor. La estación no guarda ninguna clave.
2. El servidor vuelve a revisar los dos permisos, busca la foto del carné y le pregunta a Amazon. No guarda la imagen.
3. Amazon tiene que estar 95 de 100 seguro, y la cara tiene que ser la más grande de la imagen. Quien está detrás no cuenta.

Basta una respuesta buena. Si no, prueba hasta 5 veces, cada 3 segundos. Cada comparación cuesta cerca de $0.001, y una estación no puede pedir más de 30 por minuto.

Sin internet, o si Amazon no responde, la persona no pasa por la estación y la revisan con el celular. En Ingresos queda como un motivo distinto a «no confirmó que fuera la persona».

No distingue una cara de una foto impresa o de una pantalla. Sin nadie cerca, alguien puede aprovecharlo.

### Cómo se enciende en un ambiente

1. Crear en AWS un usuario que solo pueda usar `rekognition:CompareFaces`, sin entrada a la consola, y una clave para él.
2. Poner la clave en `FACES_KEY` y `FACES_SECRET`, en el `.env` del servidor. Vacías, en Ajustes sale que todavía no está disponible.

Amazon puede guardar las imágenes para mejorar sus servicios. Para el prototipo se aceptó así. Antes de producción hay que activar la exclusión de los servicios de IA desde la cuenta principal de la organización de AWS.
