/** Provisional: the lawyer has to approve it. When it changes, so does `TERMS_VERSION`. */
export function Terms({ plant }: { plant: string }) {
  return (
    <div className="terms stack">
      <p>
        <b>Texto provisional, pendiente de aprobación legal.</b>
      </p>
      <h2>Qué se guarda</h2>
      <p>
        Tu nombre, cédula, foto, puesto y talla, y tu contacto de emergencia. También el equipo que
        recibís y firmás, tus cursos y exámenes, y cada vez que mostrás tu carné en la portería.
      </p>
      <h2>Para qué</h2>
      <p>
        Para que {plant} sepa que tenés tu equipo y tus cursos al día antes de entrar. No se usa
        para nada más ni se vende.
      </p>
      <h2>Quién lo ve</h2>
      <p>
        Las personas encargadas en {plant}. El guarda ve tu nombre, tu foto y si podés pasar, pero
        no tu cédula.
      </p>
      <h2>Tu contacto de emergencia</h2>
      <p>Solo se usa si te pasa algo. Contale a esa persona que diste su nombre y su teléfono.</p>
      <h2>Tu PIN y tu carné</h2>
      <p>Son personales. No le digás tu PIN a nadie ni prestés tu carné.</p>
      <h2>Si algo está mal</h2>
      <p>Pedile a la persona encargada que lo corrija, o que te diga qué hay guardado sobre vos.</p>
    </div>
  );
}
