import { api } from './api';
import { ApiResponse, BookedSlot, ElectricianProfile, Category, Service } from '../types';

export const serviceProviderService = {
  async search(params: any): Promise<{ electricians: ElectricianProfile[]; total: number }> {
    const res = await api.get<ApiResponse<ElectricianProfile[]>>('/search', { params });
    return {
      electricians: res.data.data,
      total: res.data.meta?.total ?? res.data.data.length,
    };
  },

  async getCategories(): Promise<Category[]> {
    const res = await api.get<ApiResponse<Category[]>>('/service-providers/categories');
    return res.data.data;
  },

  async getProfile(id: string): Promise<ElectricianProfile> {
    const res = await api.get<ApiResponse<ElectricianProfile>>(`/service-providers/${id}`);
    return res.data.data;
  },

  async getBookedSlots(id: string): Promise<BookedSlot[]> {
    const res = await api.get<ApiResponse<BookedSlot[]>>(`/service-providers/${id}/booked-slots`);
    return res.data.data;
  },

  async getMyProfile(): Promise<ElectricianProfile> {
    const res = await api.get<ApiResponse<ElectricianProfile>>('/service-providers/me/profile');
    return res.data.data;
  },

  async updateProfile(data: Partial<ElectricianProfile>): Promise<ElectricianProfile> {
    const res = await api.patch<ApiResponse<ElectricianProfile>>('/service-providers/me/profile', data);
    return res.data.data;
  },

  async toggleOnline(isOnline: boolean): Promise<ElectricianProfile> {
    const res = await api.post<ApiResponse<ElectricianProfile>>('/service-providers/me/toggle-online', { isOnline });
    return res.data.data;
  },

  async addService(data: Partial<Service>): Promise<Service> {
    const res = await api.post<ApiResponse<Service>>('/service-providers/me/services', data);
    return res.data.data;
  },

  async updateService(id: string, data: Partial<Service>): Promise<Service> {
    const res = await api.patch<ApiResponse<Service>>(`/service-providers/me/services/${id}`, data);
    return res.data.data;
  },

  async deleteService(id: string): Promise<void> {
    await api.delete(`/service-providers/me/services/${id}`);
  },

  async setAvailability(slots: any[]): Promise<any> {
    const res = await api.post('/service-providers/me/availability', { slots });
    return res.data.data;
  },

  async addTimeOff(data: { startDate: string; endDate: string; reason?: string }): Promise<any> {
    const res = await api.post('/service-providers/me/time-off', data);
    return res.data.data;
  },

  async uploadDocument(formData: FormData): Promise<any> {
    const res = await api.post('/service-providers/me/documents', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data.data;
  },

  async getFavorites(): Promise<ElectricianProfile[]> {
    const res = await api.get<ApiResponse<ElectricianProfile[]>>('/service-providers/favorites');
    return res.data.data;
  },

  async addFavorite(id: string): Promise<{ isFavorite: boolean }> {
    const res = await api.post<ApiResponse<{ isFavorite: boolean }>>(`/service-providers/${id}/favorite`);
    return res.data.data;
  },

  async removeFavorite(id: string): Promise<{ isFavorite: boolean }> {
    const res = await api.delete<ApiResponse<{ isFavorite: boolean }>>(`/service-providers/${id}/favorite`);
    return res.data.data;
  },
};

export const electricianService = serviceProviderService;
