import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Toaster } from 'sonner';
import Playground from '@/playground/app/Playground';
import '@/index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Playground />
    <Toaster position="bottom-right" />
  </StrictMode>,
);
