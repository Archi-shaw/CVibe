import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { UserContext } from './userContext';
import axiosInstance, { setUnauthorizedHandler } from '../components/utils/axiosInstance';
import { API_PATHS } from '../components/utils/apiPaths';

// Session state. The session itself lives in an HttpOnly cookie; nothing sensitive is stored in
// localStorage.
const UserProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [aiStatus, setAiStatus] = useState(null);

  const fetchUser = useCallback(async () => {
    try {
      const res = await axiosInstance.get(API_PATHS.AUTH.SESSION);
      setUser(res.data.data.user);
      return res.data.data.user;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUser();
    setUnauthorizedHandler(() => setUser(null));
  }, [fetchUser]);

  useEffect(() => {
    if (!user) return;
    axiosInstance.get(API_PATHS.AI.STATUS).then((r) => setAiStatus(r.data.data)).catch(() => setAiStatus({ configured: false }));
  }, [user]);

  const updateuser = useCallback((u) => { setUser(u); setLoading(false); }, []);

  const clearUser = useCallback(async () => {
    try { await axiosInstance.post(API_PATHS.AUTH.LOGOUT); } catch { /* already logged out */ }
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, loading, updateuser, clearUser, fetchUser, aiStatus, aiConfigured: Boolean(aiStatus?.configured) }), [user, loading, updateuser, clearUser, fetchUser, aiStatus]);
  return <UserContext.Provider value={value}>{children}</UserContext.Provider>;
};

export default UserProvider;
