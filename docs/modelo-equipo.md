# El modelo que reconoce el equipo

Qué usa hoy la estación para ver el equipo de protección, qué se decidió sobre el modelo propio y cómo se va a entrenar. Cómo funciona la estación está en [estacion.md](estacion.md).

**Estado al 30 de diciembre de 2026: todavía no se ha entrenado nada.** La estación usa dos modelos ya hechos, que reconocen casco y chaleco. Guantes, botas y lentes los confirma la persona en la pantalla.

## Lo decidido

| Tema               | Decisión de Gerardo                                                                                          |
| ------------------ | ------------------------------------------------------------------------------------------------------------ |
| Quién ve qué       | El equipo lo ve un modelo dentro de la estación. Amazon compara solo la cara, y solo si el cliente la quiere |
| Fotos para empezar | La colección Construction-PPE                                                                                |
| Fotos después      | Seguir con las que se toman en los portales. Tiene condiciones: ver «Fotos de los portales»                  |
| Dónde se entrena   | En la Mac mini de 24 GB. Hasta ese momento todo se trabaja en la computadora actual, que tiene 8 GB          |

Propuesto y todavía sin aprobar: que el modelo nuevo aprenda solo guantes, botas y lentes, y que casco y chaleco sigan con el actual.

## Lo que hay hoy

1. `ppe_rfdetr_small_v1.onnx` encuentra personas, cabezas y chalecos en la imagen.
2. Se toma a la persona más alta: es la que está al frente.
3. `ppe_head_cls_v1.onnx` mira el recorte de su cabeza y dice si lleva casco.
4. La pieza cuenta cuando sale en dos fotos seguidas.

Los límites para aceptar cada respuesta están en `apps/station/src/equipment.ts` y son los que publican sus autores. La huella de cada archivo está en `apps/station/src/models.ts`: si el archivo es otro, la estación no arranca.

## Construction-PPE

| Dato                      | Valor                                                                                                                        |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Fuente                    | [Página oficial](https://docs.ultralytics.com/datasets/detect/construction-ppe), de Ultralytics                              |
| Archivo                   | [construction-ppe.zip](https://github.com/ultralytics/assets/releases/download/v0.0.0/construction-ppe.zip), 648 MB          |
| Huella SHA-256            | `e5817aa9c73f33e525d76ca6bc6af4e4eac9dcea9bcfef1cfd1a71c09fbc1232`                                                           |
| Licencia                  | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): permite el uso comercial si se da el crédito                      |
| Crédito que hay que poner | Ultralytics Construction-PPE Dataset, Ultralytics team, November 2026, CC BY 4.0, con el enlace, la licencia y qué se cambió |
| Contenido                 | 1.000 fotos: 800 para entrenar y 200 para validar. 14.863 marcas en 12 clases                                                |

Veces que aparece cada pieza:

| Pieza   | Puesta | Sin ella |
| ------- | ------ | -------- |
| Botas   | 2.484  | 747      |
| Guantes | 1.929  | 1.042    |
| Chaleco | 1.816  | 567      |
| Casco   | 1.576  | 813      |
| Lentes  | 751    | 347      |

Límites:

- Trae fotos hechas por computadora, y muchas muestran el mismo casco blanco y chaleco amarillo con buena luz.
- Casi todo es construcción, no plantas ni bodegas.
- Los lentes se ven muy pequeños.
- No trae un grupo de fotos para la prueba final. Sus autores piden hacerla con fotos propias.

**Las fotos no van en el repositorio**, ni los modelos.

## Cómo le fue al modelo actual

Medido el 30 de diciembre de 2026, con 356 fotos de la colección:

| Pieza   | La tenía y la vio | No la tenía y lo notó |
| ------- | ----------------- | --------------------- |
| Casco   | 247 de 250        | 95 de 102             |
| Chaleco | 261 de 268        | 77 de 81              |

**Lo que más importa es la última columna.** En 7 de 102 casos dijo que había casco y no había.

No es una medida de cómo le irá en una entrada real. Son fotos de una colección, y no sabemos si el modelo ya las había visto al entrenarse.

Para repetir la medición:

1. Tomar 400 fotos repartidas parejo entre las 1.000, en orden de nombre.
2. En cada una, recortar a la persona más alta con 8% de su altura como margen. Se descartan las fotos sin una persona de al menos 200 puntos de alto.
3. Pasar el recorte por `EquipmentModel.look`, el mismo código de la estación.
4. Comparar con las marcas de esa persona. No se cuenta una pieza sin marca, ni marcada a la vez como puesta y como faltante.

## Cómo se va a entrenar

No se empieza de cero: se parte de un modelo que ya reconoce personas y se le enseña el equipo.

1. **Preparar las fotos.** Separarlas por persona o lugar, para que nadie salga a la vez en entrenamiento y en prueba.
2. **Hacer una corrida corta** en la Mac mini. Dice cuánto dura y si alcanza la memoria.
3. **Entrenar** con RF-DETR en un tamaño con licencia Apache 2.0. El programa de Ultralytics no se usa: su licencia AGPL puede obligar a publicar el código.
4. **Medir** con fotos de la cámara de la estación, de personas y lugares que el modelo nunca vio, y con el mismo método para el actual y el nuevo.
5. **Repetir** con fotos de lo que falló. Se esperan de 2 a 4 rondas.
6. **Pasarlo a ONNX**, anotar su huella en `models.ts` y probarlo en una estación antes que en las demás.

Hay que incluir lo que engaña: gorras, capuchas, cascos de bicicleta o patineta, el casco en la mano y equipo parecido en el fondo.

### Cuándo se cambia el modelo

- Solo si le gana al actual con las mismas fotos.
- Una pieza deja de confirmarse en la pantalla y pasa a la cámara solo después de probarla con fotos de la estación.
- La meta de error de cada pieza **no está definida**. Hay que fijarla antes de entrenar, no después de ver el resultado.
- Se guarda el modelo anterior para poder volver.

### Qué se anota en cada entrenamiento

Va en este documento, en una tabla nueva. Sin esto, un modelo no llega a una estación.

| Dato                                                          | Para qué                          |
| ------------------------------------------------------------- | --------------------------------- |
| Fecha y quién lo hizo                                         | Saber a quién preguntar           |
| Colecciones, con huella, licencia y crédito                   | Poder usarlo comercialmente       |
| Modelo del que se partió, con huella y licencia               | Lo mismo                          |
| Versiones de los programas y ajustes usados                   | Poder repetirlo                   |
| Cuántas fotos se usaron para entrenar, validar y probar       | Entender el resultado             |
| Aciertos y errores por pieza, junto a los del modelo anterior | Decidir si se cambia              |
| Huella del archivo final                                      | Comprobar que la estación usa ese |

## Fotos de los portales

**Hoy no se guarda ninguna.** La política de privacidad dice que la imagen de la estación se borra. Gerardo quiere usarlas más adelante; antes tiene que pasar todo esto:

1. El abogado aprueba el texto del permiso.
2. La planta lo activa, y cada persona acepta aparte de los términos. Quien dice que no, igual entra.
3. Cambia la política de privacidad antes de guardar la primera foto.
4. Se guardan solo fotos donde el modelo dudó, con la cara borrada y sin nombre ni cédula.
5. Una persona marca el equipo. Si el modelo aprende de sus propias respuestas, repite sus errores.
6. Se borran en un plazo fijo, todavía sin definir.

La cláusula del contrato con la planta no reemplaza el permiso de cada persona.

## Qué falta

| Pendiente                                                         | Quién                                     |
| ----------------------------------------------------------------- | ----------------------------------------- |
| Aprobar que el modelo nuevo sea solo de guantes, botas y lentes   | Gerardo                                   |
| Fijar el error máximo aceptable por pieza                         | Gerardo, con salud ocupacional            |
| Autorizar la descarga de los programas para entrenar              | Gerardo                                   |
| Fotos propias con permiso escrito, desde la cámara de la estación | Gerardo; el plan de fotos no está hecho   |
| Texto del permiso y plazo para borrar las fotos                   | Abogado                                   |
| Descarga automática de versiones nuevas en las estaciones         | No existe: hoy el archivo se copia a mano |
