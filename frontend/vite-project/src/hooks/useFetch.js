import { useCallback, useEffect, useRef, useState } from 'react';
import axiosInstance from '../components/utils/axiosInstance';
import { getErrorMessage } from '../components/utils/helper';

// GET a URL and expose { data, meta, loading, error, reload, setData }. Pass null to skip.
export default function useFetch(url, { initial = null } = {}) {
  const [state, setState] = useState({ data: initial, meta: null, loading: Boolean(url), error: null });
  const reqId = useRef(0);

  const load = useCallback(async () => {
    if (!url) return;
    const id = ++reqId.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const res = await axiosInstance.get(url);
      if (id === reqId.current) setState({ data: res.data.data, meta: res.data.meta || null, loading: false, error: null });
    } catch (err) {
      if (id === reqId.current) setState((s) => ({ ...s, loading: false, error: getErrorMessage(err) }));
    }
  }, [url]);

  useEffect(() => { load(); }, [load]);

  const setData = useCallback((updater) => setState((s) => ({ ...s, data: typeof updater === 'function' ? updater(s.data) : updater })), []);
  return { ...state, reload: load, setData };
}
