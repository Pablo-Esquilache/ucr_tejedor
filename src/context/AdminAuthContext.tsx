import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

interface AdminAuthContextValue {
  isAdmin: boolean;
  email: string | null;
  checking: boolean;
  refreshAuth: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthContextValue>({
  isAdmin: false,
  email: null,
  checking: true,
  refreshAuth: async () => {},
  signOut: async () => {},
});

export function AdminAuthProvider({ children }: { children: React.ReactNode }) {
  const [isAdmin, setIsAdmin] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);

  const verifyUser = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      setIsAdmin(false);
      setEmail(null);
      setChecking(false);
      return;
    }

    try {
      const { data } = await supabase.auth.getSession();
      const user = data.session?.user;
      if (!user) {
        setIsAdmin(false);
        setEmail(null);
        setChecking(false);
        return;
      }

      const { data: adminRow } = await supabase
        .from('admin_users')
        .select('role')
        .eq('user_id', user.id)
        .maybeSingle();

      if (adminRow) {
        setIsAdmin(true);
        setEmail(user.email ?? null);
      } else {
        setIsAdmin(false);
        setEmail(null);
      }
    } catch {
      setIsAdmin(false);
      setEmail(null);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void verifyUser();
    if (!supabase) return;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      void verifyUser();
    });
    return () => subscription.unsubscribe();
  }, [verifyUser]);

  const signOut = useCallback(async () => {
    if (supabase) await supabase.auth.signOut();
    setIsAdmin(false);
    setEmail(null);
  }, []);

  return (
    <AdminAuthContext.Provider
      value={{ isAdmin, email, checking, refreshAuth: verifyUser, signOut }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  return useContext(AdminAuthContext);
}
