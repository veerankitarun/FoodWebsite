import React from 'react';
import AdminPage from './components/AdminPage.jsx';

export default function AdminApp() {
  const storefrontUrl =
    import.meta.env.VITE_STOREFRONT_URL ||
    (window.location.port === '5174' ? 'http://localhost:5173' : '/');

  return <AdminPage storefrontUrl={storefrontUrl} />;
}
