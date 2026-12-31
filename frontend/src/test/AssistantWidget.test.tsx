import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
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

  afterEach(() => {
    vi.useRealTimers();
  });

  it('cycles Welcome to VoltFix then How can I assist you popups in EN and BN and dismisses cleanly', () => {
    vi.useFakeTimers();
    const { rerender } = render(
      <MemoryRouter>
        <HomeAssistantWidget />
      </MemoryRouter>
    );

    expect(screen.queryByTestId('assistant-teaser-bubble')).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(screen.getByTestId('assistant-teaser-bubble')).toHaveTextContent('Welcome to VoltFix!');

    // Live-switch to Bangla during step 1
    mockLanguage = 'bn';
    rerender(
      <MemoryRouter>
        <HomeAssistantWidget />
      </MemoryRouter>
    );
    expect(screen.getByTestId('assistant-teaser-bubble')).toHaveTextContent('VoltFix-এ স্বাগতম!');

    // Fades away after 3.5s
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.queryByTestId('assistant-teaser-bubble')).not.toBeInTheDocument();

    // Shows second prompt at 4.2s in Bangla and English
    act(() => {
      vi.advanceTimersByTime(700);
    });
    expect(screen.getByTestId('assistant-teaser-bubble')).toHaveTextContent('আমি আপনাকে কীভাবে সাহায্য করতে পারি?');

    mockLanguage = 'en';
    rerender(
      <MemoryRouter>
        <HomeAssistantWidget />
      </MemoryRouter>
    );
    expect(screen.getByTestId('assistant-teaser-bubble')).toHaveTextContent('How can I assist you?');

    // Disappears automatically at 8.2s
    act(() => {
      vi.advanceTimersByTime(4100);
    });
    expect(screen.queryByTestId('assistant-teaser-bubble')).not.toBeInTheDocument();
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

  it('moves chatbot position smoothly on pointer drag without accidentally opening chat', () => {
    Object.defineProperty(window, 'innerWidth', { value: 1200, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true });

    render(
      <MemoryRouter>
        <HomeAssistantWidget />
      </MemoryRouter>
    );

    const root = screen.getByTestId('assistant-widget-root');
    vi.spyOn(root, 'getBoundingClientRect').mockReturnValue({
      left: 1120,
      right: 1176,
      top: 716,
      bottom: 780,
      width: 56,
      height: 64,
      x: 1120,
      y: 716,
      toJSON: () => {},
    } as DOMRect);

    const launcher = screen.getByRole('button', { name: /Open AI Bot/i });
    fireEvent.mouseDown(launcher, { clientX: 1140, clientY: 740, button: 0 });
    fireEvent.mouseMove(window, { clientX: 940, clientY: 540 });
    fireEvent.mouseUp(window);
    fireEvent.click(launcher);

    expect(root.style.transform).toBe('translate3d(-200px, -200px, 0)');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('clamps touch dragging on mobile viewports so widget stays above MobileBottomBar', () => {
    Object.defineProperty(window, 'innerWidth', { value: 375, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 667, configurable: true });

    render(
      <MemoryRouter>
        <HomeAssistantWidget />
      </MemoryRouter>
    );

    const root = screen.getByTestId('assistant-widget-root');
    vi.spyOn(root, 'getBoundingClientRect').mockReturnValue({
      left: 299,
      right: 363,
      top: 511,
      bottom: 583,
      width: 64,
      height: 72,
      x: 299,
      y: 511,
      toJSON: () => {},
    } as DOMRect);

    const launcher = screen.getByRole('button', { name: /Open AI Bot/i });
    fireEvent.touchStart(launcher, { touches: [{ clientX: 330, clientY: 545 }] });
    // Attempt dragging way off bottom-left beyond mobile bounds
    fireEvent.touchMove(window, { touches: [{ clientX: -100, clientY: 900 }] });
    fireEvent.touchEnd(window);

    // Clamped inside [left>=8, bottom<=667-76] -> x = 8 - 299 = -291, y = 591 - 583 = 8
    expect(root.style.transform).toBe('translate3d(-291px, 8px, 0)');
  });
});
