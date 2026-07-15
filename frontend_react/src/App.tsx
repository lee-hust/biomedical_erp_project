import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { ThietBiPage } from './pages/ThietBi';
import { ThietBiCalendarPage } from './pages/ThietBiCalendar';
import { VatTuPage } from './pages/VatTu';
import { BaoTriPage } from './pages/BaoTri';
import { PhauThuatPage } from './pages/PhauThuat';
import { BanDoPage } from './pages/BanDo';
import { QrCodePage } from './pages/QrCode';
import { SinhMaPage } from './pages/SinhMa';
import { CaiDatPage } from './pages/CaiDat';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AppLayout } from './components/layout/AppLayout';
import { ToastProvider } from './components/ui/Toast';

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <ToastProvider>
        <Router>
          <Routes>
            <Route path="/" element={<Login />} />
            <Route
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/thietbi" element={<ThietBiPage />} />
              <Route path="/thietbi/calendar" element={<ThietBiCalendarPage />} />
              <Route path="/vattu" element={<VatTuPage />} />
              <Route path="/baotri" element={<BaoTriPage />} />
              <Route path="/phauthuat" element={<PhauThuatPage />} />
              <Route path="/bando" element={<BanDoPage />} />
              <Route path="/qrcode" element={<QrCodePage />} />
              <Route path="/sinhmavattu" element={<SinhMaPage />} />
              <Route path="/caidat" element={<CaiDatPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Router>
        </ToastProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
