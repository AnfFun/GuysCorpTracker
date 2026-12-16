import type { ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { AuthProvider } from './auth/AuthProvider';
import { LoginPage } from './auth/LoginPage';
import { RequireAuth } from './auth/RequireAuth';
import { DataProvider } from './data/DataProvider';
import { FarmPage } from './farm/FarmPage';
import { ProfilePage } from './profile/ProfilePage';
import { Shell } from './shell/Shell';
import { ToastProvider } from './shell/Toast';

function Placeholder({ title }: { title: string }) {
  return <div className="vh"><h1>{title}</h1></div>;
}

const signedIn = (el: ReactNode) => (
  <RequireAuth>
    <DataProvider>
      <Shell>{el}</Shell>
    </DataProvider>
  </RequireAuth>
);

export function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/farm" element={signedIn(<FarmPage />)} />
          <Route path="/deals" element={signedIn(<Placeholder title="G2G deals" />)} />
          <Route path="/profile" element={signedIn(<ProfilePage />)} />
          <Route path="*" element={<Navigate to="/farm" replace />} />
        </Routes>
      </ToastProvider>
    </AuthProvider>
  );
}
