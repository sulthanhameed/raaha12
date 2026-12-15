import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase, errorMessage } from './client';
import { loadMenu } from './api';

const AuthContext = createContext<{ user: User | null; ready: boolean; recovery:boolean; finishRecovery:()=>void }>({ user: null, ready: false, recovery:false, finishRecovery:()=>{} });
export const useAuth = () => useContext(AuthContext);
export function BackendProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [recovery,setRecovery]=useState(false);
  const [ready, setReady] = useState(!supabase);
  const [menuReady, setMenuReady] = useState(!supabase);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!supabase) return;
    let live = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (live) { setUser(session?.user || null); setReady(true); if(event==='PASSWORD_RECOVERY')setRecovery(true); if(event==='SIGNED_OUT')setRecovery(false); }
    });
    supabase.auth.getSession().then(({ data, error }) => {
      if (!live) return;
      if (error) setError(error.message);
      setUser(data.session?.user || null); setReady(true);
    });
    loadMenu().then(() => { if (live) setMenuReady(true); }).catch(e => { if (live) setError(errorMessage(e)); });
    return () => { live = false; subscription.unsubscribe(); };
  }, []);
  if (error) return <main className="backend-panel"><h1>Unable to connect</h1><p role="alert">{error}</p><button onClick={() => location.reload()}>Retry</button></main>;
  if (!menuReady || !ready) return <main className="backend-panel" role="status">Loading Raaha…</main>;
  return <AuthContext.Provider value={{ user, ready, recovery, finishRecovery:()=>setRecovery(false) }}>
    {!supabase && <div className="backend-preview" role="status">Preview mode — Supabase is not configured. Online accounts, orders and reservations are unavailable.</div>}
    {children}
  </AuthContext.Provider>;
}
