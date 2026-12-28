import { api } from './api';
import { ApiResponse, Booking, Quote } from '../types';

export const bookingService = {
  async createDirectBooking(data: any): Promise<Booking> {
    const res = await api.post<ApiResponse<Booking>>('/bookings/direct', data);
    window.dispatchEvent(new Event('voltfix_refresh_notifications'));
    return res.data.data;
  },

  async uploadBookingPhotos(bookingId: string, files: File[]): Promise<Array<{ id: string; photoUrl: string }>> {
    if (!files || files.length === 0) return [];
    const formData = new FormData();
    files.slice(0, 3).forEach((f) => formData.append('photos', f));
    const res = await api.post<ApiResponse<Array<{ id: string; photoUrl: string }>>>(
      `/bookings/${bookingId}/photos`,
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } }
    );
    return res.data.data || [];
  },

  async createOpenRequest(data: any): Promise<Booking> {
    const res = await api.post<ApiResponse<Booking>>('/bookings/open-request', data);
    return res.data.data;
  },

  async getMyBookings(): Promise<Booking[]> {
    const res = await api.get<ApiResponse<Booking[]>>('/bookings/my');
    return res.data.data;
  },

  async getOpenRequests(): Promise<Booking[]> {
    const res = await api.get<ApiResponse<Booking[]>>('/bookings/open-requests');
    return res.data.data;
  },

  async getBookingById(id: string): Promise<Booking> {
    const res = await api.get<ApiResponse<Booking>>(`/bookings/${id}`);
    return res.data.data;
  },

  async updateStatus(id: string, status: string, reason?: string, otp?: string): Promise<Booking> {
    const res = await api.patch<ApiResponse<Booking>>(`/bookings/${id}/status`, {
      status,
      reason,
      ...(otp ? { otp } : {}),
    });
    window.dispatchEvent(new Event('voltfix_refresh_notifications'));
    return res.data.data;
  },

  async cancelBooking(id: string, reason: string): Promise<Booking> {
    const res = await api.post<ApiResponse<Booking>>(`/bookings/${id}/cancel`, { reason });
    return res.data.data;
  },

  async submitQuote(bookingId: string, data: any): Promise<Quote> {
    const res = await api.post<ApiResponse<Quote>>(`/quotes/${bookingId}`, data);
    window.dispatchEvent(new Event('voltfix_refresh_notifications'));
    return res.data.data;
  },

  async updateQuote(bookingId: string, quoteId: string, data: any): Promise<Quote> {
    const res = await api.patch<ApiResponse<Quote>>(`/quotes/${bookingId}/${quoteId}`, data);
    return res.data.data;
  },

  async withdrawQuote(bookingId: string, quoteId: string): Promise<void> {
    await api.delete(`/quotes/${bookingId}/${quoteId}`);
  },

  async acceptQuote(bookingId: string, quoteId: string): Promise<Booking> {
    const res = await api.post<ApiResponse<Booking>>(`/quotes/${bookingId}/accept/${quoteId}`);
    window.dispatchEvent(new Event('voltfix_refresh_notifications'));
    return res.data.data;
  },

  async createDispute(
    bookingId: string,
    reason: string,
    description: string,
    evidenceFiles: File[] = []
  ): Promise<any> {
    const formData = new FormData();
    formData.append('bookingId', bookingId);
    formData.append('reason', reason);
    formData.append('description', description);
    evidenceFiles.forEach((file) => formData.append('evidence', file));
    const res = await api.post<ApiResponse<any>>('/reviews/disputes', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data.data;
  },
};
