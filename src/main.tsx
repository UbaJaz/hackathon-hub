import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import Root from './Root';
import { loadGoatCounter } from './lib/track';

loadGoatCounter();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
