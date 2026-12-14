import React, { useState, useEffect, useRef } from 'react';
import { HashRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { Repository, GlobalSettings } from './types';
import { auth, firebaseService } from './services/firebase';
import { themeService } from './services/themeService';
import { onAuthStateChanged, User } from 'firebase/auth';
import Notes from './components/Notes';
import { normalizeRepos } from './lib/helpers';
import { clearUserLocalData } from './lib/localData';
import LoginPage from './pages/LoginPage';
import HomePage from './pages/HomePage';
import ConfigurationPage from './pages/ConfigurationPage';
import Dashboard from './pages/Dashboard';
import IssueDetailPage from './pages/IssueDetailPage';
import QuickIssuePage from './pages/QuickIssuePage';

// ... ConflictPage remains as a UI stub ...
const ConflictPage = () => { const navigate = useNavigate(); return <div className="h-screen bg-background-dark text-white p-6"><button onClick={()=>navigate(-1)} className="mb-4 text-primary">Back</button><h1>Conflicts</h1><p>Manual resolution required.</p></div> };

const RequireAuth = ({ user, children }: { user: User | null; children: React.ReactElement }) => {
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return children;
};

const App = () => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [repos, setRepos] = useState<Repository[]>([]);
  const [globalSettings, setGlobalSettings] = useState<GlobalSettings>({});
  const [notesOpen, setNotesOpen] = useState(false);
  const lastUserId = useRef<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
        if (currentUser) {
          lastUserId.current = currentUser.uid;
        } else {
          // Sign-out or session end: remove this user's local notes and tokens.
          clearUserLocalData(lastUserId.current || undefined);
          lastUserId.current = null;
        }
        setUser(currentUser);
        setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    // Initialize Theme
    themeService.applyTheme(themeService.getSavedThemeId());
    themeService.setDarkMode(themeService.getSavedMode());
  }, []);

  useEffect(() => {
    if (user) {
        const unsubscribe = firebaseService.subscribeToRepos(user.uid, (data) => {
            setRepos(normalizeRepos(data));
        });
        const unsubscribeGlobal = firebaseService.subscribeToGlobalSettings(user.uid, (data) => {
            setGlobalSettings(data || {});
        });
        return () => {
            unsubscribe();
            unsubscribeGlobal();
        };
    }
  }, [user]);

  if (loading) return <div className="min-h-screen bg-background-dark flex items-center justify-center"><div className="size-10 border-4 border-primary border-t-transparent rounded-full animate-spin"></div></div>;

  return (
    <HashRouter>
      <Routes>
        <Route path="/login" element={user ? <Navigate to="/" replace /> : <LoginPage />} />
        <Route
          path="/"
          element={
            <RequireAuth user={user}>
              <HomePage repos={repos} user={user!} globalSettings={globalSettings} onNotesClick={() => setNotesOpen(true)} />
            </RequireAuth>
          }
        />
        <Route
          path="/dashboard"
          element={
            <RequireAuth user={user}>
              <Dashboard repos={repos} user={user!} globalSettings={globalSettings} onNotesClick={() => setNotesOpen(true)} />
            </RequireAuth>
          }
        />
        <Route
          path="/issue/:repoId/:issueNumber"
          element={
            <RequireAuth user={user}>
              <IssueDetailPage repos={repos} globalSettings={globalSettings} onNotesClick={() => setNotesOpen(true)} />
            </RequireAuth>
          }
        />
        <Route
          path="/config"
          element={
            <RequireAuth user={user}>
              <ConfigurationPage repos={repos} setRepos={setRepos} user={user!} globalSettings={globalSettings} setGlobalSettings={setGlobalSettings} onNotesClick={() => setNotesOpen(true)} />
            </RequireAuth>
          }
        />
        <Route
          path="/quick-issue"
          element={
            <RequireAuth user={user}>
              <QuickIssuePage repos={repos} globalSettings={globalSettings} />
            </RequireAuth>
          }
        />
        <Route
          path="/conflicts"
          element={
            <RequireAuth user={user}>
              <ConflictPage />
            </RequireAuth>
          }
        />
        <Route path="*" element={<Navigate to={user ? "/" : "/login"} replace />} />
      </Routes>
      {user && <Notes isOpen={notesOpen} onClose={() => setNotesOpen(false)} userId={user.uid} />}
    </HashRouter>
  );
};

export default App;

