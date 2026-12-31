# Capacitaciones

Hay dos clases, separadas en Ajustes, Inducción:

- **Biblioteca de RadarEPP.** Cursos terminados: lecciones, dibujos, voz y examen. El administrador los ve completos y escoge quién los hace. No los escribe ni los edita. Están en `apps/api/src/induction/library/`, un archivo por curso, solo en el servidor, porque llevan las respuestas.
- **Cursos de la planta.** Los escribe cada planta para lo que es solo suyo, como conocer el lugar o usar una máquina en especial.

Los dos se asignan igual: a toda la planta, también contratistas; a algunos puestos; o a una persona, desde su expediente. La persona lo ve en su perfil y al final hace el examen. Si no pasa, repasa y lo repite, hasta 10 veces al día.

Al asignar un curso de la biblioteca, la planta recibe una copia de esa versión. Si RadarEPP lo corrige después, la planta recibe la corrección cuando vuelve a tocar «Guardar» en ese curso, y quien ya pasó conserva su fecha. Quitarlo y asignarlo otra vez conserva los exámenes.

## Lo decidido

- RadarEPP trae un banco global de capacitaciones. Vienen terminadas. Salud ocupacional de cada planta solo escoge quién las toma: un puesto o toda la planta. Decidido por Gerardo el 30 de diciembre de 2026.
- Llevan la línea gráfica de RadarEPP, con dibujos propios y voz artificial. Se pueden pagar generadores de voz o video si hace falta.
- La primera, «Peatones y montacargas», validó la idea. Gerardo pidió seguir con las demás el 30 de diciembre de 2026: que sean interactivas, mantengan la atención y enseñen cada tema de la mejor manera, no con un solo formato.
- Las lecciones son cortas y todo lo que hace falta para pasar está escrito en pantalla. En tareas críticas el curso es solo teoría: no reemplaza la práctica ni autoriza a hacer el trabajo.
- El editor queda para los cursos propios de cada planta, lo más simple posible, con video, audio, texto y texto convertido en voz.
- Nunca se dice que un curso está avalado.

Sin decidir: cuándo siguen las tareas críticas, que piden práctica en el sitio, quién las revisa como profesional y si el banco va en el precio o aparte.

## Cursos de la planta

Son tres pasos: lecciones, examen y quién lo hace. Cada lección lleva un título y al menos una de estas cosas: un texto, un video o un audio. El dibujo y los consejos son opcionales. Nadie ve el curso hasta que se publica, y lo escrito se guarda en ese aparato por si se cierra la página.

- **Límites** (`packages/schema/src/induction.ts`): 100 MB por video, 20 MB por audio y 5 GB por empresa.
- **Formatos:** video MP4 o WebM, y audio MP3, M4A, WAV, OGG o WebM. El servidor mira qué es el archivo, no su nombre. Un video HEVC, como los del iPhone en «Alta eficiencia», se rechaza antes de subirlo porque muchos celulares no lo abren.
- **Quién los ve:** los archivos son privados. El celular de la persona recibe un permiso firmado para cada archivo, que vence en 6 horas.
- Lo que muestra una versión publicada no se borra. Lo demás se borra al quitarlo.

### Texto convertido en voz

Está apagado hasta poner `SPEECH_KEY` y `SPEECH_VOICE`, la clave y la voz de ElevenLabs, en el `.env` del servidor. La clave debe servir solo para texto a voz y tener un límite de gasto. Vacías, el botón no sale. Solo se manda el texto de la lección, y cada empresa puede convertir hasta 15 000 letras al mes. Si el texto cambia después, el curso no se publica hasta crear la voz otra vez o quitarla.

## Voz de la biblioteca

Cada lección, cada explicación de una actividad y cada pregunta del examen suena sola. Los casos para clasificar, los pasos por ordenar y los consejos del final solo están escritos. Un botón pequeño la calla, también en las que siguen, o la repite. Si el celular bloquea el sonido, sale el botón «Escuchar». En el examen lee la pregunta y las opciones en orden, sin decir cuál es la correcta. El texto siempre queda.

- La voz se ofrece solo si el texto es exactamente el grabado: el audio nunca contradice al texto.
- Es la voz «Mike - Warm, Deep & Smooth» de ElevenLabs, modelo `eleven_v4`, grabada una sola vez con el plan Starter, que permite el uso comercial. Los audios están en `apps/web/public/narration`. El celular no se conecta con ElevenLabs, y a ElevenLabs solo se le manda el texto de las lecciones y del examen.
- Al cambiar un texto de la biblioteca hay que grabarlo de nuevo. El primer comando dice qué falta y con qué nombre guardar cada audio; el segundo los agrega:

```bash
node infra/narration/add.mjs
```

```bash
node infra/narration/add.mjs carpeta-con-los-audios
```

## Cómo enseñan

La persona primero decide y después lee la explicación. Ninguna lección es solo texto, salvo dos de montacargas.

| Regla                                                               | Por qué                                                                                                                                                                                                                                |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Practicar la decisión del trabajo, no mirar láminas                 | Con métodos más participativos la gente [aprende más](https://pmc.ncbi.nlm.nih.gov/articles/PMC1470479). Que además cambie la conducta con una sola sesión [no está demostrado](https://cdc.gov/niosh/docs/2010-127/pdfs/2010-127.pdf) |
| Preguntar antes de explicar, y solo por lo que hay que recordar     | [Ayuda a recordar](https://doi.org/10.3758/s13423-023-02353-8) justo lo que se preguntó                                                                                                                                                |
| Equivocarse es parte de aprender: no resta y se puede repetir       | [Funciona mejor](https://www.humanw.tu-darmstadt.de/media/orgpsy/preversioneffectivenessoferrormanagement.pdf) si el error se explica bien                                                                                             |
| Todo peligro va con algo que la persona puede hacer                 | El miedo con una acción clara [convence más](https://pmc.ncbi.nlm.nih.gov/articles/PMC5789790) que el miedo solo                                                                                                                       |
| Dibujo, voz y pocas palabras; se toca, no se arrastra ni se escribe | [Recomendado](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/02/ToCHI2711_Medhi.pdf) para quien lee poco                                                                                                             |
| Sin puntos, cronómetros ni adornos                                  | Distraen o castigan a quien lee despacio. Es criterio nuestro                                                                                                                                                                          |

No se encontró un estudio de cursos tan cortos, hechos solos en el celular, en Costa Rica. Conviene probarlos con algunas personas trabajadoras antes de venderlos.

Hay cuatro actividades (`activitySchema`, en `packages/schema/src/induction.ts`). «Siguiente» se enciende al terminarla:

- **Decidir** en una situación y ver qué pasa con cada respuesta.
- **Buscar** en el dibujo. Después de tres toques fallidos, el dibujo ayuda.
- **Clasificar** casos. El que se falla vuelve al final.
- **Ordenar** pasos.

## Los diez cursos

**Estado: borrador. Falta la revisión de una persona profesional en salud ocupacional.** Los textos y los dibujos son propios. Ninguna de las entidades citadas los avala. Todos valen 365 días, y los nueve nuevos se pasan con 4 de 5: es una propuesta, no se encontró una norma de Costa Rica que fije el plazo. Ninguno autoriza a hacer una tarea ni reemplaza la práctica en el sitio.

| Curso                       | Cómo se enseña                                                    | Lo que pone la planta                              |
| --------------------------- | ----------------------------------------------------------------- | -------------------------------------------------- |
| Tu primer día en la planta  | Un día completo, con las decisiones que trae                      | Rutas, contactos, clínica y recorrido              |
| Usar y cuidar tu equipo     | Inspeccionar equipo dañado y saber cuándo un guante es el peligro | El equipo de cada tarea y la práctica de ajuste    |
| Ver el peligro y reportarlo | Buscar peligros en dos zonas, con una regla entre una y otra      | Por dónde se reporta y quién responde              |
| Sismo y evacuación          | Una historia que avanza: tiembla, para, se sale y falta alguien   | Zonas seguras, rutas, punto de reunión y simulacro |
| Fuego: ¿lo apago o me voy?  | Primero decidir si irse; después, el extintor                     | Práctica con un extintor real                      |
| Mover cargas sin lastimarte | Evitar levantar: preguntarle a la carga y revisar el camino       | Pesos, equipos y práctica                          |
| Químicos: leé la etiqueta   | Explorar una etiqueta y descifrar símbolos                        | Lista de productos, hojas de seguridad y lavaojos  |
| Máquinas: las manos afuera  | Encontrar dónde muerde y qué protección falta                     | Tareas autorizadas y procedimiento de bloqueo      |
| Peatones y montacargas      | Predecir qué ve quien maneja y hacia dónde gira                   | Rutas, cruces y señal acordada                     |
| Trabajar con calor          | Acompañar a una persona desde su primer día hasta una emergencia  | Descansos, sombra, agua y ruta de emergencia       |

### Por confirmar con la persona profesional

- **Dejar de trabajar por peligro.** Los cursos dicen «pará, alejate y avisá». No lo presentan como un derecho: no se encontró un artículo del Código de Trabajo que lo diga así. Que lo confirme una persona abogada.
- **Sismo.** Una recomendación atribuida a la CNE en 2021 incluye los marcos de las puertas; los CDC de Estados Unidos los desaconsejan. El curso no los menciona. La norma de emergencias tiene una edición de 2025 que no se ha leído.
- **Pesos.** El Decreto 11074-TSS pone límites por edad y sexo, pero solo se vio en un resumen. El curso no da un máximo.
- **Calor.** El anexo del Decreto 39147 pide dar líquidos pronto; el curso dice que no se le dé nada a quien está desmayado, confundido o vomita, como [MedlinePlus](https://medlineplus.gov/ency/article/000056.htm). Ese decreto aplica solo al trabajo al aire libre.
- **Ojos.** Las etiquetas dicen «varios minutos» y NIOSH, quince o más. El curso dice al menos quince.
- **Bloqueo de máquinas.** Las fuentes son de Estados Unidos: no se encontró una norma de Costa Rica.
- **Colores de las señales.** La fuente es la norma española. Falta compararla con la de INTECO.
- **Extintores.** El curso usa las clases A, B, C y K del manual de Bomberos.

### Fuentes

| Tema                  | Fuentes                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Obligaciones y avisos | [Código de Trabajo](https://www.tse.go.cr/pdf/normativa/codigodetrabajo.pdf), artículos 193, 214, 220, 284, 285 y 286. Señales: [Real Decreto 485/1997, España](https://www.boe.es/buscar/pdf/1997/BOE-A-1997-8668-consolidado.pdf)                                                                                                                                                                                                                                           |
| Equipo                | [OSHA, equipo de protección](https://www.osha.gov/sites/default/files/publications/osha3151.pdf), [OSHA, cascos](https://www.osha.gov/sites/default/files/publications/safety_helmet_shib.pdf), [NIOSH, tapones](https://www.cdc.gov/niosh/mining/tools/earplugs.html), [Massachusetts, guantes y piezas que giran](https://www.mass.gov/doc/remove-your-gloves-when-using-machinery-with-accessible-rotating-or-moving-parts/download)                                       |
| Peligros              | [OSHA, identificar peligros](https://www.osha.gov/safety-management/hazard-identification), [OSHA, investigar incidentes](https://www.osha.gov/incident-investigation), [HSE, peligro y riesgo](https://www.hse.gov.uk/simple-health-safety/risk/index.htm)                                                                                                                                                                                                                   |
| Sismo y evacuación    | [UCR, 2026](https://vra.ucr.ac.cr/wp-content/uploads/2026/08/Evento-sismico.pdf), [CDC](https://www.cdc.gov/earthquakes/es/safety/directrices-de-seguridad-durante-un-terremoto.html), [Ready.gov](https://www.ready.gov/earthquakes), [OSHA, evacuación](https://www.osha.gov/etools/evacuation-plans-procedures/eap/elements)                                                                                                                                               |
| Fuego                 | [Bomberos, MEP y CNE](https://mep.go.cr/sites/default/files/2023-05/manual-prevencion-incendios-ce.pdf), [USFA](https://www.usfa.fema.gov/prevention/home-fires/prepare-for-fire/fire-extinguishers/), [OSHA, extintores](https://www.osha.gov/etools/evacuation-plans-procedures/emergency-standards/portable-extinguishers/use)                                                                                                                                             |
| Cargas                | [INSST, 2024](https://www.insst.es/documents/94886/203536/Guia+tecnica+para+la+evaluacion+y+prevencion+de+los+riesgos+relativos+a+la+manipulacion+manual+de+cargas+2024.pdf), [HSE](https://www.hse.gov.uk/msd/manual-handling/good-handling-technique.htm), [Cochrane](https://www.cochrane.org/evidence/CD005958_advice-material-handling-techniques-and-using-assistive-devices-prevent-and-treat-back-pain-workers), [NIOSH, fajas](https://stacks.cdc.gov/view/cdc/6339) |
| Químicos              | [OSHA, símbolos](https://www.osha.gov/hazcom/pictograms), [CDC, mezclas con cloro](https://www.cdc.gov/mmwr/preview/mmwrhtml/00015111.htm), [NIOSH, primeros auxilios](https://www.cdc.gov/niosh/npg/firstaid.html), [CCSS, Centro de Intoxicaciones](https://www.ccss.sa.cr/noticia?v=400972302605)                                                                                                                                                                          |
| Máquinas              | [OSHA, movimientos peligrosos](https://www.osha.gov/etools/machine-guarding/introduction/hazardous-motions-actions), [OSHA, bloqueo](https://www.osha.gov/laws-regs/regulations/standardnumber/1910/1910.147), Código de Trabajo, artículo 286                                                                                                                                                                                                                                |
| Calor                 | [Decreto 39147-S-TSS](https://www.binasss.sa.cr/opac-ms/media/digitales/Prevenci%c3%b3n%20y%20protecci%c3%b3n%20de%20las%20personas%20trabajadoras%20expuesas%20al%20estr%c3%a9s%20t%c3%a9rmico%20por%20calor.pdf), [NIOSH, agua](https://www.cdc.gov/niosh/docs/2017-126/pdfs/2017-126.pdf), [NIOSH, enfermedades por calor](https://www.cdc.gov/niosh/heat-stress/about/illnesses.html)                                                                                     |

### Peatones y montacargas

- **Para quién:** toda persona que camina donde circulan montacargas, también contratistas. No autoriza a manejar uno.
- **Pasa con** 5 de 6.
- **Lo que pone cada planta:** dónde están las rutas y los cruces, cuál es la señal acordada, a quién se avisa, y un recorrido corto en el sitio.
- **Por confirmar:** el giro con las ruedas de atrás aplica al montacargas común; otros equipos se mueven distinto. También que cruzar solo con el equipo detenido y con señal sea posible en todos los cruces.

| Fuente                                                                                                                                                             | Qué respalda                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| [SafeWork NSW, Australia](https://www.safework.nsw.gov.au/__data/assets/pdf_file/0016/602017/Forklift-safety-guide-people-working-near-forklifts_SW08195_0519.pdf) | Peso, vista tapada, contacto visual, celular y audífonos, no ayudar a cargar sin autorización          |
| [WorkSafeNB, Canadá](https://worksafenb.ca/media/63311/pedestrian-safety-near-folklifts.pdf)                                                                       | Rutas separadas y contacto visual                                                                      |
| [INSST, España, NTP 714](https://seguridadlaboral.castillalamancha.es/sites/default/files/2022-12/ntp_714_1.pdf)                                                   | Distracción, reversa cuando la carga tapa la vista, caída de cargas, no transportar ni elevar personas |
| [OSHA, Estados Unidos](https://osha.gov/etools/powered-industrial-trucks/workplace/pedestrian-traffic)                                                             | Giro trasero amplio y no pasar bajo cargas. Solo se leyó un extracto: hay que abrirla y confirmarlo    |
