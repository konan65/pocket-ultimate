import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { TeamsProvider } from './teams';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <TeamsProvider>
      <App />
    </TeamsProvider>
  </React.StrictMode>,
);
