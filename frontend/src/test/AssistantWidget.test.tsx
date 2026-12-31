import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HomeAssistantWidget } from '../components/home/HomeAssistantWidget';

const mockPost = vi.fn();
let mockUser: { id: string; name: string; role: string } | null = null;
let mockLanguage: 'en' | 'bn' = 'en';

vi.mock('../services/api', () => ({
  api: {
    post: (...args: any[]) => mockPost(...args),
  },
}));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ user: mockUser }),
}));

vi.mock('../contexts/LanguageContext', () => ({
  useLanguage: () => ({ language: mockLanguage, setLanguage: vi.fn(), t: (k: string) => k }),
}));

describe('SystemAssistantWidget (HomeAssistantWidget)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    mockUser = null;
    mockLanguage = 'en';
  });

  it('shows role-aware starter chips for Service Provider vs Customer', () => {
    mockUser = { id: 'pro-1', name: 'Tariqul', role: 'SERVICE_PROVIDER' };
    const { unmount } = render(
      <MemoryRouter>
        <HomeAssistantWidget />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Open AI Bot/i }));
    expect(screen.getByText('VoltFix Pro AI')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /How much can I withdraw today\?/i })).toBeInTheDocument();
    unmount();

    mockUser = { id: 'cust-1', name: 'Arif', role: 'CUSTOMER' };
    render(
      <MemoryRouter>
        <HomeAssistantWidget />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole('button', { name: /Open AI Bot/i }));
    expect(screen.getByRole('button', { name: /Track my latest booking/i })).toBeInTheDocument();
  });

  it('sends multi-turn history, renders preview cards and action links, and persists in sessionStorage', async () => {
    mockPost.mockResolvedValueOnce({
      data: {
        data: {
          reply: 'For AC & Refrigeration in Mirpur, specialists charge ৳550–৳700/hr.',
          suggestions: ['24/7 Emergency available?'],
          actions: [{ label: 'Browse Mirpur Pros', to: '/search?categoryId=ac-refrigeration&query=Mirpur' }],
          cards: [
            {
              type: 'specialist',
              id: 'pro-99',
              title: 'Mirpur AC Pro',
              subtitle: 'AC & Refrigeration · Mirpur, Dhaka',
              meta: '৳550/hr · ★ 4.9 (14)',
              to: '/service-providers/pro-99',
            },
          ],
        },
      },
    });

    const { unmount } = render(
      <MemoryRouter>
        <HomeAssistantWidget />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Open AI Bot/i }));
    const input = screen.getByPlaceholderText('Ask VoltFix AI...');
    fireEvent.change(input, { target: { value: 'AC repair in Mirpur' } });
    fireEvent.submit(input.closest('form')!);

    await waitFor(() => {
      expect(screen.getByText(/specialists charge ৳550–৳700\/hr/i)).toBeInTheDocument();
    });
    expect(screen.getByText('Mirpur AC Pro')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Browse Mirpur Pros/i })).toHaveAttribute(
      'href',
      '/search?categoryId=ac-refrigeration&query=Mirpur'
    );

    // Next turn includes prior conversation in history
    mockPost.mockResolvedValueOnce({
      data: { data: { reply: 'Yes, emergency pros are online.', suggestions: [], actions: [], cards: [] } },
    });
    fireEvent.click(screen.getByRole('button', { name: '24/7 Emergency available?' }));

    await waitFor(() => {
      expect(mockPost).toHaveBeenCalledTimes(2);
    });
    const secondCallPayload = mockPost.mock.calls[1][1];
    expect(secondCallPayload.history).toEqual([
      { role: 'user', text: 'AC repair in Mirpur' },
      { role: 'assistant', text: 'For AC & Refrigeration in Mirpur, specialists charge ৳550–৳700/hr.' },
    ]);

    // Session persistence survives page/route remount
    unmount();
    render(
      <MemoryRouter>
        <HomeAssistantWidget />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole('button', { name: /Open AI Bot/i }));
    expect(screen.getByText('Mirpur AC Pro')).toBeInTheDocument();

    // Reset button clears history cleanly
    fireEvent.click(screen.getByRole('button', { name: /Reset chat/i }));
    expect(screen.queryByText('Mirpur AC Pro')).not.toBeInTheDocument();
  });
});
