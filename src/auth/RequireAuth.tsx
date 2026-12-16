import type { ReactNode } from 'react';
import { Navigate } from 'react-router';
import { useAuth } from './AuthProvider';

export function RequireAuth({ children }: { children: ReactNode }) {
  const { session, me, meError, retryMe, signOut } = useAuth();
  if (session === undefined) return <div className="boot" aria-busy="true">Loading…</div>;
  if (!session) return <Navigate to="/login" replace />;
  if (meError) {
    return (
      <div className="boot" role="alert">
        <p>Couldn't load data.</p>
        <p className="hint">{meError}</p>
        <div className="acts">
          <button className="btn pri" type="button" onClick={retryMe}>Retry</button>
          <button className="btn" type="button" onClick={() => void signOut()}>Sign out</button>
        </div>
      </div>
    );
  }
  if (me === undefined) return <div className="boot" aria-busy="true">Loading…</div>;
  if (!me) {
    return (
      <div className="boot" role="alert">
        <p>This account has no access.</p>
        <p className="hint">Only the three project partners can use this site.</p>
        <button className="btn" type="button" onClick={() => void signOut()}>Sign out</button>
      </div>
    );
  }
  return <>{children}</>;
}
