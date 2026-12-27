import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { SiteProvider } from './context/SiteContext';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { LanguageProvider } from './context/LanguageContext';
import { PublicLayout } from './components/layout/PublicLayout';
import { AdminLayout } from './components/layout/AdminLayout';
import { LoadingState } from './components/common/StateViews';

// Public Pages (route-based code splitting)
const HomePage = lazy(() => import('./pages/public/HomePage').then((m) => ({ default: m.HomePage })));
const ComputerCoursesPage = lazy(() =>
  import('./pages/public/ComputerCoursesPage').then((m) => ({ default: m.ComputerCoursesPage }))
);
const CourseDetailPage = lazy(() =>
  import('./pages/public/CourseDetailPage').then((m) => ({ default: m.CourseDetailPage }))
);
const CoachingClassesPage = lazy(() =>
  import('./pages/public/CoachingClassesPage').then((m) => ({ default: m.CoachingClassesPage }))
);
const GalleryPage = lazy(() =>
  import('./pages/public/GalleryPage').then((m) => ({ default: m.GalleryPage }))
);
const LibraryPage = lazy(() =>
  import('./pages/public/LibraryPage').then((m) => ({ default: m.LibraryPage }))
);
const AdmissionPage = lazy(() =>
  import('./pages/public/AdmissionPage').then((m) => ({ default: m.AdmissionPage }))
);
const AdmissionAcknowledgementPage = lazy(() =>
  import('./pages/public/AdmissionAcknowledgementPage').then((m) => ({
    default: m.AdmissionAcknowledgementPage,
  }))
);
const AboutPage = lazy(() => import('./pages/public/AboutPage').then((m) => ({ default: m.AboutPage })));
const ContactPage = lazy(() =>
  import('./pages/public/ContactPage').then((m) => ({ default: m.ContactPage }))
);
const PrivacyPolicyPage = lazy(() =>
  import('./pages/public/LegalPages').then((m) => ({ default: m.PrivacyPolicyPage }))
);
const TermsPage = lazy(() =>
  import('./pages/public/LegalPages').then((m) => ({ default: m.TermsPage }))
);

// Admin Pages (loaded on demand only!)
const AdminLoginPage = lazy(() =>
  import('./pages/admin/AdminLoginPage').then((m) => ({ default: m.AdminLoginPage }))
);
const AdminDashboardPage = lazy(() =>
  import('./pages/admin/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);
const AdminCoursesPage = lazy(() =>
  import('./pages/admin/AdminCoursesPage').then((m) => ({ default: m.AdminCoursesPage }))
);
const AdminCoachingPage = lazy(() =>
  import('./pages/admin/AdminCoachingPage').then((m) => ({ default: m.AdminCoachingPage }))
);
const AdminGalleryPage = lazy(() =>
  import('./pages/admin/AdminGalleryPage').then((m) => ({ default: m.AdminGalleryPage }))
);
const AdminLibraryPage = lazy(() =>
  import('./pages/admin/AdminLibraryPage').then((m) => ({ default: m.AdminLibraryPage }))
);
const AdminAdmissionsPage = lazy(() =>
  import('./pages/admin/AdminAdmissionsPage').then((m) => ({ default: m.AdminAdmissionsPage }))
);
const AdminContentPage = lazy(() =>
  import('./pages/admin/AdminContentPage').then((m) => ({ default: m.AdminContentPage }))
);
const AdminContactPage = lazy(() =>
  import('./pages/admin/AdminContactPage').then((m) => ({ default: m.AdminContactPage }))
);
const AdminActivityLogsPage = lazy(() =>
  import('./pages/admin/AdminActivityLogsPage').then((m) => ({ default: m.AdminActivityLogsPage }))
);
const AdminSettingsPage = lazy(() =>
  import('./pages/admin/AdminSettingsPage').then((m) => ({ default: m.AdminSettingsPage }))
);

export function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <BrowserRouter>
        <SiteProvider>
          <AuthProvider>
          <Suspense
            fallback={
              <div className="min-h-[60vh] flex items-center justify-center">
                <LoadingState />
              </div>
            }
          >
            <Routes>
              {/* Public Website */}
              <Route element={<PublicLayout />}>
                <Route path="/" element={<HomePage />} />
                <Route path="/computer-courses" element={<ComputerCoursesPage />} />
                <Route path="/computer-courses/:slug" element={<CourseDetailPage />} />
                <Route path="/coaching-classes" element={<CoachingClassesPage />} />
                <Route path="/gallery" element={<GalleryPage />} />
                <Route path="/library" element={<LibraryPage />} />
                <Route path="/admission" element={<AdmissionPage />} />
                <Route
                  path="/admission/acknowledgement/:applicationNumber"
                  element={<AdmissionAcknowledgementPage />}
                />
                <Route path="/about" element={<AboutPage />} />
                <Route path="/contact" element={<ContactPage />} />
                <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
                <Route path="/terms" element={<TermsPage />} />
              </Route>

              {/* Admin Panel (Separate & Protected) */}
              <Route path="/admin/login" element={<AdminLoginPage />} />
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<AdminDashboardPage />} />
                <Route path="admissions" element={<AdminAdmissionsPage />} />
                <Route path="computer-courses" element={<AdminCoursesPage />} />
                <Route path="coaching-classes" element={<AdminCoachingPage />} />
                <Route path="gallery" element={<AdminGalleryPage />} />
                <Route path="library" element={<AdminLibraryPage />} />
                <Route path="content" element={<AdminContentPage />} />
                <Route path="contact" element={<AdminContactPage />} />
                <Route path="activity-logs" element={<AdminActivityLogsPage />} />
                <Route path="settings" element={<AdminSettingsPage />} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </AuthProvider>
      </SiteProvider>
      </BrowserRouter>
      </LanguageProvider>
    </ThemeProvider>
  );
}

export default App;
