import '@fontsource-variable/jetbrains-mono';
import '@fontsource-variable/merriweather';
import '@/styles/dashboard.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';

import { App } from './App';
import { initSettings } from '@/settings/useSettings';
import { Toaster } from '@/components/ui/sonner';

// Load settings before first paint so the stored theme applies immediately.
void initSettings();

const root = document.getElementById('root');
if (!root) throw new Error('#root not found');

createRoot(root).render(
  <StrictMode>
    <HashRouter>
      <App />
      <Toaster position="bottom-right" />
    </HashRouter>
  </StrictMode>,
);
