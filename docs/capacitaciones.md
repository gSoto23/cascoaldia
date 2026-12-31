# Capacitaciones

Hay dos clases, separadas en Ajustes, Inducción:

- **Biblioteca de RadarEPP.** Cursos terminados: lecciones, dibujos, voz y examen. El administrador los ve completos y escoge quién los hace. No los escribe ni los edita. Están en `apps/api/src/induction/library.ts`, solo en el servidor, porque llevan las respuestas.
- **Cursos de la planta.** Los escribe cada planta para lo que es solo suyo, como conocer el lugar o usar una máquina en especial.

Los dos se asignan igual: a toda la planta, también contratistas; a algunos puestos; o a una persona, desde su expediente. La persona lo ve en su perfil y al final hace el examen. Si no pasa, repasa y lo repite, hasta 10 veces al día.

Al asignar un curso de la biblioteca, la planta recibe una copia de esa versión. Si RadarEPP lo corrige después, la planta recibe la corrección cuando vuelve a tocar «Guardar» en ese curso, y quien ya pasó conserva su fecha. Quitarlo y asignarlo otra vez conserva los exámenes.

## Lo decidido

- RadarEPP trae un banco global de capacitaciones. Vienen terminadas. Salud ocupacional de cada planta solo escoge quién las toma: un puesto o toda la planta. Decidido por Gerardo el 30 de diciembre de 2026.
- Llevan la línea gráfica de RadarEPP, con dibujos propios y voz artificial. Se pueden pagar generadores de voz o video si hace falta.
- Primero se valida una sola, «Peatones y montacargas». Las demás esperan esa aprobación.
- Las lecciones son cortas y siempre tienen todo el texto en pantalla. En tareas críticas el curso es solo teoría: no reemplaza la práctica ni autoriza a hacer el trabajo.
- El editor queda para los cursos propios de cada planta, lo más simple posible, con video, audio, texto y texto convertido en voz.
- Nunca se dice que un curso está avalado.

Sin decidir: cuáles siguen, quién las revisa como profesional y si el banco va en el precio o aparte.

## Cursos de la planta

Son tres pasos: lecciones, examen y quién lo hace. Cada lección lleva un título y al menos una de estas cosas: un texto, un video o un audio. El dibujo y los consejos son opcionales. Nadie ve el curso hasta que se publica, y lo escrito se guarda en ese aparato por si se cierra la página.

- **Límites** (`packages/schema/src/induction.ts`): 100 MB por video, 20 MB por audio y 5 GB por empresa.
- **Formatos:** video MP4 o WebM, y audio MP3, M4A, WAV, OGG o WebM. El servidor mira qué es el archivo, no su nombre. Un video HEVC, como los del iPhone en «Alta eficiencia», se rechaza antes de subirlo porque muchos celulares no lo abren.
- **Quién los ve:** los archivos son privados. El celular de la persona recibe un permiso firmado para cada archivo, que vence en 6 horas.
- Lo que muestra una versión publicada no se borra. Lo demás se borra al quitarlo.

### Texto convertido en voz

Está apagado hasta poner `SPEECH_KEY` y `SPEECH_VOICE`, la clave y la voz de ElevenLabs, en el `.env` del servidor. La clave debe servir solo para texto a voz y tener un límite de gasto. Vacías, el botón no sale. Solo se manda el texto de la lección, y cada empresa puede convertir hasta 15 000 letras al mes. Si el texto cambia después, el curso no se publica hasta crear la voz otra vez o quitarla.

## Voz de la biblioteca

Cada lección y cada pregunta del examen suena sola al abrirse. Un botón pequeño la calla, también en las que siguen, o la repite. Si el celular bloquea el sonido, sale el botón «Escuchar». En el examen lee la pregunta y las opciones en orden, sin decir cuál es la correcta. El texto siempre queda.

- La voz se ofrece solo si el texto es exactamente el grabado: el audio nunca contradice al texto.
- Es la voz «Mike - Warm, Deep & Smooth» de ElevenLabs, modelo `eleven_v4`, grabada una sola vez con el plan Starter, que permite el uso comercial. Los audios están en `apps/web/public/narration`. El celular no se conecta con ElevenLabs, y a ElevenLabs solo se le manda el texto de las lecciones y del examen.
- Al cambiar un texto en `library.ts` hay que grabarlo de nuevo. El primer comando dice qué falta y con qué nombre guardar cada audio; el segundo los agrega:

```bash
node infra/narration/add.mjs
```

```bash
node infra/narration/add.mjs carpeta-con-los-audios
```

## Peatones y montacargas

**Estado: borrador. Falta la revisión de una persona profesional en salud ocupacional.** Los textos y los dibujos son propios. Ninguna de las entidades citadas la avala.

- **Para quién:** toda persona que camina donde circulan montacargas, también contratistas. No autoriza a manejar uno.
- **Pasa con** 5 de 6 y vale 365 días. Es una propuesta: no se encontró una norma de Costa Rica que fije el plazo.
- **Lo que pone cada planta:** dónde están las rutas y los cruces, cuál es la señal acordada, a quién se avisa, y un recorrido corto en el sitio.
- **Por confirmar:** el giro con las ruedas de atrás aplica al montacargas común; otros equipos se mueven distinto. También que cruzar solo con el equipo detenido y con señal sea posible en todos los cruces.

| Fuente                                                                                                                                                             | Qué respalda                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| [SafeWork NSW, Australia](https://www.safework.nsw.gov.au/__data/assets/pdf_file/0016/602017/Forklift-safety-guide-people-working-near-forklifts_SW08195_0519.pdf) | Peso, vista tapada, contacto visual, celular y audífonos, no ayudar a cargar sin autorización          |
| [WorkSafeNB, Canadá](https://worksafenb.ca/media/63311/pedestrian-safety-near-folklifts.pdf)                                                                       | Rutas separadas y contacto visual                                                                      |
| [INSST, España, NTP 714](https://seguridadlaboral.castillalamancha.es/sites/default/files/2022-12/ntp_714_1.pdf)                                                   | Distracción, reversa cuando la carga tapa la vista, caída de cargas, no transportar ni elevar personas |
| [OSHA, Estados Unidos](https://osha.gov/etools/powered-industrial-trucks/workplace/pedestrian-traffic)                                                             | Giro trasero amplio y no pasar bajo cargas. Solo se leyó un extracto: hay que abrirla y confirmarlo    |
