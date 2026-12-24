import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { LanguageProvider } from '../contexts/LanguageContext';
import { ElectricianMap } from '../components/maps/ElectricianMap';
import { ElectricianProfile } from '../types';

vi.mock('react-leaflet', () => ({
  MapContainer: ({ children }: { children: React.ReactNode }) => <div data-testid="leaflet-map">{children}</div>,
  TileLayer: () => null,
  Circle: () => null,
  ZoomControl: () => null,
  Marker: ({ children }: { children: React.ReactNode }) => <div data-testid="leaflet-marker">{children}</div>,
  Popup: ({ children }: { children: React.ReactNode }) => <div data-testid="leaflet-popup">{children}</div>,
  useMap: () => ({
    invalidateSize: vi.fn(),
    flyTo: vi.fn(),
    getZoom: () => 13,
    getCenter: () => ({ lat: 23.8103, lng: 90.4125 }),
  }),
  useMapEvents: () => ({}),
}));

const PROS: ElectricianProfile[] = [
  {
    id: 'pro-reviewed',
    userId: 'u1',
    user: { id: 'u1', name: 'Tariqul Islam', email: '', role: 'SERVICE_PROVIDER', isVerified: true, isActive: true, createdAt: '' },
    experienceYears: 12,
    skills: ['Wiring'],
    serviceRadiusKm: 25,
    city: 'Dhaka',
    addressText: 'Gulshan 1, Dhaka',
    isOnline: true,
    verificationStatus: 'APPROVED',
    hourlyRate: 450,
    emergencyAvailable: true,
    ratingAverage: 5.0,
    reviewCount: 1,
    distanceKm: 2.0,
  },
  {
    id: 'pro-new',
    userId: 'u2',
    user: { id: 'u2', name: 'Lamim Hasan', email: '', role: 'SERVICE_PROVIDER', isVerified: true, isActive: true, createdAt: '' },
    experienceYears: 5,
    skills: ['AC'],
    serviceRadiusKm: 20,
    city: 'Dhaka',
    addressText: 'Banani, Dhaka',
    isOnline: true,
    verificationStatus: 'APPROVED',
    hourlyRate: 500,
    emergencyAvailable: true,
    ratingAverage: 0.0,
    reviewCount: 0,
    distanceKm: 0.2,
  },
];

describe('ElectricianMap Pin Popups', () => {
  beforeEach(() => {
    localStorage.setItem('voltfix_language', 'en');
  });

  it('displays New badge for 0-review specialists and <1 km distance instead of 0.0', () => {
    render(
      <LanguageProvider>
        <MemoryRouter>
          <ElectricianMap center={[23.8103, 90.4125]} radiusKm={25} electricians={PROS} />
        </MemoryRouter>
      </LanguageProvider>
    );

    expect(screen.getByText('5.0')).toBeInTheDocument();
    expect(screen.getByText('(1)')).toBeInTheDocument();
    expect(screen.getByText('New')).toBeInTheDocument();
    expect(screen.queryByText('0.0')).not.toBeInTheDocument();
    expect(screen.getByText(/<1 km/)).toBeInTheDocument();
    expect(screen.getByText(/2\.0 km/)).toBeInTheDocument();
  });
});
