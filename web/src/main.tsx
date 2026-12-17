import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource-variable/atkinson-hyperlegible-next';
import '@fontsource/kalam/400.css';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router';
import { AuthProvider } from './auth';
import { Landing } from './pages/Landing';
import { Login, Signup } from './pages/Auth';
import { Shop } from './pages/shop/Shop';
import { Receipt } from './pages/shop/Receipt';
import { AppLayout } from './pages/app/Layout';
import { Carnet } from './pages/app/Carnet';
import { Fournee } from './pages/app/Fournee';
import { Catalogue } from './pages/app/Catalogue';
import { Reglages } from './pages/app/Reglages';
import { NotFound } from './pages/NotFound';

const router = createBrowserRouter([
  { path: '/', element: <Landing /> },
  { path: '/connexion', element: <Login /> },
  { path: '/inscription', element: <Signup /> },
  { path: '/b/:slug', element: <Shop /> },
  { path: '/b/:slug/commande/:id', element: <Receipt /> },
  {
    path: '/app',
    element: <AppLayout />,
    children: [
      { index: true, element: <Navigate to="carnet" replace /> },
      { path: 'carnet', element: <Carnet /> },
      { path: 'fournee', element: <Fournee /> },
      { path: 'catalogue', element: <Catalogue /> },
      { path: 'reglages', element: <Reglages /> },
    ],
  },
  { path: '*', element: <NotFound /> },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  </StrictMode>,
);
