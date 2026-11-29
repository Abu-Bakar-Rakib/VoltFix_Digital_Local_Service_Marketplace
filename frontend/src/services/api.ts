import axios from 'axios';

export const API_BASE_URL = (import.meta as any).env?.VITE_API_URL || '/api';

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true, // Enables sending and receiving cookies
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor: attach access token ONLY from active sessionStorage
api.interceptors.request.use(
  (config) => {
    const token = sessionStorage.getItem('voltfix_token');
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor: handle 401s by clearing session (NO silent auto-refresh that revives sessions without click)
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      sessionStorage.removeItem('voltfix_token');
      sessionStorage.removeItem('voltfix_user');
      localStorage.removeItem('voltfix_token');
      localStorage.removeItem('voltfix_user');
      window.dispatchEvent(new Event('voltfix_auth_logout'));
    }
    return Promise.reject(error);
  }
);
