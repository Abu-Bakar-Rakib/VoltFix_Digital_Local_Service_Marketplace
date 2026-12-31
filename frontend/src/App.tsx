import React, { Suspense, lazy } from 'react';
import { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation, useParams } from 'react-router-dom';

function ScrollToTop() {
  const { pathname, search } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname, search]);
  return null;
}

function LegacyProviderDashboardRedirect() {
  const { search } = useLocation();
  return <Navigate to={`/service-provider/dashboard${search}`} replace />;
}

function LegacyProviderProfileRedirect() {
  const { id } = useParams<{ id: string }>();
  const { search } = useLocation();
  return <Navigate to={`/service-providers/${id}${search}`} replace />;
}
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { SocketProvider } from './contexts/SocketContext';
import { ChatProvider, useChat } from './contexts/ChatContext';
import { LanguageProvider } from './contexts/LanguageContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { Navbar } from './components/common/Navbar';
import { Footer } from './components/common/Footer';
import { MobileBottomBar } from './components/common/MobileBottomBar';
import { ProtectedRoute } from './components/common/ProtectedRoute';
import { LoadingSpinner } from './components/common/LoadingSpinner';
import { ChatDrawer } from './components/chat/ChatDrawer';
import { SystemAssistantWidget } from './components/home/HomeAssistantWidget';

// Eager load core entry pages
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { InfoPage } from './pages/InfoPage';
import { ErrorBoundary } from './components/common/ErrorBoundary';

// Lazy load secondary routes for code splitting
const SearchPage = lazy(() => import('./pages/SearchPage').then(m => ({ default: m.SearchPage })));
const ElectricianDetailPage = lazy(() => import('./pages/ElectricianDetailPage').then(m => ({ default: m.ElectricianDetailPage })));
const BookingDetailPage = lazy(() => import('./pages/BookingDetailPage').then(m => ({ default: m.BookingDetailPage })));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage').then(m => ({ default: m.ForgotPasswordPage })));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage').then(m => ({ default: m.ResetPasswordPage })));
const CustomerDashboard = lazy(() => import('./pages/CustomerDashboard').then(m => ({ default: m.CustomerDashboard })));
const ElectricianDashboard = lazy(() => import('./pages/ElectricianDashboard').then(m => ({ default: m.ElectricianDashboard })));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard').then(m => ({ default: m.AdminDashboard })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then(m => ({ default: m.SettingsPage })));
const PreviousActivityPage = lazy(() => import('./pages/PreviousActivityPage').then(m => ({ default: m.PreviousActivityPage })));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage').then(m => ({ default: m.NotFoundPage })));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

const GlobalChatDrawer: React.FC = () => {
  const { isChatOpen, activeChatBookingId, activeCounterpartName, activeCounterpartAvatar, closeChat } = useChat();
  if (!isChatOpen || !activeChatBookingId) return null;
  return (
    <ChatDrawer
      bookingId={activeChatBookingId}
      counterpartName={activeCounterpartName}
      counterpartAvatar={activeCounterpartAvatar}
      isOpen={isChatOpen}
      onClose={closeChat}
    />
  );
};

const GlobalAssistant: React.FC = () => {
  const { isChatOpen } = useChat();
  const { user } = useAuth();
  const { pathname } = useLocation();
  if (isChatOpen || pathname.startsWith('/admin') || user?.role === 'ADMIN') {
    return null;
  }
  return <SystemAssistantWidget />;
};

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <LanguageProvider>
          <AuthProvider>
            <SocketProvider>
              <ChatProvider>
                <Router>
                  <div className="flex flex-col min-h-screen pb-20 md:pb-0 bg-[#F8FAFC] text-slate-900 dark:bg-[#080C14] dark:text-slate-100 transition-colors duration-200">
                    <Navbar />
                    <main className="flex-1">
                      <Suspense
                        fallback={
                          <div className="min-h-[50vh] flex items-center justify-center">
                            <LoadingSpinner className="py-20" />
                          </div>
                        }
                      >
                        <ScrollToTop />
                        <ErrorBoundary>
                        <Routes>
                          {/* Public routes */}
                          <Route path="/" element={<HomePage />} />
                          <Route path="/search" element={<SearchPage />} />
                          <Route path="/service-providers/:id" element={<ElectricianDetailPage />} />
                          <Route path="/electricians/:id" element={<LegacyProviderProfileRedirect />} />
                          <Route path="/login" element={<LoginPage />} />
                          <Route path="/register" element={<RegisterPage />} />
                          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                          <Route path="/reset-password" element={<ResetPasswordPage />} />
                          <Route path="/about" element={<InfoPage topic="about" />} />
                          <Route path="/terms" element={<InfoPage topic="terms" />} />
                          <Route path="/privacy" element={<InfoPage topic="privacy" />} />
                          <Route path="/help" element={<InfoPage topic="help" />} />

                          {/* Customer Protected Route */}
                          <Route element={<ProtectedRoute allowedRoles={['CUSTOMER']} />}>
                            <Route path="/dashboard" element={<CustomerDashboard />} />
                          </Route>

                          {/* Service Provider Protected Route */}
                          <Route element={<ProtectedRoute allowedRoles={['SERVICE_PROVIDER']} />}>
                            <Route path="/service-provider/dashboard" element={<ElectricianDashboard />} />
                            <Route path="/electrician/dashboard" element={<LegacyProviderDashboardRedirect />} />
                          </Route>

                          {/* Admin Protected Route */}
                          <Route element={<ProtectedRoute allowedRoles={['ADMIN']} />}>
                            <Route path="/admin" element={<AdminDashboard />} />
                          </Route>

                          {/* Customer & Service Provider Protected Activity Route */}
                          <Route element={<ProtectedRoute allowedRoles={['CUSTOMER', 'SERVICE_PROVIDER']} />}>
                            <Route path="/previous-activity" element={<PreviousActivityPage />} />
                          </Route>

                          {/* Shared Booking Protected Route (Customer, Service Provider, Admin) */}
                          <Route element={<ProtectedRoute allowedRoles={['CUSTOMER', 'SERVICE_PROVIDER', 'ADMIN']} />}>
                            <Route path="/bookings/:id" element={<BookingDetailPage />} />
                            <Route path="/settings" element={<SettingsPage />} />
                          </Route>

                          {/* 404 Route */}
                          <Route path="*" element={<NotFoundPage />} />
                        </Routes>
                        </ErrorBoundary>
                      </Suspense>
                    </main>
                    <Footer />
                    <MobileBottomBar />
                    <GlobalChatDrawer />
                    <GlobalAssistant />
                  </div>
                </Router>
              </ChatProvider>
            </SocketProvider>
          </AuthProvider>
        </LanguageProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
};

export default App;
