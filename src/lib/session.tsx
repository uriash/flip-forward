import type { Session } from '@supabase/supabase-js';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { supabase } from './supabase';

const Context = createContext<Session | null | undefined>(undefined);

/** undefined while loading, null when signed out. */
export const useSession = () => use(Context);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>();
  useEffect(() => {
    // Fires once with the stored session, then on every change.
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);
  return <Context value={session}>{children}</Context>;
}
