import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/anybody/standard.css';
import '@fontsource-variable/instrument-sans';
import './styles.css';
import { stops } from './engine/releases';
import { Journey } from './Journey';
import { band } from './site.config';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Journey band={band} stops={stops} />
  </StrictMode>,
);
