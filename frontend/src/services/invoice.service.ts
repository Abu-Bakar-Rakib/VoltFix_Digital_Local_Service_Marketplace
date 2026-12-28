import { api } from './api';
import { ApiResponse, Invoice, Payment } from '../types';

export const invoiceService = {
  async createInvoice(bookingId: string, data: any): Promise<Invoice> {
    const res = await api.post<ApiResponse<Invoice>>(`/invoices/${bookingId}`, data);
    return res.data.data;
  },

  async getInvoiceByBooking(bookingId: string): Promise<Invoice> {
    const res = await api.get<ApiResponse<Invoice>>(`/invoices/${bookingId}`);
    return res.data.data;
  },

  async approveInvoice(invoiceId: string): Promise<Invoice> {
    const res = await api.patch<ApiResponse<Invoice>>(`/invoices/${invoiceId}/approve`);
    return res.data.data;
  },

  async processPayment(data: {
    bookingId: string;
    invoiceId?: string;
    amount: number;
    method: string;
    provider?: string;
    accountNumber?: string;
    transactionId?: string;
    cardBrand?: string;
    cardLast4?: string;
    cardHolder?: string;
    notes?: string;
    idempotencyKey?: string;
  }): Promise<{ payment: Payment; invoice: Invoice; receipt: any }> {
    const res = await api.post<ApiResponse<any>>('/payments/', data);
    return res.data.data;
  },

  async acknowledgePayment(paymentId: string): Promise<Payment> {
    const res = await api.post<ApiResponse<Payment>>(`/payments/${paymentId}/acknowledge`);
    window.dispatchEvent(new Event('voltfix_refresh_notifications'));
    return res.data.data;
  },

  async initSslCommerzPayment(
    bookingId: string
  ): Promise<{ gatewayUrl: string; tranId: string; mode: string }> {
    const res = await api.post<ApiResponse<{ gatewayUrl: string; tranId: string; mode: string }>>(
      '/payments/sslcommerz/init',
      { bookingId }
    );
    return res.data.data;
  },

  async getEarnings(): Promise<any> {
    const res = await api.get<ApiResponse<any>>('/payments/earnings');
    window.dispatchEvent(new Event('voltfix_refresh_notifications'));
    return res.data.data;
  },

  async payCommissionDue(payload: {
    ledgerId?: string;
    amount?: number;
    method?: 'WALLET_BALANCE' | 'BKASH_SANDBOX' | 'NAGAD_SANDBOX' | 'ROCKET_SANDBOX' | 'CARD_SANDBOX' | 'SSLCOMMERZ_SANDBOX';
    mobileAccount?: string;
    cardBrand?: string;
    cardLast4?: string;
  }): Promise<any> {
    const res = await api.post<ApiResponse<any>>('/payments/commission-due/pay', payload);
    window.dispatchEvent(new Event('voltfix_refresh_notifications'));
    return res.data.data;
  },

  async withdrawBalance(payload: {
    amount?: number;
    method: 'BKASH' | 'NAGAD' | 'ROCKET';
    mobileAccount: string;
    autoNetDue?: boolean;
  }): Promise<any> {
    const res = await api.post<ApiResponse<any>>('/payments/withdraw', payload);
    window.dispatchEvent(new Event('voltfix_refresh_notifications'));
    return res.data.data;
  },

  async getWithdrawals(): Promise<any> {
    const res = await api.get<ApiResponse<any>>('/payments/withdrawals');
    return res.data.data;
  },
};
