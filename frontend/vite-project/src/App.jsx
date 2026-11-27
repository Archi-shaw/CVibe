import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Route, Routes, Navigate, useParams } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import UserProvider from './context/UserContex';
import { ThemeProvider } from './context/ThemeContext';
import ProtectedRoute, { GuestRoute } from './components/layouts/ProtectedRoute';
import { PageLoader } from './components/ui';
import Landing from './pages/Landing';
import Login from './pages/Auth/Login';
import Signup from './pages/Auth/Signup';

const lz = (f) => lazy(f);
const ForgotPassword = lz(() => import('./pages/Auth/ForgotPassword'));
const ResetPassword = lz(() => import('./pages/Auth/ResetPassword'));
const Features = lz(() => import('./pages/Public/Features'));
const About = lz(() => import('./pages/Public/About'));
const Contact = lz(() => import('./pages/Public/Contact'));
const Privacy = lz(() => import('./pages/Public/Legal').then((m) => ({ default: m.Privacy })));
const Terms = lz(() => import('./pages/Public/Legal').then((m) => ({ default: m.Terms })));
const PublicPortfolio = lz(() => import('./pages/Portfolio/PublicPortfolio'));
const Dashboard = lz(() => import('./pages/Home/Dashboard'));
const Resumes = lz(() => import('./pages/Home/Resumes'));
const ResumeImport = lz(() => import('./pages/Import/ResumeImport'));
const ResumeEdit = lz(() => import('./pages/ResumeUpdate/ResumeEdit'));
const ResumeVersions = lz(() => import('./pages/Versions/ResumeVersions'));
const ResumeAnalyzer = lz(() => import('./pages/Analyzer/ResumeAnalyzer'));
const JobMatcher = lz(() => import('./pages/Jobs/JobMatcher'));
const WritingAssistant = lz(() => import('./pages/Assistant/WritingAssistant'));
const CoverLetters = lz(() => import('./pages/CoverLetters/CoverLetters'));
const Applications = lz(() => import('./pages/Applications/Applications'));
const PortfolioBuilder = lz(() => import('./pages/Portfolio/PortfolioBuilder'));
const Analytics = lz(() => import('./pages/Analytics/Analytics'));
const Community = lz(() => import('./pages/Community/Community'));
const CommunityPost = lz(() => import('./pages/Community/CommunityPost'));
const Recruiter = lz(() => import('./pages/Recruiter/Recruiter'));
const Invitations = lz(() => import('./pages/Recruiter/Invitations'));
const Settings = lz(() => import('./pages/Settings/Settings'));
const Admin = lz(() => import('./pages/Admin/Admin'));
const ABTesting = lz(() => import('./pages/ABTesting/ABTesting'));
const CareerProfile = lz(() => import('./pages/CareerProfile/CareerProfile'));
const NotFound = lz(() => import('./pages/NotFound'));

const P = ({ children, roles }) => <ProtectedRoute roles={roles}>{children}</ProtectedRoute>;
// Keep links from the original app (/resume/:id) and the plural form working.
const ResumeRedirect = () => { const { resumeId } = useParams(); return <Navigate to={`/resume/${resumeId}`} replace />; };

const App = () => (
  <ThemeProvider>
    <UserProvider>
      <Router>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/features" element={<Features />} />
            <Route path="/about" element={<About />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/terms" element={<Terms />} />
            <Route path="/p/:slug" element={<PublicPortfolio />} />
            <Route path="/login" element={<GuestRoute><Login /></GuestRoute>} />
            <Route path="/signup" element={<GuestRoute><Signup /></GuestRoute>} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />

            <Route path="/dashboard" element={<P><Dashboard /></P>} />
            <Route path="/resumes" element={<P><Resumes /></P>} />
            <Route path="/resumes/import" element={<P><ResumeImport /></P>} />
            <Route path="/resumes/:resumeId" element={<ResumeRedirect />} />
            <Route path="/resume/:resumeId" element={<P><ResumeEdit /></P>} />
            <Route path="/resume/:resumeId/versions" element={<P><ResumeVersions /></P>} />
            <Route path="/analyzer" element={<P><ResumeAnalyzer /></P>} />
            <Route path="/jobs" element={<P><JobMatcher /></P>} />
            <Route path="/assistant" element={<P><WritingAssistant /></P>} />
            <Route path="/cover-letters" element={<P><CoverLetters /></P>} />
            <Route path="/cover-letters/:id" element={<P><CoverLetters /></P>} />
            <Route path="/applications" element={<P><Applications /></P>} />
            <Route path="/portfolio" element={<P><PortfolioBuilder /></P>} />
            <Route path="/analytics" element={<P><Analytics /></P>} />
            <Route path="/ab-testing" element={<P><ABTesting /></P>} />
            <Route path="/career-profile" element={<P><CareerProfile /></P>} />
            <Route path="/community" element={<P><Community /></P>} />
            <Route path="/community/:id" element={<P><CommunityPost /></P>} />
            <Route path="/recruiter" element={<P roles={['recruiter', 'admin']}><Recruiter /></P>} />
            <Route path="/invitations" element={<P><Invitations /></P>} />
            <Route path="/settings" element={<P><Settings /></P>} />
            <Route path="/admin" element={<P roles={['admin']}><Admin /></P>} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </Router>
      <Toaster position="bottom-right" toastOptions={{ style: { fontSize: '14px', background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)' } }} />
    </UserProvider>
  </ThemeProvider>
);

export default App;
