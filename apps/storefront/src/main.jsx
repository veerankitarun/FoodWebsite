import React from 'react';
import ReactDOM from 'react-dom/client';
import StorefrontApp from './StorefrontApp.jsx';
import '../../../packages/shared/index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <StorefrontApp />
  </React.StrictMode>
);
