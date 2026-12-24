import { api } from './api';
import { ApiResponse, User } from '../types';

export const authService = {
  async register(data: FormData | any): Promise<{ user: User; accessToken: string }> {
    const headers = data instanceof FormData ? { 'Content-Type': 'multipart/form-data' } : undefined;
    const res = await api.post<ApiResponse<{ user: User; accessToken: string }>>('/auth/register', data, { headers });
    return res.data.data;
  },

  async login(data: { email: string; password: string; nidNumber?: string }): Promise<{ user: User; accessToken: string }> {
    const res = await api.post<ApiResponse<{ user: User; accessToken: string }>>('/auth/login', data);
    return res.data.data;
  },

  async logout(role?: string): Promise<void> {
    await api.post('/auth/logout', role ? { role } : {});
  },

  async getMe(): Promise<User> {
    const res = await api.get<ApiResponse<User>>('/auth/me');
    return res.data.data;
  },

  async updateMe(data: { name?: string; phone?: string }): Promise<User> {
    const res = await api.patch<ApiResponse<User>>('/auth/me', data);
    return res.data.data;
  },

  async updateMyAvatar(formDataOrUrl: FormData | { avatarUrl: string }): Promise<User> {
    const headers = formDataOrUrl instanceof FormData ? { 'Content-Type': 'multipart/form-data' } : {};
    const res = await api.post<ApiResponse<User>>('/auth/me/avatar', formDataOrUrl, { headers });
    return res.data.data;
  },

  async deleteMyAvatar(): Promise<User> {
    const res = await api.delete<ApiResponse<User>>('/auth/me/avatar');
    return res.data.data;
  },

  async forgotPassword(email: string): Promise<void> {
    await api.post('/auth/forgot-password', { email });
  },

  async resetPassword(token: string, newPassword: string): Promise<void> {
    await api.post('/auth/reset-password', { token, newPassword });
  },

  async verifyEmail(token: string): Promise<void> {
    await api.get(`/auth/verify-email?token=${token}`);
  },
};
