import React from 'react';
import { AppProvider } from './state/AppContext';
import { StudioProvider } from './state/StudioContext';
import { AppShell } from './components/layout/AppShell';

export const App: React.FC = () => {
  return (
    <AppProvider>
      <StudioProvider>
        <AppShell />
      </StudioProvider>
    </AppProvider>
  );
};

export default App;
