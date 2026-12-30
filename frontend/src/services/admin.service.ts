import { api } from './api';
import { ApiResponse, User, ElectricianProfile } from '../types';

export interface SystemSettingsData {
  commissionPercentage: number;
  minOnlineWithdraw: number;
  dailyMaxOnlineWithdraw: number;
  blockMultiplePendingWithdrawals: boolean;
  commissionDueLimit: number;
  dueGraceHours: number;
  updatedAt?: string | null;
  updatedByName?: string | null;
}

export const adminService = {
  async getAnalytics(params?: { view?: 'all' | 'day' | 'month' | 'year'; year?: number; month?: number }): Promise<any> {
    const res = await api.get<ApiResponse<any>>('/admin/analytics', { params });
    return res.data.data;
  },

  async getUsers(params: any): Promise<{ users: User[]; total: number }> {
    const res = await api.get<ApiResponse<User[]>>('/admin/users', { params });
    return {
      users: res.data.data,
      total: res.data.meta?.total || res.data.data.length,
    };
  },

  async toggleUserStatus(id: string, isActive: boolean): Promise<User> {
    const res = await api.patch<ApiResponse<User>>(`/admin/users/${id}/status`, { isActive });
    return res.data.data;
  },

  async getVerificationQueue(status?: string): Promise<ElectricianProfile[]> {
    const res = await api.get<ApiResponse<ElectricianProfile[]>>('/admin/verifications', {
      params: { status },
    });
    return res.data.data;
  },

  async reviewVerification(
    profileId: string,
    status: 'APPROVED' | 'REJECTED',
    rejectionReason?: string
  ): Promise<ElectricianProfile> {
    const res = await api.post<ApiResponse<ElectricianProfile>>(`/admin/verifications/${profileId}`, {
      status,
      rejectionReason,
    });
    return res.data.data;
  },

  async getDisputes(status?: string): Promise<any[]> {
    const res = await api.get<ApiResponse<any[]>>('/admin/disputes', { params: { status } });
    return res.data.data;
  },

  async resolveDispute(id: string, resolution: string, status: 'RESOLVED' | 'REJECTED'): Promise<any> {
    const res = await api.post<ApiResponse<any>>(`/admin/disputes/${id}/resolve`, {
      resolution,
      status,
    });
    return res.data.data;
  },

  async getAuditLogs(page = 1, limit = 50): Promise<{ logs: any[]; total: number }> {
    const res = await api.get<ApiResponse<any[]>>('/admin/audit-logs', { params: { page, limit } });
    return {
      logs: res.data.data,
      total: res.data.meta?.total || res.data.data.length,
    };
  },

  async updateAvatar(formDataOrUrl: FormData | { avatarUrl: string }): Promise<User> {
    const headers = formDataOrUrl instanceof FormData ? { 'Content-Type': 'multipart/form-data' } : {};
    const res = await api.post<ApiResponse<User>>('/admin/avatar', formDataOrUrl, { headers });
    return res.data.data;
  },

  async getCategories(): Promise<any[]> {
    const res = await api.get<ApiResponse<any[]>>('/admin/categories');
    return res.data.data;
  },

  async createCategory(data: { name: string; description?: string }): Promise<any> {
    const res = await api.post<ApiResponse<any>>('/admin/categories', data);
    return res.data.data;
  },

  async toggleCategory(id: string, isActive: boolean): Promise<any> {
    const res = await api.patch<ApiResponse<any>>(`/admin/categories/${id}`, { isActive });
    return res.data.data;
  },

  async getCommissions(): Promise<{
    commissionDueLimit?: number;
    commissionDueSuspendLimit?: number;
    commissionDueWarnLimit?: number;
    dueGraceHours?: number;
    onlineCommission?: number;
    cashPaidCommission?: number;
    summary: {
      totalCommissionEarned: number;
      deductedCommission?: number;
      paidCommission?: number;
      commissionThisMonth: number;
      commissionDueCash: number;
      commissionReversed: number;
      commissionWaived?: number;
      suspendedProvidersCount?: number;
      pendingCashCount?: number;
      totalCount: number;
    };
    pendingCashPayments?: Array<{
      id: string;
      bookingId: string;
      bookingNumber: string;
      customerName: string;
      providerName: string;
      amount: number;
      method: string;
      transactionId?: string;
      createdAt?: string;
      waitingMinutes: number;
    }>;
    providerDueSummary?: Array<{
      profileId: string;
      userId: string;
      providerName: string;
      providerEmail?: string;
      providerPhone?: string;
      city?: string;
      dueAmount: number;
      dueRowCount: number;
      dueGraceDeadline?: string | null;
      isSuspended: boolean;
      suspendedAt?: string | null;
      suspendedReason?: string | null;
    }>;
    suspendedProviders?: Array<{
      profileId: string;
      userId: string;
      providerName: string;
      providerEmail?: string;
      providerPhone?: string;
      city?: string;
      dueAmount: number;
      dueRowCount: number;
      dueGraceDeadline?: string | null;
      isSuspended: boolean;
      suspendedAt?: string | null;
      suspendedReason?: string | null;
    }>;
    records: any[];
  }> {
    const res = await api.get<ApiResponse<any>>('/admin/commissions');
    return res.data.data;
  },

  async markCommissionPaid(id: string, reason?: string): Promise<any> {
    const res = await api.post<ApiResponse<any>>(`/admin/commissions/${id}/mark-paid`, reason ? { reason } : {});
    return res.data.data;
  },

  async waiveCommission(id: string, reason: string): Promise<any> {
    const res = await api.post<ApiResponse<any>>(`/admin/commissions/${id}/waive`, { reason });
    return res.data.data;
  },

  async markProviderDuePaid(profileId: string, reason?: string): Promise<any> {
    const res = await api.post<ApiResponse<any>>(`/admin/providers/${profileId}/mark-paid`, reason ? { reason } : {});
    return res.data.data;
  },

  async waiveProviderDue(profileId: string, reason: string): Promise<any> {
    const res = await api.post<ApiResponse<any>>(`/admin/providers/${profileId}/waive-due`, { reason });
    return res.data.data;
  },

  async getBookings(params?: { status?: string; search?: string; area?: string; date?: string }): Promise<{
    bookings: any[];
    availableProviders: Array<{ id: string; name: string; city: string; hourlyRate: number; isOnline: boolean }>;
  }> {
    const res = await api.get<ApiResponse<any>>('/admin/bookings', { params });
    return res.data.data;
  },

  async reassignBooking(bookingId: string, electricianId: string): Promise<any> {
    const res = await api.post<ApiResponse<any>>(`/admin/bookings/${bookingId}/reassign`, { electricianId });
    return res.data.data;
  },

  async cancelBooking(bookingId: string, reason: string): Promise<any> {
    const res = await api.post<ApiResponse<any>>(`/admin/bookings/${bookingId}/cancel`, { reason });
    return res.data.data;
  },

  async getWithdrawals(): Promise<{ threshold: number; withdrawals: any[] }> {
    const res = await api.get<ApiResponse<any>>('/admin/withdrawals');
    return res.data.data;
  },

  async reviewWithdrawal(
    id: string,
    action: 'APPROVE' | 'REJECT',
    reasonOrNote?: string,
    payoutTransactionId?: string
  ): Promise<any> {
    const res = await api.post<ApiResponse<any>>(`/admin/withdrawals/${id}/review`, {
      action,
      reason: reasonOrNote,
      payoutTransactionId,
    });
    return res.data.data;
  },

  async getSystemSettings(): Promise<SystemSettingsData> {
    const res = await api.get<ApiResponse<SystemSettingsData>>('/admin/settings');
    return res.data.data;
  },

  async updateSystemSettings(payload: Partial<SystemSettingsData>): Promise<SystemSettingsData> {
    const res = await api.patch<ApiResponse<SystemSettingsData>>('/admin/settings', payload);
    return res.data.data;
  },
};
