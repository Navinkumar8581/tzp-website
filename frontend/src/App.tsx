import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { SiteProvider } from './context/SiteContext';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { LanguageProvider } from './context/LanguageContext';
import { PublicLayout } from './components/layout/PublicLayout';
import { AdminLayout } from './components/layout/AdminLayout';
import { ImsLayout } from './components/layout/ImsLayout';
import { LoadingState } from './components/common/StateViews';
import { NetworkGuard } from './components/common/NetworkGuard';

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

// IMS Portal Pages (4-role RBAC)
const ImsLoginPage = lazy(() =>
  import('./pages/ims/ImsLoginPage').then((m) => ({ default: m.ImsLoginPage }))
);
const ImsAdminDashboardPage = lazy(() =>
  import('./pages/ims/ImsAdminDashboardPage').then((m) => ({ default: m.ImsAdminDashboardPage }))
);
const ImsUsersPage = lazy(() =>
  import('./pages/ims/ImsUsersPage').then((m) => ({ default: m.ImsUsersPage }))
);
const ImsAuditLogsPage = lazy(() =>
  import('./pages/ims/ImsAuditLogsPage').then((m) => ({ default: m.ImsAuditLogsPage }))
);
const ImsCentralReportsPage = lazy(() =>
  import('./pages/ims/ImsCentralReportsPage').then((m) => ({ default: m.ImsCentralReportsPage }))
);
const ImsStudentsPage = lazy(() =>
  import('./pages/ims/ImsStudentsPage').then((m) => ({ default: m.ImsStudentsPage }))
);
const ImsParentsPage = lazy(() =>
  import('./pages/ims/ImsParentsPage').then((m) => ({ default: m.ImsParentsPage }))
);
const ImsTeachersPage = lazy(() =>
  import('./pages/ims/ImsTeachersPage').then((m) => ({ default: m.ImsTeachersPage }))
);
const ImsCoursesPage = lazy(() =>
  import('./pages/ims/ImsCoursesPage').then((m) => ({ default: m.ImsCoursesPage }))
);
const ImsBatchesPage = lazy(() =>
  import('./pages/ims/ImsBatchesPage').then((m) => ({ default: m.ImsBatchesPage }))
);
const ImsAttendanceDashboardPage = lazy(() =>
  import('./pages/ims/ImsAttendanceDashboardPage').then((m) => ({
    default: m.ImsAttendanceDashboardPage,
  }))
);
const ImsAttendanceMarkPage = lazy(() =>
  import('./pages/ims/ImsAttendanceMarkPage').then((m) => ({ default: m.ImsAttendanceMarkPage }))
);
const ImsTeacherAttendancePage = lazy(() =>
  import('./pages/ims/ImsTeacherAttendancePage').then((m) => ({
    default: m.ImsTeacherAttendancePage,
  }))
);
const ImsAttendanceReportsPage = lazy(() =>
  import('./pages/ims/ImsAttendanceReportsPage').then((m) => ({
    default: m.ImsAttendanceReportsPage,
  }))
);
const ImsTimetablePage = lazy(() =>
  import('./pages/ims/ImsTimetablePage').then((m) => ({ default: m.ImsTimetablePage }))
);
const ImsFeesDashboardPage = lazy(() =>
  import('./pages/ims/ImsFeesDashboardPage').then((m) => ({ default: m.ImsFeesDashboardPage }))
);
const ImsFeeStructuresPage = lazy(() =>
  import('./pages/ims/ImsFeeStructuresPage').then((m) => ({ default: m.ImsFeeStructuresPage }))
);
const ImsFeeCollectionPage = lazy(() =>
  import('./pages/ims/ImsFeeCollectionPage').then((m) => ({ default: m.ImsFeeCollectionPage }))
);
const ImsFeeReportsPage = lazy(() =>
  import('./pages/ims/ImsFeeReportsPage').then((m) => ({ default: m.ImsFeeReportsPage }))
);
const ImsQuestionBankPage = lazy(() =>
  import('./pages/ims/ImsQuestionBankPage').then((m) => ({ default: m.ImsQuestionBankPage }))
);
const ImsExamsPage = lazy(() =>
  import('./pages/ims/ImsExamsPage').then((m) => ({ default: m.ImsExamsPage }))
);
const ImsStudentExamTakePage = lazy(() =>
  import('./pages/ims/ImsStudentExamTakePage').then((m) => ({ default: m.ImsStudentExamTakePage }))
);
const ImsMarksResultsPage = lazy(() =>
  import('./pages/ims/ImsMarksResultsPage').then((m) => ({ default: m.ImsMarksResultsPage }))
);
const ImsAnalyticsPage = lazy(() =>
  import('./pages/ims/ImsAnalyticsPage').then((m) => ({ default: m.ImsAnalyticsPage }))
);
const ImsTeacherDashboardPage = lazy(() =>
  import('./pages/ims/ImsRoleDashboards').then((m) => ({ default: m.ImsTeacherDashboardPage }))
);
const ImsStudentDashboardPage = lazy(() =>
  import('./pages/ims/ImsRoleDashboards').then((m) => ({ default: m.ImsStudentDashboardPage }))
);
const ImsParentDashboardPage = lazy(() =>
  import('./pages/ims/ImsRoleDashboards').then((m) => ({ default: m.ImsParentDashboardPage }))
);

export function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <NetworkGuard>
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

              {/* TZP IMS Multi-Role Portal */}
              <Route path="/login" element={<ImsLoginPage />} />
              <Route path="/ims/login" element={<ImsLoginPage />} />
              <Route path="/ims/admin" element={<ImsLayout allowedRoles={['ADMIN']} />}>
                <Route index element={<ImsAdminDashboardPage />} />
                <Route path="attendance" element={<ImsAttendanceDashboardPage />} />
                <Route path="attendance/mark" element={<ImsAttendanceMarkPage />} />
                <Route path="attendance/teachers" element={<ImsTeacherAttendancePage />} />
                <Route path="attendance/reports" element={<ImsAttendanceReportsPage />} />
                <Route path="timetable" element={<ImsTimetablePage />} />
                <Route path="fees" element={<ImsFeesDashboardPage />} />
                <Route path="fees/structures" element={<ImsFeeStructuresPage />} />
                <Route path="fees/collect" element={<ImsFeeCollectionPage />} />
                <Route path="fees/reports" element={<ImsFeeReportsPage />} />
                <Route path="question-bank" element={<ImsQuestionBankPage />} />
                <Route path="exams" element={<ImsExamsPage />} />
                <Route path="results" element={<ImsMarksResultsPage />} />
                <Route path="analytics" element={<ImsAnalyticsPage />} />
                <Route path="reports" element={<ImsCentralReportsPage />} />
                <Route path="students" element={<ImsStudentsPage />} />
                <Route path="parents" element={<ImsParentsPage />} />
                <Route path="teachers" element={<ImsTeachersPage />} />
                <Route path="courses" element={<ImsCoursesPage />} />
                <Route path="batches" element={<ImsBatchesPage />} />
                <Route path="users" element={<ImsUsersPage />} />
                <Route path="audit-logs" element={<ImsAuditLogsPage />} />
              </Route>
              <Route path="/ims/teacher" element={<ImsLayout allowedRoles={['TEACHER', 'ADMIN']} />}>
                <Route index element={<ImsTeacherDashboardPage />} />
                <Route path="attendance" element={<ImsAttendanceDashboardPage />} />
                <Route path="attendance/mark" element={<ImsAttendanceMarkPage />} />
                <Route path="attendance/reports" element={<ImsAttendanceReportsPage />} />
                <Route path="timetable" element={<ImsTimetablePage />} />
                <Route path="fees" element={<ImsFeesDashboardPage />} />
                <Route path="fees/structures" element={<ImsFeeStructuresPage />} />
                <Route path="fees/collect" element={<ImsFeeCollectionPage />} />
                <Route path="fees/reports" element={<ImsFeeReportsPage />} />
                <Route path="question-bank" element={<ImsQuestionBankPage />} />
                <Route path="exams" element={<ImsExamsPage />} />
                <Route path="results" element={<ImsMarksResultsPage />} />
                <Route path="analytics" element={<ImsAnalyticsPage />} />
                <Route path="reports" element={<ImsCentralReportsPage />} />
              </Route>
              <Route path="/ims/student" element={<ImsLayout allowedRoles={['STUDENT', 'ADMIN']} />}>
                <Route index element={<ImsStudentDashboardPage />} />
                <Route path="exam/:examId" element={<ImsStudentExamTakePage />} />
              </Route>
              <Route path="/ims/parent" element={<ImsLayout allowedRoles={['PARENT', 'ADMIN']} />}>
                <Route index element={<ImsParentDashboardPage />} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </AuthProvider>
      </SiteProvider>
      </BrowserRouter>
        </NetworkGuard>
      </LanguageProvider>
    </ThemeProvider>
  );
}

export default App;
