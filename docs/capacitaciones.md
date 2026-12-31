# Capacitaciones listas

Vienen escritas en `apps/web/src/ready-courses.ts`. Se ofrecen al escribir un curso nuevo; quien administra las revisa, les pone lo propio de su planta y las publica. Nada se publica solo.

## Voz

Cada lección y cada pregunta del examen se puede escuchar con el botón «Escuchar». En el examen lee la pregunta y las opciones en orden, sin decir cuál es la correcta. El texto siempre queda.

- Si alguien cambia lo que dice una lección o una pregunta, su voz deja de ofrecerse: el audio nunca contradice al texto.
- Es la voz «Mike - Warm, Deep & Smooth» de ElevenLabs, modelo `eleven_v4`, grabada una sola vez con el plan Starter, que permite el uso comercial. Los audios están en `apps/web/public/narration`. El celular no se conecta con ElevenLabs, y a ElevenLabs solo se le manda el texto de las lecciones y del examen.
- Al cambiar un texto en `ready-courses.ts` hay que grabarlo de nuevo. El primer comando dice qué falta y con qué nombre guardar cada audio; el segundo los agrega:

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
