// First, before any definition exists.
import './zod.js';
import '@fontsource-variable/familjen-grotesk';
import './styles.css';
import { type ReactNode, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import { ContractorAccess } from './ContractorAccess.js';
import { Gate } from './gate/Gate.js';
import { NewPassword } from './Recover.js';
import { WorkerAccess } from './WorkerAccess.js';

/** These open from a link that carries its own permission, with or without a session. */
const screens: Record<string, ReactNode> = {
  '/empresa': <ContractorAccess />,
  '/induccion': <WorkerAccess />,
  '/clave': <NewPassword />,
  '/porteria': <Gate />,
};

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root');
createRoot(root).render(<StrictMode>{screens[location.pathname] ?? <App />}</StrictMode>);
