import React from 'react';
import ReactDOM from 'react-dom/client';
import { MotionConfig } from 'framer-motion';
import { App } from './App';
import { TeamsProvider } from './teams';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <MotionConfig reducedMotion="user">
      <TeamsProvider>
        <App />
      </TeamsProvider>
    </MotionConfig>
  </React.StrictMode>,
);
