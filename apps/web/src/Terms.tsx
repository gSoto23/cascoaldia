import { TRAINING_DAYS } from '@radarepp/schema';
import { base } from './base.js';

/** Provisional: the lawyer has to approve it. When it changes, so does `TERMS_VERSION`. */
export function Terms({ plant }: { plant: string }) {
  return (
    <div className="terms stack">
      <p>
        <b>Texto provisional, pendiente de aprobación legal.</b>
      </p>
      <h2>Qué se guarda</h2>
      <p>
        Tu nombre, cédula, foto, puesto y tallas, y tu contacto de emergencia. También el equipo que
        recibís, firmás o pedís cambiar, tus cursos y exámenes, y cada vez que mostrás tu carné en
        la portería.
      </p>
      <h2>Para qué</h2>
      <p>
        Para que {plant} sepa que tenés tu equipo y tus cursos al día antes de entrar. También para
        mejorar la estación de la entrada, como se explica abajo. No se usa para nada más ni se
        vende.
      </p>
      <h2>Quién responde y quién lo ve</h2>
      <p>
        Responde {plant}, y lo ven sus administradores. El guarda ve tu nombre, tu foto y si podés
        pasar, pero no tu cédula. RadarEPP lo guarda por encargo de {plant}, en servidores en
        Estados Unidos.
      </p>
      <h2>Tu cara</h2>
      <p>
        {plant} puede usar una estación con cámara en la entrada. Tu cara se compara solo si además
        lo aceptás en tu perfil, y podés quitar ese permiso cuando querás. Para compararla, la
        imagen de la cámara y la foto de tu carné pueden enviarse a Amazon Web Services, en Estados
        Unidos.
      </p>
      <h2>Fotos para mejorar la estación</h2>
      <p>
        Cuando la cámara de la entrada dude o se equivoque con tu equipo, se puede guardar esa foto.
        En ella se ve tu cara. RadarEPP la usa para enseñarle a la estación a reconocer mejor el
        equipo de protección, no para reconocerte a vos. Se borra a los {TRAINING_DAYS} días, o
        antes si dejás {plant}. Al aceptar estos términos lo permitís. Podés retirar ese permiso
        cuando querás: se lo decís a tu administrador, se borran tus fotos y seguís entrando igual.
      </p>
      <h2>Tu contacto de emergencia</h2>
      <p>Solo se usa si te pasa algo. Contale a esa persona que diste su nombre y su teléfono.</p>
      <h2>Tu PIN y tu carné</h2>
      <p>Son personales. No le digás tu PIN a nadie ni prestés tu carné.</p>
      <h2>Tus derechos</h2>
      <p>
        Podés pedirle a tu administrador ver tus datos, corregirlos o borrarlos, y retirar tu
        permiso. Si no aceptás, no se abre tu perfil: hablá con tu administrador para hacer la
        inducción de otra forma.
      </p>
      <p>
        Aquí están completos los{' '}
        <a href={`${base}/terminos`} target="_blank" rel="noreferrer">
          términos y condiciones
        </a>{' '}
        y la{' '}
        <a href={`${base}/privacidad`} target="_blank" rel="noreferrer">
          política de privacidad
        </a>
        .
      </p>
    </div>
  );
}
