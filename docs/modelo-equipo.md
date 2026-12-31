# El modelo que reconoce el equipo

Qué usa hoy la estación para ver el equipo de protección, qué se decidió sobre el modelo propio y cómo se va a entrenar. Cómo funciona la estación está en [estacion.md](estacion.md).

**Estado al 30 de diciembre de 2026: todavía no se ha entrenado nada.** La estación usa dos modelos ya hechos, que reconocen casco y chaleco. Guantes, botas y lentes los confirma la persona en la pantalla.

## Lo decidido

| Tema               | Decisión de Gerardo                                                                                          |
| ------------------ | ------------------------------------------------------------------------------------------------------------ |
| Quién ve qué       | El equipo lo ve un modelo dentro de la estación. Amazon compara solo la cara, y solo si el cliente la quiere |
| Fotos para empezar | La colección Construction-PPE                                                                                |
| Fotos después      | Las de la estación donde el modelo dudó o se equivocó. Ver «Fotos de los portales»                           |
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

Decidido por Gerardo el 31 de diciembre de 2026: se entrena con las fotos de la estación donde el modelo dudó o se equivocó, más las de Construction-PPE. El permiso va dentro de los términos y condiciones que cada persona acepta la primera vez que entra a su perfil, y en las fotos se ve la cara. Gerardo informa que su abogado lo aprobó así.

### Cuáles se guardan

| Motivo          | Cuándo                                                                                                                      |
| --------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Dudó            | La seguridad del modelo quedó cerca del límite, dejó de ver una pieza que había visto en la foto anterior, o no la encontró |
| No vio algo     | Quien revisa a mano marca que la persona sí cumplía, o alguien toca «La estación se equivocó» cuando pasa con aviso         |
| Vio algo de más | Alguien toca «La estación se equivocó» cuando pasa sin aviso                                                                |

Es una foto por ingreso, y nunca más de 300 por planta en un día.

### Condiciones

1. Está apagado. Lo enciende el administrador de cada planta en Ajustes, Estación RADAR.
2. Solo de quien aceptó la versión actual de los términos. Quien entra solo con el carné y nunca abrió su perfil no ha aceptado nada.
3. La estación recorta la foto alrededor de la persona antes de mandarla. Alguien muy cerca puede salir en una esquina: esas fotos se descartan al marcarlas.
4. La estación no guarda fotos. Si en ese momento no hay internet, se pierde.
5. Van al espacio privado de archivos, en `training/<cuenta>/`. En la base queda de quién es, el motivo y lo que respondió el modelo.
6. Se borran a los 180 días. También, en menos de una hora, si la persona deja la planta. El plazo está en `TRAINING_DAYS` y es provisional.
7. Quien retira su permiso se lo dice al administrador, que lo quita en su ficha. Sus fotos se borran en el momento, y la persona sigue entrando igual.

### Cómo se marcan

Lo hace solo quien administra RadarEPP, con el segundo paso, en **Fotos**. Las plantas no entran ahí.

1. Salen primero las más viejas, porque son las primeras que se borran. Se ve la foto, la planta, el motivo y lo que respondió el modelo, y nunca el nombre de la persona.
2. Se escoge la pieza, puesta o faltante, y se dibuja un cuadro encima. La pantalla no propone cuadros: sería el modelo enseñándose a sí mismo.
3. Hay que marcar todo lo que se vea. Lo que queda sin marcar le enseña al modelo que ahí no hay nada.
4. **Descartar** borra la foto en el momento. Es para cuando sale otra persona, está borrosa o no se ve el equipo.

### Cómo pasan a la Mac mini

**Descargar para entrenar** baja un archivo con todas las fotos marcadas, listo para RF-DETR:

- `train`, `valid` y `test`, cada una con sus fotos y su `_annotations.coco.json`. Reparte a las personas en 70%, 15% y 15%, y a cada una siempre le toca el mismo grupo. Con pocas personas el reparto sale desparejo.
- Las piezas se llaman igual que en Construction-PPE: `helmet`, `no_helmet`, y así.
- No trae nombres, cédulas ni la planta. **Se ven las caras.**

Esa copia ya no la controla el sistema. Antes de cada entrenamiento se descarga otra vez y se borra la anterior, para que no queden fotos de quien retiró su permiso. `LEEME.txt` dice el último día para borrarla.

### Al entrenar

- Una persona marca el equipo de cada foto. Si el modelo aprende de sus propias respuestas, repite sus errores.
- La prueba final se hace con fotos de la estación que el modelo no vio, y no solo con las dudosas: esas no dicen cómo le va en un día normal.
- Todas las fotos de una persona van a un solo grupo: entrenar, validar o probar.

## Qué falta

| Pendiente                                                                           | Quién                                     |
| ----------------------------------------------------------------------------------- | ----------------------------------------- |
| Aprobar que el modelo nuevo sea solo de guantes, botas y lentes                     | Gerardo                                   |
| Fijar el error máximo aceptable por pieza                                           | Gerardo, con salud ocupacional            |
| Autorizar la descarga de los programas para entrenar                                | Gerardo                                   |
| Fotos propias con permiso escrito, desde la cámara de la estación                   | Gerardo; el plan de fotos no está hecho   |
| Aprobar por escrito el texto final de los términos y el plazo para borrar las fotos | Abogado                                   |
| Descarga automática de versiones nuevas en las estaciones                           | No existe: hoy el archivo se copia a mano |
