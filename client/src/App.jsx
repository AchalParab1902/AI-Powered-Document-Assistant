import { lazy } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './components/ui/Toast';
import MainLayout from './components/MainLayout';
import AuthLayout from './components/AuthLayout';
import { ProtectedRoute, PublicOnlyRoute } from './components/RouteGuards';
import DashboardPage from './pages/DashboardPage';
import DocumentsPage from './pages/DocumentsPage';
import AnalyticsPage from './pages/AnalyticsPage';
import HelpPage from './pages/HelpPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import SettingsPage from './pages/SettingsPage';
import ChatPage from './pages/ChatPage';
import HistoryPage from './pages/HistoryPage';
import NotFoundPage from './pages/NotFoundPage';

// Contains pdf.js, which nobody else needs. MainLayout shows a spinner meanwhile.
const DocumentViewerPage = lazy(() => import('./pages/DocumentViewerPage'));

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <AuthProvider>
          <ToastProvider>
            <Routes>
              {/* Guests only: split-screen sign-in layout */}
              <Route element={<PublicOnlyRoute />}>
                <Route element={<AuthLayout />}>
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<RegisterPage />} />
                  <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                </Route>
              </Route>

              {/* Signed in: sidebar app shell */}
              <Route element={<ProtectedRoute />}>
                <Route element={<MainLayout />}>
                  <Route path="/" element={<DashboardPage />} />
                  <Route path="/dashboard" element={<DashboardPage />} />
                  <Route path="/documents" element={<DocumentsPage key="all" view="all" />} />
                  <Route path="/documents/:documentId" element={<DocumentViewerPage />} />
                  <Route path="/favorites" element={<DocumentsPage key="favorites" view="favorites" />} />
                  <Route path="/recent" element={<DocumentsPage key="recent" view="recent" />} />
                  <Route path="/chat" element={<ChatPage />} />
                  <Route path="/chat/:documentId" element={<ChatPage />} />
                  <Route path="/chat/sessions/:sessionId" element={<ChatPage />} />
                  <Route path="/history" element={<HistoryPage />} />
                  <Route path="/analytics" element={<AnalyticsPage />} />
                  <Route path="/help" element={<HelpPage />} />
                  <Route path="/settings/:section?" element={<SettingsPage />} />
                </Route>
              </Route>

              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </ToastProvider>
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}
