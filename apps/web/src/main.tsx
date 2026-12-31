// First, before any definition exists.
import './zod.js';
import '@fontsource-variable/familjen-grotesk';
import './styles.css';
import { lazy, type ReactNode, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { base } from './base.js';
import { Part } from './Part.js';

// Each one downloads only its own.
const App = lazy(async () => ({ default: (await import('./App.js')).App }));
const ContractorAccess = lazy(async () => ({
  default: (await import('./ContractorAccess.js')).ContractorAccess,
}));
const Gate = lazy(async () => ({ default: (await import('./gate/Gate.js')).Gate }));
const NewPassword = lazy(async () => ({ default: (await import('./Recover.js')).NewPassword }));
const PrivacyPolicy = lazy(async () => ({ default: (await import('./Legal.js')).PrivacyPolicy }));
const Profile = lazy(async () => ({ default: (await import('./Profile.js')).Profile }));
const TermsOfUse = lazy(async () => ({ default: (await import('./Legal.js')).TermsOfUse }));

/** These open with or without a session: they are public, or the link carries its own permission. */
const screens: Record<string, ReactNode> = {
  '/empresa': <ContractorAccess />,
  '/perfil': <Profile />,
  // Links that were sent before there was a profile.
  '/induccion': <Profile />,
  '/clave': <NewPassword />,
  '/terminos': <TermsOfUse />,
  '/privacidad': <PrivacyPolicy />,
  '/porteria': <Gate />,
  '/estacion': <Gate station />,
};

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root');
createRoot(root).render(
  <StrictMode>
    <Part>{screens[location.pathname.slice(base.length)] ?? <App />}</Part>
  </StrictMode>,
);
