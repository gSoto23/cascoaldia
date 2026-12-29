import {
  contractorDetailSchema,
  type ContractorInput,
  createdSchema,
  REQUIREMENTS,
  requirementName,
} from '@radarepp/schema';
import { useNavigate, useParams } from 'react-router';
import { explainError, send, useData } from './api.js';
import { field, Form } from './Form.js';
import { Back, FormPage, Shell, Waiting } from './Shell.js';

/** Adds a company, or changes the one in the address. */
export function ContractorForm() {
  const { id } = useParams();
  return id ? <Existing id={id} /> : <Fields />;
}

function Existing({ id }: { id: string }) {
  const { data, error, reload } = useData(contractorDetailSchema, `/contractors/${id}`);
  if (data) return <Fields id={id} contractor={data.contractor} />;
  return (
    <Shell>
      <Back to={`/contratistas/${id}`} />
      <Waiting error={error} onRetry={reload} />
    </Shell>
  );
}

function Fields({ id, contractor }: { id?: string; contractor?: ContractorInput }) {
  const navigate = useNavigate();
  return (
    <FormPage
      back={id ? `/contratistas/${id}` : '/contratistas'}
      title={id ? 'Editar la empresa' : 'Agregar una empresa'}
      hint="Al guardar, le mandás un enlace para que suba sus documentos y su gente."
    >
      <Form
        action="Guardar"
        onSubmit={async (data) => {
          const input = {
            name: field(data, 'name'),
            legalId: field(data, 'legalId'),
            contactName: field(data, 'contactName'),
            contactEmail: field(data, 'contactEmail'),
            contactPhone: field(data, 'contactPhone'),
            requirements: data.getAll('requirements'),
          };
          try {
            const answer = await send(
              id ? `/contractors/${id}` : '/contractors',
              input,
              id ? 'PUT' : 'POST',
            );
            const saved = createdSchema.parse(await answer.json());
            await navigate(`/contratistas/${saved.id}`);
            return undefined;
          } catch (problem) {
            return explainError(problem);
          }
        }}
      >
        <div className="pair">
          <label>
            Razón social
            <input
              name="name"
              defaultValue={contractor?.name}
              minLength={2}
              maxLength={120}
              required
            />
          </label>
          <label>
            Cédula jurídica
            <input
              name="legalId"
              defaultValue={contractor?.legalId}
              maxLength={30}
              aria-describedby="legal-help"
            />
            <small id="legal-help">Solo la de la empresa, nunca la de una persona.</small>
          </label>
        </div>
        <fieldset className="choices">
          <legend>¿Qué le pedís para dejar pasar a su gente?</legend>
          <ul>
            {REQUIREMENTS.map((kind) => (
              <li key={kind}>
                <label>
                  <b>{requirementName[kind]}</b>
                  <input
                    type="checkbox"
                    name="requirements"
                    value={kind}
                    defaultChecked={contractor?.requirements.includes(kind)}
                  />
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
        <fieldset className="stack">
          <legend>¿Con quién hablás en esa empresa?</legend>
          <label>
            Contacto
            <input name="contactName" defaultValue={contractor?.contactName} maxLength={120} />
          </label>
          <div className="pair">
            <label>
              Correo
              <input
                name="contactEmail"
                type="email"
                defaultValue={contractor?.contactEmail}
                maxLength={200}
              />
            </label>
            <label>
              Teléfono
              <input
                name="contactPhone"
                type="tel"
                defaultValue={contractor?.contactPhone}
                maxLength={30}
              />
            </label>
          </div>
        </fieldset>
      </Form>
    </FormPage>
  );
}
