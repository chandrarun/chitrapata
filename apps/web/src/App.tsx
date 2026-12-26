import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell.tsx';
import { Skeleton } from './components/common/Skeleton.tsx';
import { RequireAdmin } from './components/auth/RequireAdmin.tsx';

const HomePage = lazy(() => import('./pages/HomePage.tsx'));
const MoviesPage = lazy(() => import('./pages/MoviesPage.tsx'));
const MovieDetailPage = lazy(() => import('./pages/MovieDetailPage.tsx'));
const NewsPage = lazy(() => import('./pages/NewsPage.tsx'));
const NewsDetailPage = lazy(() => import('./pages/NewsDetailPage.tsx'));
const PeoplePage = lazy(() => import('./pages/PeoplePage.tsx'));
const PersonDetailPage = lazy(() => import('./pages/PersonDetailPage.tsx'));
const GalleryPage = lazy(() => import('./pages/GalleryPage.tsx'));
const GalleryDetailPage = lazy(() => import('./pages/GalleryDetailPage.tsx'));
const ScriptsPage = lazy(() => import('./pages/ScriptsPage.tsx'));
const ScriptDetailPage = lazy(() => import('./pages/ScriptDetailPage.tsx'));
const CalendarPage = lazy(() => import('./pages/CalendarPage.tsx'));
const SearchPage = lazy(() => import('./pages/SearchPage.tsx'));
const MorePage = lazy(() => import('./pages/MorePage.tsx'));
const ContactPage = lazy(() => import('./pages/static/ContactPage.tsx'));
const PrivacyPage = lazy(() => import('./pages/static/PrivacyPage.tsx'));
const TermsPage = lazy(() => import('./pages/static/TermsPage.tsx'));
const AdminMediaPage = lazy(() => import('./pages/admin/AdminMediaPage.tsx'));
const AdminMoviesPage = lazy(() => import('./pages/admin/AdminMoviesPage.tsx'));
const AdminMovieEditPage = lazy(() => import('./pages/admin/AdminMovieEditPage.tsx'));
const AdminGalleryPeoplePage = lazy(() => import('./pages/admin/AdminGalleryPeoplePage.tsx'));
const AdminPersonPhotosPage = lazy(() => import('./pages/admin/AdminPersonPhotosPage.tsx'));
const AgenticPage = lazy(() => import('./pages/admin/AgenticPage.tsx'));
const SocialIntelligencePage = lazy(() => import('./pages/admin/SocialIntelligencePage.tsx'));
const AdminAnalyticsPage = lazy(() => import('./pages/admin/AdminAnalyticsPage.tsx'));
const FilmmakingHubPage = lazy(() => import('./pages/filmmaking/FilmmakingHubPage.tsx'));
const FilmmakingDepartmentPage = lazy(() => import('./pages/filmmaking/FilmmakingDepartmentPage.tsx'));
const FilmmakingVideoPage = lazy(() => import('./pages/filmmaking/FilmmakingVideoPage.tsx'));
const FilmmakingDashboardPage = lazy(
  () => import('./pages/admin/filmmaking/FilmmakingDashboardPage.tsx'),
);
const FilmmakingAgentPage = lazy(() => import('./pages/admin/filmmaking/FilmmakingAgentPage.tsx'));
const FilmmakingLibraryPage = lazy(() => import('./pages/admin/filmmaking/FilmmakingLibraryPage.tsx'));
const FilmmakingPendingPage = lazy(() => import('./pages/admin/filmmaking/FilmmakingPendingPage.tsx'));
const FilmmakingDepartmentsPage = lazy(
  () => import('./pages/admin/filmmaking/FilmmakingDepartmentsPage.tsx'),
);
const FilmmakingTopicsPage = lazy(() => import('./pages/admin/filmmaking/FilmmakingTopicsPage.tsx'));
const FilmmakingSourcesPage = lazy(() => import('./pages/admin/filmmaking/FilmmakingSourcesPage.tsx'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage.tsx'));

function RedirectToAgentic({ tab }: { tab?: 'settings' }) {
  const { hash } = useLocation();
  return (
    <Navigate to={{ pathname: '/admin/agentic', search: tab ? `?tab=${tab}` : '', hash }} replace />
  );
}

function PageFallback() {
  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4 py-10">
      <Skeleton className="h-10 w-48" />
      <Skeleton className="h-64 w-full" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<HomePage />} />
            <Route path="movies" element={<MoviesPage />} />
            <Route path="movies/:slug" element={<MovieDetailPage />} />
            <Route path="news" element={<NewsPage />} />
            <Route path="news/:slug" element={<NewsDetailPage />} />
            <Route path="people" element={<PeoplePage />} />
            <Route path="people/:slug" element={<PersonDetailPage />} />
            <Route path="filmmakers" element={<Navigate to="/people" replace />} />
            <Route path="gallery" element={<GalleryPage />} />
            <Route path="gallery/:slug" element={<GalleryDetailPage />} />
            <Route path="scripts" element={<ScriptsPage />} />
            <Route path="scripts/:slug" element={<ScriptDetailPage />} />
            <Route path="calendar" element={<CalendarPage />} />
            <Route path="search" element={<SearchPage />} />
            <Route path="filmmaking" element={<FilmmakingHubPage />} />
            <Route path="filmmaking/video/:slug" element={<FilmmakingVideoPage />} />
            <Route path="filmmaking/:slug" element={<FilmmakingDepartmentPage />} />
            <Route path="more" element={<MorePage />} />
            <Route path="contact" element={<ContactPage />} />
            <Route path="privacy" element={<PrivacyPage />} />
            <Route path="terms" element={<TermsPage />} />
            <Route path="admin" element={<RequireAdmin><AdminMoviesPage /></RequireAdmin>} />
            <Route path="admin/movies" element={<Navigate to="/admin" replace />} />
            <Route
              path="admin/movies/:slug"
              element={
                <RequireAdmin>
                  <AdminMovieEditPage />
                </RequireAdmin>
              }
            />
            <Route
              path="admin/gallery"
              element={
                <RequireAdmin>
                  <AdminGalleryPeoplePage />
                </RequireAdmin>
              }
            />
            <Route
              path="admin/gallery/:slug"
              element={
                <RequireAdmin>
                  <AdminPersonPhotosPage />
                </RequireAdmin>
              }
            />
            <Route path="admin/media" element={<Navigate to="/admin/gallery" replace />} />
            <Route
              path="admin/scripts"
              element={
                <RequireAdmin>
                  <AdminMediaPage />
                </RequireAdmin>
              }
            />
            <Route
              path="admin/agentic"
              element={
                <RequireAdmin>
                  <AgenticPage />
                </RequireAdmin>
              }
            />
            <Route path="admin/intelligence" element={<RedirectToAgentic />} />
            <Route path="admin/agents" element={<RedirectToAgentic tab="settings" />} />
            <Route
              path="admin/analytics"
              element={
                <RequireAdmin>
                  <AdminAnalyticsPage />
                </RequireAdmin>
              }
            />
            <Route
              path="admin/social"
              element={
                <RequireAdmin>
                  <SocialIntelligencePage />
                </RequireAdmin>
              }
            />
            <Route
              path="admin/filmmaking"
              element={
                <RequireAdmin>
                  <FilmmakingDashboardPage />
                </RequireAdmin>
              }
            />
            <Route
              path="admin/filmmaking/agent"
              element={
                <RequireAdmin>
                  <FilmmakingAgentPage />
                </RequireAdmin>
              }
            />
            <Route
              path="admin/filmmaking/library"
              element={
                <RequireAdmin>
                  <FilmmakingLibraryPage />
                </RequireAdmin>
              }
            />
            <Route
              path="admin/filmmaking/pending"
              element={
                <RequireAdmin>
                  <FilmmakingPendingPage />
                </RequireAdmin>
              }
            />
            <Route
              path="admin/filmmaking/departments"
              element={
                <RequireAdmin>
                  <FilmmakingDepartmentsPage />
                </RequireAdmin>
              }
            />
            <Route
              path="admin/filmmaking/topics"
              element={
                <RequireAdmin>
                  <FilmmakingTopicsPage />
                </RequireAdmin>
              }
            />
            <Route
              path="admin/filmmaking/sources"
              element={
                <RequireAdmin>
                  <FilmmakingSourcesPage />
                </RequireAdmin>
              }
            />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
