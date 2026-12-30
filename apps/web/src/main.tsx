// First, before any definition exists.
import './zod.js';
import '@fontsource-variable/familjen-grotesk';
import './styles.css';
import { type ReactNode, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import { ContractorAccess } from './ContractorAccess.js';
import { Gate } from './gate/Gate.js';
import { PrivacyPolicy, TermsOfUse } from './Legal.js';
import { NewPassword } from './Recover.js';
import { Profile } from './Profile.js';
import { base } from './base.js';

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
  <StrictMode>{screens[location.pathname.slice(base.length)] ?? <App />}</StrictMode>,
);
