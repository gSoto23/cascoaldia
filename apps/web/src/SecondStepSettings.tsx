import type { Me } from '@radarepp/schema';
import { Link, useNavigate } from 'react-router';
import { auth, explain } from './access.js';
import { Form } from './Form.js';
import { SetUpSecondStep } from './SetUpSecondStep.js';
import { Back, Shell } from './Shell.js';

/** Each manager decides. Turning it off takes the password. */
export function SecondStepSettings({ me, onChange }: { me: Me; onChange: () => void }) {
  const navigate = useNavigate();
  const finish = async () => {
    onChange();
    await navigate('/ajustes/cuenta');
  };

  if (!me.secondStep) {
    return (
      <SetUpSecondStep
        back={
          <Link className="link" to="/ajustes/cuenta">
            Volver a tu cuenta
          </Link>
        }
        onDone={() => void finish()}
      />
    );
  }
  return (
    <Shell>
      <Back to="/ajustes/cuenta" />
      <h1>Apagar el segundo paso</h1>
      <p className="muted">Para entrar va a bastar con tu contraseña.</p>
      <Form
        action="Apagar"
        onSubmit={async (data) => {
          const password = data.get('password');
          const { error } = await auth.twoFactor.disable({
            password: typeof password === 'string' ? password : '',
          });
          if (error) return explain(error);
          await finish();
          return undefined;
        }}
      >
        <label>
          Confirmá tu contraseña
          <input name="password" type="password" autoComplete="current-password" required />
        </label>
      </Form>
    </Shell>
  );
}
