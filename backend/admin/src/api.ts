import axios from 'axios';

export const LOGIN_URL = '/admin/auth/login';

const api = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
});

// Attach JWT token to every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('admin_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Handle 401 errors: the session is no longer valid. Not for the login itself,
// where a 401 is a wrong password and reloading would wipe the error message.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && error.config?.url !== LOGIN_URL) {
      localStorage.removeItem('admin_token');
      window.location.href = '/admin/';
    }
    return Promise.reject(error);
  }
);

export default api;
