import { Navigate, Route, Routes } from 'react-router';
import { AuthProvider } from './auth/AuthProvider';
import { LoginPage } from './auth/LoginPage';
import { RequireAuth } from './auth/RequireAuth';
import { DataProvider } from './data/DataProvider';

function Placeholder({ title }: { title: string }) {
  return <main><h1>{title}</h1></main>;
}

const signedIn = (el: React.ReactNode) => (
  <RequireAuth>
    <DataProvider>{el}</DataProvider>
  </RequireAuth>
);

export function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/farm" element={signedIn(<Placeholder title="Gold farm" />)} />
        <Route path="/deals" element={signedIn(<Placeholder title="G2G deals" />)} />
        <Route path="/profile" element={signedIn(<Placeholder title="Profile" />)} />
        <Route path="*" element={<Navigate to="/farm" replace />} />
      </Routes>
    </AuthProvider>
  );
}
