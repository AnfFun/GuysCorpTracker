import { Navigate, Route, Routes } from 'react-router';

function LoginPlaceholder() {
  return (
    <div className="login">
      <div className="lg">
        <h1>Sign in to WoWForever Farm</h1>
      </div>
    </div>
  );
}

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPlaceholder />} />
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}
