import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import App from './App';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 4000,
          style: {
            background: '#1f2937',
            color: '#f3f4f6',
          },
          success: {
            iconTheme: {
              primary: '#10B981',
              secondary: '#f3f4f6',
            },
          },
          error: {
            iconTheme: {
              primary: '#EF4444',
              secondary: '#f3f4f6',
            },
          },
        }}
      />
    </BrowserRouter>
  </React.StrictMode>
);
