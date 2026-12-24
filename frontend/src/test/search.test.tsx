import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { LanguageProvider } from '../contexts/LanguageContext';
import { AuthProvider } from '../contexts/AuthContext';
import { SearchPage } from '../pages/SearchPage';
import { HomePage } from '../pages/HomePage';
import { getLocalizedCategoryName } from '../utils/categoryLabel';
import { getPublicAreaCoords } from '../utils/publicAreaCoords';
import { electricianService } from '../services/electrician.service';
import { Category, ElectricianProfile } from '../types';

vi.mock('../services/electrician.service', () => ({
  electricianService: {
    getCategories: vi.fn(),
    search: vi.fn(),
    getProfile: vi.fn(),
    getFavorites: vi.fn(),
  },
}));

vi.mock('../components/maps/ElectricianMap', () => ({
  ElectricianMap: ({
    electricians,
    center,
    radiusKm,
  }: {
    electricians: ElectricianProfile[];
    center: [number, number];
    radiusKm: number;
  }) => (
    <div data-testid="mock-electrician-map" data-center={center.join(',')} data-radius={radiusKm}>
      Map pins: {electricians.length}
      {electricians.map((e) => (
        <span key={e.id} data-testid={`map-pin-${e.id}`}>
          {e.user?.name}
        </span>
      ))}
    </div>
  ),
}));

vi.mock('../components/home/HeroDispatchIllustration', () => ({
  HeroDispatchIllustration: () => <div data-testid="hero-dispatch" />,
}));

vi.mock('../components/home/HomeAssistantWidget', () => ({
  HomeAssistantWidget: () => <div data-testid="home-assistant" />,
}));

const CATEGORIES_17: Category[] = [
  { id: 'c1', name: '24/7 Emergency Repairs', slug: 'emergency-repairs', isActive: true },
  { id: 'c2', name: 'AC & Refrigeration (HVAC)', slug: 'ac-refrigeration', isActive: true },
  { id: 'c3', name: 'Appliance & HVAC Circuits', slug: 'appliance-hvac-circuits', isActive: true },
  { id: 'c4', name: 'Carpentry & Woodwork', slug: 'carpentry-woodwork', isActive: true },
  { id: 'c5', name: 'Commercial & 3-Phase', slug: 'commercial-industrial', isActive: true },
  { id: 'c6', name: 'EV Charger Installation', slug: 'ev-charger-installation', isActive: true },
  { id: 'c7', name: 'Electrical Services & Wiring', slug: 'electrical-services', isActive: true },
  { id: 'c8', name: 'Handyman & General Fixes', slug: 'handyman-repairs', isActive: true },
  { id: 'c9', name: 'Home Appliance Repair', slug: 'appliance-repair', isActive: true },
  { id: 'c10', name: 'House Deep Cleaning', slug: 'house-cleaning', isActive: true },
  { id: 'c11', name: 'Lighting & Ceiling Fans', slug: 'lighting-ceiling-fans', isActive: true },
  { id: 'c12', name: 'Painting & Wall Care', slug: 'painting-wall-care', isActive: true },
  { id: 'c13', name: 'Panel & Breaker Upgrades', slug: 'panel-breaker-upgrades', isActive: true },
  { id: 'c14', name: 'Pest Control Services', slug: 'pest-control', isActive: true },
  { id: 'c15', name: 'Plumbing & Sanitary', slug: 'plumbing-sanitary', isActive: true },
  { id: 'c16', name: 'Residential Wiring', slug: 'residential-wiring', isActive: true },
  { id: 'c17', name: 'Solar & Inverter Setup', slug: 'solar-inverter-setup', isActive: true },
];

const SAMPLE_PROS: ElectricianProfile[] = [
  {
    id: 'pro-tariqul',
    userId: 'u1',
    user: { id: 'u1', name: 'Tariqul Islam', email: '', role: 'SERVICE_PROVIDER', isVerified: true, isActive: true, createdAt: '' },
    bio: 'Master Electrician',
    experienceYears: 12,
    skills: ['House Wiring', 'Circuit Breakers'],
    serviceRadiusKm: 25,
    latitude: 0,
    longitude: 0,
    city: 'Dhaka',
    addressText: 'Gulshan 1, Dhaka',
    isOnline: true,
    verificationStatus: 'APPROVED',
    hourlyRate: 450,
    emergencyAvailable: true,
    ratingAverage: 5.0,
    reviewCount: 1,
    distanceKm: 2.0,
    services: [
      {
        id: 's1',
        electricianProfileId: 'pro-tariqul',
        categoryId: 'c7',
        category: CATEGORIES_17[6],
        title: 'Circuit Breaker Check',
        pricingType: 'FIXED',
        basePrice: 400,
        estimatedDurationMin: 60,
        isActive: true,
      },
    ],
  },
  {
    id: 'pro-rafiqul',
    userId: 'u2',
    user: { id: 'u2', name: 'Rafiqul Hassan', email: '', role: 'SERVICE_PROVIDER', isVerified: true, isActive: true, createdAt: '' },
    bio: 'Master Plumber',
    experienceYears: 10,
    skills: ['Pipe Leak Repair', 'Sanitary Fittings'],
    serviceRadiusKm: 20,
    latitude: 0,
    longitude: 0,
    city: 'Dhaka',
    addressText: 'Dhanmondi, Dhaka',
    isOnline: false,
    verificationStatus: 'APPROVED',
    hourlyRate: 350,
    emergencyAvailable: true,
    ratingAverage: 0.0,
    reviewCount: 0,
    distanceKm: 0.4,
    services: [
      {
        id: 's2',
        electricianProfileId: 'pro-rafiqul',
        categoryId: 'c15',
        category: CATEGORIES_17[14],
        title: 'Pipe Leak Repair',
        pricingType: 'FIXED',
        basePrice: 350,
        estimatedDurationMin: 90,
        isActive: true,
      },
    ],
  },
];

const renderSearch = (initialEntry = '/search') =>
  render(
    <LanguageProvider>
      <AuthProvider>
        <MemoryRouter initialEntries={[initialEntry]}>
          <Routes>
            <Route path="/search" element={<SearchPage />} />
            <Route path="/service-providers/:id" element={<div>Specialist Detail Route</div>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </LanguageProvider>
  );

describe('Search-Related Functionality', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.setItem('voltfix_language', 'en');
    sessionStorage.clear();
    vi.mocked(electricianService.getCategories).mockResolvedValue(CATEGORIES_17);
    vi.mocked(electricianService.search).mockResolvedValue({
      electricians: SAMPLE_PROS,
      total: SAMPLE_PROS.length,
    });
  });

  it('localizes all 17 service categories cleanly in Bangla without leaving English fallbacks', () => {
    for (const cat of CATEGORIES_17) {
      const bnName = getLocalizedCategoryName(cat, 'bn');
      expect(bnName).toBeTruthy();
      expect(bnName).not.toBe(cat.name);
      expect(getLocalizedCategoryName(cat, 'en')).toBe(cat.name);
    }
  });

  it('computes deterministic public area coordinates when exact coordinates are stripped', () => {
    const exact = getPublicAreaCoords({
      id: 'p1',
      latitude: 23.7925,
      longitude: 90.4078,
      addressText: 'Gulshan 1, Dhaka',
      city: 'Dhaka',
    });
    expect(exact).toEqual([23.7925, 90.4078]);

    const banani = getPublicAreaCoords({
      id: 'p2',
      latitude: 0,
      longitude: 0,
      addressText: 'Banani, Dhaka',
      city: 'Dhaka',
    });
    const bananiAgain = getPublicAreaCoords({
      id: 'p2',
      latitude: 0,
      longitude: 0,
      addressText: 'Banani, Dhaka',
      city: 'Dhaka',
    });
    expect(banani).toEqual(bananiAgain);
    expect(banani[0]).toBeCloseTo(23.7937, 1);
    expect(banani[1]).toBeCloseTo(90.4066, 1);
  });

  it('renders all 17 category pills + All Services, cards, New vs numeric rating, <1 km formatting, and totals', async () => {
    renderSearch('/search');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Tariqul Islam' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Rafiqul Hassan' })).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: 'All Services' })).toBeInTheDocument();
    for (const cat of CATEGORIES_17) {
      const matchingButtons = screen.getAllByRole('button', { name: cat.name });
      expect(matchingButtons.length).toBeGreaterThanOrEqual(1);
    }

    expect(screen.getByText('Found 2 verified specialists within 25km')).toBeInTheDocument();
    expect(screen.getByText('Showing 2 of 2 specialists')).toBeInTheDocument();
    expect(screen.getByText('★ 5.0')).toBeInTheDocument();
    expect(screen.getByText('New')).toBeInTheDocument();
    expect(screen.getByText('(<1 km)')).toBeInTheDocument();
    expect(screen.getByText('(~2.0 km)')).toBeInTheDocument();
  });

  it('triggers search API with category pill, query, radius, sort, and emergency filter changes', async () => {
    renderSearch('/search');
    await waitFor(() => expect(electricianService.search).toHaveBeenCalled());

    fireEvent.click(screen.getByRole('button', { name: 'Plumbing & Sanitary' }));
    await waitFor(() =>
      expect(electricianService.search).toHaveBeenLastCalledWith(
        expect.objectContaining({ categoryId: 'c15' })
      )
    );

    const searchInput = screen.getByRole('textbox');
    fireEvent.change(searchInput, { target: { value: 'AC' } });
    await waitFor(() =>
      expect(electricianService.search).toHaveBeenLastCalledWith(
        expect.objectContaining({ query: 'AC' })
      )
    );

    fireEvent.click(screen.getByRole('button', { name: '24/7 Emergency' }));
    await waitFor(() =>
      expect(electricianService.search).toHaveBeenLastCalledWith(
        expect.objectContaining({ emergencyOnly: true })
      )
    );

    const radiusSelect = screen.getByTitle('Search radius');
    fireEvent.change(radiusSelect, { target: { value: '5' } });
    await waitFor(() =>
      expect(electricianService.search).toHaveBeenLastCalledWith(
        expect.objectContaining({ radius: 5 })
      )
    );

    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[1], { target: { value: 'price_desc' } });
    await waitFor(() =>
      expect(electricianService.search).toHaveBeenLastCalledWith(
        expect.objectContaining({ sort: 'price_desc' })
      )
    );
  });

  it('handles single result text, EmptyState reset button, Full Map view, and logged-out Book Direct auth prompt', async () => {
    vi.mocked(electricianService.search)
      .mockResolvedValueOnce({ electricians: [SAMPLE_PROS[1]], total: 1 })
      .mockResolvedValueOnce({ electricians: [], total: 0 })
      .mockResolvedValue({ electricians: SAMPLE_PROS, total: SAMPLE_PROS.length });

    renderSearch('/search?categoryId=plumbing-sanitary');

    await waitFor(() => {
      expect(screen.getByText('Found 1 verified specialist within 25km')).toBeInTheDocument();
      expect(screen.getByText('Showing 1 of 1 specialists')).toBeInTheDocument();
    });

    // Click Book Direct while logged out -> AuthRequiredModal opens
    fireEvent.click(screen.getByRole('button', { name: 'Book Direct' }));
    expect(screen.getByText(/Sign In Required to Book/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    // Trigger empty results -> Reset Search Filters restores results
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'zzzzmissing' } });
    await waitFor(() => expect(screen.getByText('No Specialists Found')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Reset Search Filters' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Tariqul Islam' })).toBeInTheDocument());

    // Switch to Full Map view
    fireEvent.click(screen.getByTitle('Full Map'));
    expect(screen.getByTestId('mock-electrician-map')).toBeInTheDocument();
    expect(screen.getByText('Map pins: 2')).toBeInTheDocument();
  });

  it('renders localized Bangla pills and labels on SearchPage', async () => {
    localStorage.setItem('voltfix_language', 'bn');
    renderSearch('/search');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'সকল সেবা' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'সোলার ও ইনভার্টার সেটআপ' })).toBeInTheDocument();
    });
    expect(screen.getByText('দেখানো হচ্ছে 2 / 2')).toBeInTheDocument();
  });

  it('navigates from HomePage hero search form with query and selected category', async () => {
    const LocationEcho = () => {
      const loc = useLocation();
      return <div data-testid="nav-result">{`${loc.pathname}${loc.search}`}</div>;
    };

    render(
      <LanguageProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/']}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/search" element={<LocationEcho />} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </LanguageProvider>
    );

    await waitFor(() => expect(electricianService.getCategories).toHaveBeenCalled());

    const heroInput = screen.getByRole('textbox');
    fireEvent.change(heroInput, { target: { value: 'leak' } });
    const categorySelect = screen.getByRole('combobox');
    fireEvent.change(categorySelect, { target: { value: 'c15' } });
    fireEvent.submit(heroInput.closest('form')!);

    await waitFor(() => {
      expect(screen.getByTestId('nav-result').textContent).toBe('/search?query=leak&categoryId=c15');
    });
  });

  it('links HomePage carousel service cards by canonical category slug in English and Bangla', async () => {
    render(
      <LanguageProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/']}>
            <HomePage />
          </MemoryRouter>
        </AuthProvider>
      </LanguageProvider>
    );

    const cleaningLinks = screen.getAllByRole('link', { name: /Deep Home Cleaning/i });
    expect(cleaningLinks[0]).toHaveAttribute('href', '/search?categoryId=house-cleaning');

    const wiringLinks = screen.getAllByRole('link', { name: /Electrical Wiring/i });
    expect(wiringLinks[0]).toHaveAttribute('href', '/search?categoryId=electrical-services');

    cleanup();
    localStorage.setItem('voltfix_language', 'bn');
    render(
      <LanguageProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/']}>
            <HomePage />
          </MemoryRouter>
        </AuthProvider>
      </LanguageProvider>
    );
    const bnPlumbingLinks = screen.getAllByRole('link', { name: /প্লাম্বিং ও স্যানিটারি/i });
    expect(bnPlumbingLinks[0]).toHaveAttribute('href', '/search?categoryId=plumbing-sanitary');
  });

  it('preserves query alongside categoryId from URL and resets List view empty & single-result parity + Load More', async () => {
    vi.mocked(electricianService.search)
      .mockResolvedValueOnce({ electricians: [SAMPLE_PROS[1]], total: 1 })
      .mockResolvedValueOnce({ electricians: [], total: 0 })
      .mockResolvedValueOnce({ electricians: SAMPLE_PROS, total: 3 })
      .mockResolvedValueOnce({
        electricians: [
          {
            ...SAMPLE_PROS[0],
            id: 'pro-3',
            user: { ...SAMPLE_PROS[0].user!, id: 'u3', name: 'Tanvir Ahmed' },
          },
        ],
        total: 3,
      });

    renderSearch('/search?query=leak&categoryId=plumbing-sanitary');

    await waitFor(() =>
      expect(electricianService.search).toHaveBeenCalledWith(
        expect.objectContaining({ query: 'leak', categoryId: 'plumbing-sanitary' })
      )
    );

    // Switch to List View and verify singular label + Showing X of Y parity
    fireEvent.click(screen.getByTitle('List'));
    await waitFor(() => {
      expect(screen.getByText('Found 1 verified specialist within 25km')).toBeInTheDocument();
      expect(screen.getByText('Showing 1 of 1 specialists')).toBeInTheDocument();
    });

    // Empty search in List View must render Reset Search Filters button
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'nomatch999' } });
    await waitFor(() => expect(screen.getByText('No Specialists Found')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Reset Search Filters' }));

    // Pagination Load More loads page 2 and updates Showing X of Y
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Load More Specialists \(2 of 3\)/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Load More Specialists \(2 of 3\)/i }));
    await waitFor(() => {
      expect(screen.getByText('Showing 3 of 3 specialists')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Tanvir Ahmed' })).toBeInTheDocument();
    });
  });
});
