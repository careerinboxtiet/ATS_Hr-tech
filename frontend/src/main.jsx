import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';
import { ME } from './api/auth.js';
import { router } from './app/router.jsx';
import { ToastProvider } from './components/Toast.jsx';
import './themes/glass-light.css';
import './themes/glass-dark.css';
import './styles/base.css';
import './styles/components.css';
import './styles/layouts.css';
import './styles/home.css';

// When a session ends, any call notices it, and the route guards then show the login page.
const onError = (err) => { if (err.code === 'NOT_LOGGED_IN') queryClient.setQueryData(ME, null); };
const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError }),
  mutationCache: new MutationCache({ onError }),
  defaultOptions: { queries: { retry: (count, err) => count < 2 && ['OFFLINE', 'INTERNAL'].includes(err.code) } },
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ToastProvider><RouterProvider router={router} /></ToastProvider>
    </QueryClientProvider>
  </StrictMode>,
);
