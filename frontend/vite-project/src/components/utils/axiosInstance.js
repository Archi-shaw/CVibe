import axios from 'axios';
import { BASE_URL, API_PATHS } from './apiPaths';

// Session auth uses an HttpOnly cookie; the CSRF token is kept in memory and sent on writes.
const axiosInstance = axios.create({
  baseURL: BASE_URL,
  timeout: 120000,
  withCredentials: true,
  headers: { Accept: 'application/json' },
});

let csrfToken = null;
let csrfPromise = null;

export async function ensureCsrf(force = false) {
  if (csrfToken && !force) return csrfToken;
  if (!csrfPromise || force) {
    csrfPromise = axios.get(`${BASE_URL}${API_PATHS.AUTH.CSRF}`, { withCredentials: true })
      .then((r) => { csrfToken = r.data.data.csrfToken; return csrfToken; })
      .finally(() => { csrfPromise = null; });
  }
  return csrfPromise;
}

const SAFE = new Set(['get', 'head', 'options']);

axiosInstance.interceptors.request.use(async (config) => {
  if (!SAFE.has((config.method || 'get').toLowerCase())) {
    config.headers['X-CSRF-Token'] = await ensureCsrf();
  }
  return config;
});

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

axiosInstance.interceptors.response.use(
  (response) => response,
  async (error) => {
    const { response, config } = error;
    if (response?.status === 403 && response.data?.error?.code === 'CSRF_INVALID' && !config._csrfRetried) {
      config._csrfRetried = true;
      config.headers['X-CSRF-Token'] = await ensureCsrf(true);
      return axiosInstance(config);
    }
    if (response?.status === 401 && !config.url.includes('/auth/')) onUnauthorized();
    return Promise.reject(error);
  },
);

export default axiosInstance;
