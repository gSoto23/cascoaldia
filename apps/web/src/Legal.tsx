import { TRAINING_DAYS } from '@radarepp/schema';
import { operator } from '@radarepp/schema';
import type { ReactNode } from 'react';
import { EmailLink, Footer, WhatsAppLink } from './Footer.js';
import { Logo } from './Logo.js';
import { base } from './base.js';

/** The lawyer has to approve both texts. Then this notice goes away and the date changes. */
const updated = '29 de diciembre de 2026';

function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="whole">
      <main className="page legal">
        <header className="row spread">
          <a href={`${base}/`}>
            <Logo />
          </a>
          {history.length > 1 && (
            <button
              className="link"
              onClick={() => {
                history.back();
              }}
            >
              Volver
            </button>
          )}
        </header>
        <h1>{title}</h1>
        <p className="muted">Borrador en revisión legal. Actualizado el {updated}.</p>
        {children}
      </main>
      <Footer />
    </div>
  );
}

const Contact = () => (
  <p>
    {operator.name}, cédula jurídica {operator.legalId}. Escribinos por <WhatsAppLink /> o a{' '}
    <EmailLink />.
  </p>
);

export function TermsOfUse() {
  return (
    <LegalPage title="Términos y condiciones">
      <h2>1. Quiénes somos</h2>
      <p>
        RadarEPP es un servicio de {operator.name}, cédula jurídica {operator.legalId}. En este
        texto, “nosotros” es esa empresa, “la planta” es la empresa que contrata el servicio y “vos”
        es quien lo usa.
      </p>

      <h2>2. A quién aplica</h2>
      <p>
        A las plantas y sus administradores, a los guardas, a los usuarios y a las empresas
        contratistas. Lo que la planta firme con nosotros en un contrato va primero que este texto.
      </p>

      <h2>3. Para qué sirve</h2>
      <p>
        Para llevar el equipo de protección que se entrega, los cursos de inducción, los documentos
        de contratistas y los ingresos. Muestra quién está al día según lo que la planta registró.
      </p>

      <h2>4. Lo que RadarEPP no hace</h2>
      <ul>
        <li>No reemplaza las obligaciones de la planta en salud ocupacional.</li>
        <li>No revisa que el equipo esté en buen estado ni que se esté usando.</li>
        <li>No avala ni certifica cursos: el contenido lo publica cada planta.</li>
        <li>No confirma que una póliza o un documento sea auténtico: lo revisa la planta.</li>
        <li>
          La estación aplica las reglas que la planta escoge, y puede equivocarse. La planta decide
          quién entra y tiene que revisar a quien la estación detuvo.
        </li>
      </ul>

      <h2>5. Tu cuenta</h2>
      <p>
        La contraseña, el PIN, el carné y los enlaces son personales. No los compartás. Si creés que
        alguien más los tiene, cambialos o avisale al administrador de tu planta.
      </p>

      <h2>6. Lo que le toca a la planta</h2>
      <ul>
        <li>Registrar datos ciertos y mantenerlos al día.</li>
        <li>
          Informar a las personas y tener su permiso para usar sus datos, o la base legal que
          corresponda.
        </li>
        <li>Decidir quién entra al sistema y quitar a quien ya no deba entrar.</li>
        <li>Tener los derechos de los cursos y documentos que sube.</li>
      </ul>

      <h2>7. Lo que no se permite</h2>
      <p>
        Usar la identidad de otra persona, registrar datos falsos, entrar a datos que no son tuyos,
        buscar cómo saltarse la seguridad, o copiar o revender el servicio sin permiso.
      </p>

      <h2>8. La firma en pantalla</h2>
      <p>
        Al recibir equipo, la persona firma con el dedo. Guardamos el dibujo de la firma, qué
        recibió y cuándo. No es una firma digital certificada.
      </p>

      <h2>9. Precio y pago</h2>
      <p>
        Los paga la planta, según lo que acuerde con nosotros. Los usuarios, los guardas y los
        contratistas no pagan por usarlo.
      </p>

      <h2>10. Interrupciones</h2>
      <p>
        Trabajamos para que esté disponible, pero puede fallar o detenerse por mantenimiento. La
        portería puede seguir un tiempo sin internet con la última lista que recibió. La planta debe
        tener otra forma de controlar el ingreso si el sistema no está disponible.
      </p>

      <h2>11. Responsabilidad</h2>
      <p>
        Respondemos por prestar el servicio con cuidado y por proteger los datos. No respondemos por
        datos equivocados que registró la planta, ni por decisiones que se tomen sin revisar a la
        persona y su equipo. Nada de esto limita los derechos que la ley no permite limitar.
      </p>

      <h2>12. De quién es cada cosa</h2>
      <p>
        El programa, el nombre y el diseño de RadarEPP son nuestros. Los datos, los cursos y los
        documentos que sube la planta siguen siendo suyos.
      </p>

      <h2>13. Cuando termina el servicio</h2>
      <p>
        La planta puede pedir una copia de sus datos. Después los borramos, salvo lo que la ley nos
        obligue a guardar. Podemos suspender una cuenta que incumpla estos términos.
      </p>

      <h2>14. Cambios</h2>
      <p>
        Si cambiamos algo importante, lo avisamos antes de que empiece a regir. A los usuarios les
        volvemos a pedir su aceptación cuando cambia lo que aceptaron.
      </p>

      <h2>15. Ley y contacto</h2>
      <p>Se aplican las leyes de Costa Rica.</p>
      <Contact />
    </LegalPage>
  );
}

export function PrivacyPolicy() {
  return (
    <LegalPage title="Privacidad">
      <h2>1. Quién responde por los datos</h2>
      <p>
        De los datos de usuarios, contratistas e ingresos responde <b>la planta</b>: ella decide qué
        registra y para qué. {operator.name} los guarda y los procesa por encargo suyo, y solo como
        ella lo indica.
      </p>
      <p>
        De los datos de las cuentas de los administradores y de los mensajes que nos escriben
        responde {operator.name}, cédula jurídica {operator.legalId}.
      </p>

      <h2>2. Qué datos se guardan</h2>
      <ul>
        <li>
          <b>De los usuarios:</b> nombre, cédula o DIMEX, puesto, tallas, foto, contacto de
          emergencia, equipo recibido y su firma, cambios de equipo que pide, cursos, respuestas y
          notas, e ingresos.
        </li>
        <li>
          <b>De los contratistas:</b> la empresa, su contacto, sus documentos y pólizas, y el
          nombre, el trabajo y los permisos de su gente.
        </li>
        <li>
          <b>De los contactos de emergencia:</b> nombre y teléfono.
        </li>
        <li>
          <b>De los administradores:</b> nombre, correo y contraseña. La contraseña no se guarda de
          forma que se pueda leer.
        </li>
        <li>
          <b>Del uso:</b> las sesiones abiertas y la dirección de internet desde donde se entra,
          para cuidar las cuentas.
        </li>
      </ul>
      <p>
        No pedimos datos médicos ni huellas. Comparar la cara es opcional: pasa solo si la planta lo
        enciende y la persona lo acepta en su perfil. La estación compara lo que ve la cámara con la
        foto del carné, borra esa imagen y guarda solo si pudo confirmar a la persona. Para
        compararlas, las dos pueden enviarse a Amazon Web Services, en Estados Unidos.
      </p>
      <p>
        Si la planta lo enciende, se guarda la foto de la estación cuando la cámara dudó o se
        equivocó con el equipo, solo de quien aceptó los términos. En ella se ve la cara. RadarEPP
        la usa para enseñarle a la estación a reconocer mejor el equipo, no para reconocer personas.
        Quien retira ese permiso sigue entrando igual.
      </p>

      <h2>3. Para qué se usan</h2>
      <p>
        Para saber quién tiene su equipo y su inducción al día, controlar el ingreso, avisar qué
        está por vencer, llamar a alguien en una emergencia, dejar constancia de lo entregado y
        mejorar la estación de la entrada. No vendemos datos ni los usamos para publicidad.
      </p>

      <h2>4. Quién los ve</h2>
      <ul>
        <li>Los administradores de la planta ven los datos de su planta.</li>
        <li>Quien administra RadarEPP puede verlos, para operar el servicio y dar soporte.</li>
        <li>
          El guarda ve el nombre, la foto aprobada y si la persona puede pasar. No ve la cédula ni
          el contacto de emergencia.
        </li>
        <li>Cada usuario ve su propio perfil.</li>
        <li>
          Nuestros proveedores guardan los datos y mandan los correos por nosotros. No pueden
          usarlos para otra cosa.
        </li>
        <li>Una autoridad, solo si la ley lo exige.</li>
      </ul>
      <p>Una planta nunca ve los datos de otra.</p>

      <h2>5. Dónde están</h2>
      <p>
        En servidores de Amazon Web Services en Virginia, Estados Unidos. Las fotos para mejorar la
        estación también se copian por un tiempo a una computadora de RadarEPP, donde se le enseña.
      </p>

      <h2>6. Cuánto tiempo se guardan</h2>
      <p>
        Mientras la planta los necesite para lo que se recogieron, y no más de lo que permite la
        ley. Cuando una persona deja la planta se borran su foto, su contacto de emergencia y su
        PIN. Sus entregas, cursos e ingresos quedan como constancia.
      </p>
      <p>
        Las fotos para mejorar la estación se borran a los {TRAINING_DAYS} días, o antes si la
        persona deja la planta o retira su permiso. La copia que se usa para enseñarle a la estación
        se renueva antes de cada uso y se borra en ese mismo plazo.
      </p>

      <h2>7. Cómo se cuidan</h2>
      <p>
        La conexión va cifrada, cada planta está separada de las demás, los enlaces vencen y las
        cuentas se pueden proteger con un segundo paso. Ningún sistema es infalible: si pasa algo
        con tus datos, se te avisa en el plazo que manda la ley.
      </p>

      <h2>8. Lo que queda en tu celular o computadora</h2>
      <p>
        Lo necesario para mantener tu sesión, recordar tu perfil y dejar que la portería trabaje sin
        internet. No usamos cookies de publicidad ni de seguimiento.
      </p>

      <h2>9. Tus derechos</h2>
      <p>
        Podés pedir ver tus datos, corregirlos, que se borren cuando corresponda, y retirar tu
        permiso. Si trabajás en una planta, hacelo desde tu perfil o pedíselo al administrador; si
        nos escribís a nosotros, le pasamos tu solicitud. El plazo para atenderla es de cinco días
        hábiles.
      </p>
      <p>
        Si no quedás conforme, podés acudir a la Agencia de Protección de Datos de los Habitantes,
        PRODHAB. Tus datos están protegidos por la Ley 8968.
      </p>

      <h2>10. Cambios y contacto</h2>
      <p>Si cambiamos algo importante, lo avisamos antes de que empiece a regir.</p>
      <Contact />
    </LegalPage>
  );
}
