import type { Me } from '@radarepp/schema';
import { useLayoutEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router';
import { AccountContext, AccountSection } from './Account.js';
import { Badges, OneBadge } from './Badge.js';
import { CheckEquipment } from './CheckEquipment.js';
import { ContractorForm } from './ContractorForm.js';
import { ContractorPage } from './ContractorPage.js';
import { Contractors } from './Contractors.js';
import { AccidentForm } from './AccidentForm.js';
import { AccidentPage } from './AccidentPage.js';
import { Accidents, AccidentSettings } from './Accidents.js';
import { ChoosePerson, Deliver } from './Deliver.js';
import { Entries } from './Entries.js';
import { Reviews } from './Reviews.js';
import { OrderPage, Orders } from './Orders.js';
import { Reports } from './Reports.js';
import { Joins } from './Joins.js';
import { NewRequest, RequestPage, Requests } from './Requests.js';
import { Today } from './Today.js';
import { CourseForm, NewCourse, OwnCourseForm } from './CourseForm.js';
import { LibraryCoursePage } from './CourseSettings.js';
import { AttemptPage } from './PersonCourses.js';
import { ImportPeople } from './ImportPeople.js';
import { People } from './People.js';
import { PersonForm } from './PersonForm.js';
import { PersonPage } from './PersonPage.js';
import { ConnectPhone } from './Phones.js';
import { Permit } from './Permit.js';
import { SecondStepSettings } from './SecondStepSettings.js';
import { Shell } from './Shell.js';
import { EquipmentForm, PositionForm, Settings } from './Settings.js';
import { base } from './base.js';

function ScrollToTop() {
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

interface Props {
  me: Me;
  /** Something about the account is different now. */
  onChange: () => void;
  onSignOut: () => void;
}

/** Everything a manager sees after signing in. The server refuses the rest to the warehouse too. */
export function Manager({ me, onChange, onSignOut }: Props) {
  const secondStep = <SecondStepSettings me={me} onChange={onChange} />;
  if (me.role === 'warehouse') {
    return (
      <AccountContext value={{ me, onSignOut }}>
        <BrowserRouter basename={base}>
          <ScrollToTop />
          <Routes>
            <Route path="/entregar" element={<ChoosePerson />} />
            <Route path="/entregar/:id" element={<Deliver />} />
            <Route path="/pedidos" element={<Orders />} />
            <Route path="/pedidos/:id" element={<OrderPage me={me} />} />
            <Route path="/ajustes/segundo-paso" element={secondStep} />
            <Route
              path="/ajustes/cuenta"
              element={
                <Shell>
                  <AccountSection />
                </Shell>
              }
            />
            <Route path="*" element={<Navigate to="/entregar" replace />} />
          </Routes>
        </BrowserRouter>
      </AccountContext>
    );
  }
  return (
    <AccountContext value={{ me, onSignOut }}>
      <BrowserRouter basename={base}>
        <ScrollToTop />
        <Routes>
          <Route path="/hoy" element={<Today />} />
          <Route path="/personal" element={<People />} />
          <Route path="/personal/unirse" element={<Joins />} />
          <Route path="/personal/nueva" element={<PersonForm />} />
          <Route path="/personal/carga" element={<ImportPeople />} />
          <Route path="/personal/carnes" element={<Badges me={me} />} />
          <Route path="/personal/:id" element={<PersonPage />} />
          <Route path="/personal/:id/editar" element={<PersonForm />} />
          <Route path="/personal/:id/carne" element={<OneBadge me={me} />} />
          <Route path="/personal/:id/revisar" element={<CheckEquipment />} />
          <Route path="/contratistas" element={<Contractors />} />
          <Route path="/contratistas/nueva" element={<ContractorForm />} />
          <Route path="/contratistas/:id" element={<ContractorPage />} />
          <Route path="/contratistas/:id/editar" element={<ContractorForm />} />
          <Route path="/contratistas/:id/personas/:workerId" element={<Permit />} />
          <Route path="/ingresos" element={<Entries />} />
          <Route path="/estacion-detenidos" element={<Reviews />} />
          <Route path="/accidentes" element={<Accidents />} />
          <Route path="/accidentes/datos" element={<AccidentSettings />} />
          <Route path="/accidentes/nuevo" element={<AccidentForm />} />
          <Route path="/accidentes/:id" element={<AccidentPage />} />
          <Route path="/accidentes/:id/editar" element={<AccidentForm />} />
          <Route path="/reportes" element={<Reports />} />
          <Route path="/solicitudes" element={<Requests />} />
          <Route path="/solicitudes/nueva" element={<NewRequest />} />
          <Route path="/solicitudes/:id" element={<RequestPage />} />
          <Route path="/pedidos" element={<Orders />} />
          <Route path="/pedidos/:id" element={<OrderPage me={me} />} />
          <Route path="/entregar" element={<ChoosePerson />} />
          <Route path="/entregar/:id" element={<Deliver />} />
          <Route path="/ajustes" element={<Settings />} />
          <Route path="/ajustes/:section" element={<Settings />} />
          <Route path="/ajustes/segundo-paso" element={secondStep} />
          <Route path="/ajustes/porteria/nuevo" element={<ConnectPhone />} />
          <Route path="/ajustes/puestos/nuevo" element={<PositionForm />} />
          <Route path="/ajustes/puestos/:id" element={<PositionForm />} />
          <Route path="/ajustes/equipo/nuevo" element={<EquipmentForm />} />
          <Route path="/ajustes/equipo/:id" element={<EquipmentForm />} />
          <Route path="/ajustes/induccion/:audience" element={<CourseForm />} />
          <Route path="/ajustes/biblioteca/:key" element={<LibraryCoursePage />} />
          <Route path="/ajustes/cursos/nuevo" element={<NewCourse />} />
          <Route path="/ajustes/cursos/:id" element={<OwnCourseForm />} />
          <Route path="/inducciones/:id" element={<AttemptPage />} />
          <Route path="*" element={<Navigate to="/hoy" replace />} />
        </Routes>
      </BrowserRouter>
    </AccountContext>
  );
}
