// First, before any definition exists.
import './zod.js';
import '@fontsource-variable/familjen-grotesk';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import { ContractorAccess } from './ContractorAccess.js';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root');
createRoot(root).render(
  <StrictMode>
    {/* A contractor has no account: its link opens only this. */}
    {location.pathname === '/empresa' ? <ContractorAccess /> : <App />}
  </StrictMode>,
);
