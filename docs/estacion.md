# Estación RADAR: prototipo de mesa

Una computadora con cámara hace de estación. Sirve para probar la dinámica completa antes de comprar o fabricar algo. No es para usar con trabajadores todavía.

## Cómo se prueba

1. Bajar los cuatro archivos de la tabla a `apps/station/models/`. El programa revisa la huella de cada uno y no arranca si no coincide.
2. Levantar el sistema con `npm run up`.
3. Arrancar la estación con `npm start -w apps/station`.
4. Abrir <http://localhost:8090/station/test> para probar solo el equipo y la cara.
5. Abrir `http://localhost:8090/<cuenta>/estacion` para la dinámica completa. Se conecta con un código de Ajustes, igual que un celular de portería.

Con `SITE=https://stage.radarepp.com npm start -w apps/station` usa el sitio publicado en vez del local.

## Qué hace

1. La persona escanea su carné con el lector o con la cámara. Primero corre la regla de ingreso de siempre.
2. Si pasa, la cámara busca el casco, el chaleco y la cara, según lo que diga Ajustes. Algo cuenta como visto cuando sale en dos fotos seguidas.
3. A los 10 segundos pide mostrar lo que falta, y espera 10 más.
4. Si algo no se vio, la persona pasa con un aviso o no pasa. Lo decide el administrador para cada equipo.
5. Cuando no pasa por la cámara, el guarda puede dejarla pasar con su nombre y el PIN. Queda escrito en Ingresos.

Si el programa no responde, se trata como si no hubiera visto nada, con el motivo «La cámara no pudo revisar».

## La cara

- Está apagada hasta que el administrador la encienda en Ajustes.
- Después, cada persona decide en su perfil. Puede quitar el permiso cuando quiera, y queda escrito cuándo lo dio y cuándo lo quitó.
- Se compara solo con la foto de su carné. Quien no acepta igual pasa por la revisión de equipo.
- La imagen se usa en la memoria de la estación y no se guarda.
- Los términos y la política de privacidad dicen que la imagen y la foto del carné pueden enviarse a Amazon. Hoy la estación no las envía.
- El texto del permiso es provisional: falta la aprobación del abogado.

## Internet

La estación trabaja con la última lista, igual que un celular de portería, y revisa equipo y cara sin internet. Donde no hay conexión, se usa el wifi de un celular que comparta datos. Con una lista de más de 24 horas, nadie pasa sin el guarda.

## Modelos

No están en el repositorio.

| Archivo                               | Para qué                            | Licencia   | De dónde                                                                                   |
| ------------------------------------- | ----------------------------------- | ---------- | ------------------------------------------------------------------------------------------ |
| `ppe_rfdetr_small_v1.onnx`            | Encontrar persona, cabeza y chaleco | Apache 2.0 | [infra-intelligence](https://huggingface.co/infra-intelligence/ppe-rfdetr-small)           |
| `ppe_head_cls_v1.onnx`                | Decir si la cabeza lleva casco      | Apache 2.0 | La misma página                                                                            |
| `face_detection_yunet_2023mar.onnx`   | Encontrar la cara                   | MIT        | [OpenCV Zoo](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet)   |
| `face_recognition_sface_2021dec.onnx` | Comparar dos caras                  | Apache 2.0 | [OpenCV Zoo](https://github.com/opencv/opencv_zoo/tree/main/models/face_recognition_sface) |

Límites conocidos:

- El de equipo reconoce solo casco y chaleco. Sus autores miden que detecta 86 de cada 100 personas sin casco, y piden no usarlo para sancionar ni para reemplazar la revisión de una persona. Confunde gorras y capuchas con cascos.
- El de comparar caras tiene una [pregunta abierta](https://github.com/opencv/opencv_zoo/issues/313) sobre las fotos con que se entrenó y su uso comercial. Hay que resolverla antes de usarlo en una planta.

## Amazon

Solo está en la página de prueba, para comparar los dos caminos. Usa la sesión de AWS de quien arranca el programa: `AWS_PROFILE=radarepp npm start -w apps/station`.

Amazon puede guardar las imágenes para mejorar sus servicios. Para el prototipo se aceptó así. Antes de producción hay que activar la exclusión de los servicios de IA desde la cuenta principal de la organización de AWS.
