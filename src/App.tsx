import type { ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { AuthProvider } from './auth/AuthProvider';
import { BatchPage } from './batches/BatchPage';
import { ComputerPage } from './computer/ComputerPage';
import { DashboardPage } from './dashboard/DashboardPage';
import { LoginPage } from './auth/LoginPage';
import { RequireAuth } from './auth/RequireAuth';
import { DataProvider } from './data/DataProvider';
import { PowerProvider } from './data/PowerProvider';
import { DealsPage } from './deals/DealsPage';
import { ProfilePage } from './profile/ProfilePage';
import { ScriptsPage } from './scripts/ScriptsPage';
import { Shell } from './shell/Shell';
import { ToastProvider } from './shell/Toast';
import { TransferPage } from './transfer/TransferPage';

const signedIn = (el: ReactNode) => (
  <RequireAuth>
    <DataProvider>
      <PowerProvider><Shell>{el}</Shell></PowerProvider>
    </DataProvider>
  </RequireAuth>
);

export function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/dashboard" element={signedIn(<DashboardPage />)} />
          <Route path="/deals" element={signedIn(<DealsPage />)} />
          <Route path="/transfer" element={signedIn(<TransferPage />)} />
          <Route path="/ah-batch" element={signedIn(<BatchPage />)} />
          <Route path="/scripts" element={signedIn(<ScriptsPage />)} />
          <Route path="/computer" element={signedIn(<ComputerPage />)} />
          <Route path="/profile" element={signedIn(<ProfilePage />)} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </ToastProvider>
    </AuthProvider>
  );
}
