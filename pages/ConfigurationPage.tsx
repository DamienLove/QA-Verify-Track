import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Link, useNavigate, useParams, useSearchParams, useLocation } from 'react-router-dom';
import { Repository, AppConfig, Issue, PullRequest, Comment, GlobalSettings, PullRequestFile, Test } from '../types';
import { githubService } from '../services/githubService';
import { auth, firebaseService } from '../services/firebase';
import { aiService } from '../services/aiService';
import { themeService, themes } from '../services/themeService';
import { isValidUrl, sanitizeInput } from '../services/security';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, User } from 'firebase/auth';
import { IssueCard } from '../components/IssueCard';
import BottomNav from '../components/BottomNav';
import {
  normalizeCheckedBuilds,
  normalizeTest,
  normalizeTests,
  getCheckedBuilds,
  getLatestCheckedBuild,
  normalizeRepos,
  parseBuildNumber,
  resolveGithubToken,
  describeGithubError,
} from '../lib/helpers';

const ConfigurationPage = ({
    repos,
    setRepos,
    user,
    globalSettings,
    setGlobalSettings,
    onNotesClick
}: {
    repos: Repository[],
    setRepos: React.Dispatch<React.SetStateAction<Repository[]>>,
    user: User,
    globalSettings: GlobalSettings,
    setGlobalSettings: React.Dispatch<React.SetStateAction<GlobalSettings>>,
    onNotesClick: () => void
}) => {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const repoParam = searchParams.get('repo');
    const [view, setView] = useState<'list' | 'edit' | 'global'>('list');
    const [activeRepoId, setActiveRepoId] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState('');

    const [globalForm, setGlobalForm] = useState<GlobalSettings>(globalSettings || {});

    // Form State
    const [formData, setFormData] = useState<Partial<Repository>>({
        name: '',
        owner: '',
        displayName: '',
        githubToken: '',
        apps: []
    });

    // Theme state
    const [currentTheme, setCurrentTheme] = useState(themeService.getSavedThemeId());
    const [isDark, setIsDark] = useState(themeService.getSavedMode());

    const changeTheme = (themeId: string) => {
        themeService.applyTheme(themeId);
        setCurrentTheme(themeId);
    };

    const toggleMode = () => {
        const newMode = !isDark;
        themeService.setDarkMode(newMode);
        setIsDark(newMode);
    };

    useEffect(() => {
        setGlobalForm(globalSettings || {});
    }, [globalSettings]);

    const useCustomToken = formData.useCustomToken !== false;

    const startEdit = (repo?: Repository) => {
        if (repo) {
            setActiveRepoId(repo.id);
            setFormData({ ...repo, useCustomToken: repo.useCustomToken !== false });
        } else {
            setActiveRepoId(null);
            setFormData({
                id: Date.now().toString(),
                name: '',
                owner: '',
                displayName: '',
                githubToken: '',
                useCustomToken: true,
                apps: [{ id: Date.now().toString(), name: 'New App', platform: 'android', buildNumber: '1' }],
                projects: [],
                templates: []
            });
        }
        setView('edit');
    };

    useEffect(() => {
        if (!repoParam || repos.length === 0) return;
        if (activeRepoId === repoParam && view === 'edit') return;
        const repo = repos.find(r => r.id === repoParam);
        if (repo) {
            startEdit(repo);
        }
    }, [repoParam, repos, activeRepoId, view]);

    const addApp = () => {
        const newApp: AppConfig = {
             id: Date.now().toString(),
             name: '',
             platform: 'android',
             buildNumber: '1'
        };
        setFormData(prev => ({ ...prev, apps: [...(prev.apps || []), newApp] }));
    };

    const updateApp = (index: number, field: keyof AppConfig, value: string) => {
        const newApps = [...(formData.apps || [])];
        newApps[index] = { ...newApps[index], [field]: value };
        setFormData(prev => ({ ...prev, apps: newApps }));
    };

    const removeApp = (index: number) => {
        const newApps = [...(formData.apps || [])];
        newApps.splice(index, 1);
        setFormData(prev => ({ ...prev, apps: newApps }));
    }

    const saveRepo = async () => {
        // Sanitize inputs
        const cleanedData = {
            ...formData,
            name: sanitizeInput(formData.name || ''),
            owner: sanitizeInput(formData.owner || ''),
            displayName: sanitizeInput(formData.displayName || ''),
            githubToken: sanitizeInput(formData.githubToken || ''),
            apps: (formData.apps || []).map(app => ({
                ...app,
                name: sanitizeInput(app.name || '', 100),
                playStoreUrl: sanitizeInput(app.playStoreUrl || '', 2048),
                buildNumber: sanitizeInput(app.buildNumber || '', 64)
            }))
        };

        if (!cleanedData.name || !cleanedData.owner) {
            setSaveError('Owner and repo name are required.');
            return;
        }

        // Validate Owner (GitHub username format: alphanumeric, single hyphens, no start/end hyphen)
        const ownerRegex = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;
        if (!ownerRegex.test(cleanedData.owner)) {
            setSaveError('Invalid owner name. Use only alphanumeric characters and single hyphens.');
            return;
        }

        // Validate Repo Name (alphanumeric, periods, underscores, hyphens)
        const repoRegex = /^[\w.-]+$/;
        if (!repoRegex.test(cleanedData.name)) {
            setSaveError('Invalid repository name. Use only alphanumeric characters, underscores, hyphens, and periods.');
            return;
        }

        // Validate lengths in client logic (the maxLength attribute can be bypassed)
        if (cleanedData.displayName && cleanedData.displayName.length > 100) {
            setSaveError('Display name must be 100 characters or less.');
            return;
        }
        if (cleanedData.githubToken && cleanedData.githubToken.length > 512) {
            setSaveError('Token is too long.');
            return;
        }

        // Validate Token (no whitespace)
        if (cleanedData.useCustomToken !== false && cleanedData.githubToken) {
            if (/\s/.test(cleanedData.githubToken)) {
                setSaveError('Token must not contain whitespace.');
                return;
            }
        }

        // Validate App URLs (Security: Prevent XSS in Dashboard)
        if (formData.apps) {
            for (const app of formData.apps) {
                if (app.playStoreUrl && !isValidUrl(app.playStoreUrl)) {
                    setSaveError(`Invalid URL for app "${app.name || 'Unknown'}". Allowed protocols: http, https, market, itms-apps, itms-services.`);
                    return;
                }
            }
        }

        setSaveError('');
        setSaving(true);

        try {
            let updatedRepos;
            if (activeRepoId) {
                updatedRepos = repos.map(r => r.id === activeRepoId ? { ...r, ...cleanedData } as Repository : r);
            } else {
                updatedRepos = [...repos, { ...cleanedData, isConnected: true } as Repository];
            }

            // Optimistically update local state for immediate UI feedback
            setRepos(updatedRepos);

            // Persist to Firestore
            await firebaseService.saveUserRepos(user.uid, updatedRepos);
            setView('list');
        } catch (error: any) {
            console.error('Failed to save repository', error);
            setSaveError(error?.message || 'Failed to save. Check your network or Firebase rules.');
        } finally {
            setSaving(false);
        }
    };

    const deleteRepo = async () => {
        if (!activeRepoId) return;
        setSaveError('');
        setSaving(true);
        try {
            const updatedRepos = repos.filter(r => r.id !== activeRepoId);
            setRepos(updatedRepos); // optimistic
            await firebaseService.saveUserRepos(user.uid, updatedRepos);
            setView('list');
        } catch (error: any) {
            console.error('Failed to delete repository', error);
            setSaveError(error?.message || 'Failed to delete. Check your network or Firebase rules.');
        } finally {
            setSaving(false);
        }
    };

    const startGlobalEdit = () => {
        setSaveError('');
        setSaving(false);
        setGlobalForm(globalSettings || {});
        setView('global');
    };

    const saveGlobalSettings = async () => {
        setSaveError('');
        setSaving(true);
        try {
            const nextSettings = { ...globalForm };
            setGlobalSettings(nextSettings);
            await firebaseService.saveGlobalSettings(user.uid, nextSettings);
            setView('list');
        } catch (error: any) {
            console.error('Failed to save global settings', error);
            setSaveError(error?.message || 'Failed to save global settings.');
        } finally {
            setSaving(false);
        }
    };

    if (view === 'list') {
        return (
            <div className="bg-background-light dark:bg-background-dark min-h-screen pb-24">
                <header className="sticky top-0 z-20 flex items-center justify-between p-4 bg-background-light/95 dark:bg-background-dark/95 backdrop-blur-md border-b border-gray-200 dark:border-white/5">
                    <div className="flex items-center gap-3">
                        <button onClick={() => navigate(-1)} aria-label="Go back" className="p-1 rounded-full hover:bg-black/5 dark:hover:bg-white/10">
                            <span className="material-symbols-outlined text-slate-900 dark:text-white">arrow_back</span>
                        </button>
                        <h1 className="text-lg font-bold">Configuration</h1>
                    </div>
                </header>
                <main className="p-4 space-y-6">
                    <section className="space-y-4">
                        <div className="flex justify-between items-center">
                            <h2 className="text-xs uppercase text-gray-500 font-bold tracking-wider">Appearance</h2>
                        </div>
                        <div className="p-4 bg-white dark:bg-surface-dark rounded-xl border border-gray-200 dark:border-white/5 space-y-4">
                            <div className="flex items-center justify-between">
                                <label htmlFor="dark-mode-toggle" className="text-sm font-medium text-slate-900 dark:text-white cursor-pointer">Dark Mode</label>
                                <button
                                    id="dark-mode-toggle"
                                    role="switch"
                                    aria-checked={isDark}
                                    aria-label="Dark Mode"
                                    onClick={toggleMode}
                                    className={`w-12 h-6 rounded-full p-1 transition-colors ${isDark ? 'bg-primary' : 'bg-gray-300'}`}
                                >
                                    <div className={`w-4 h-4 bg-white rounded-full transition-transform ${isDark ? 'translate-x-6' : ''}`}></div>
                                </button>
                            </div>
                            <div className="space-y-2 qavt-theme-picker">
                                <label className="text-sm font-medium text-slate-900 dark:text-white">Theme Color</label>
                                <div className="grid grid-cols-5 gap-3 qavt-theme-grid" role="radiogroup" aria-label="Theme selection">
                                    {themes.map(t => (
                                        <button
                                            key={t.id}
                                            role="radio"
                                            aria-checked={currentTheme === t.id}
                                            aria-label={`Select ${t.name} theme`}
                                            onClick={() => changeTheme(t.id)}
                                            className={`qavt-theme-swatch w-full aspect-square rounded-lg border-2 ${currentTheme === t.id ? 'border-slate-900 dark:border-white scale-110' : 'border-transparent'} transition-all shadow-sm`}
                                            style={{ backgroundColor: t.colors.primary }}
                                            title={t.name}
                                        />
                                    ))}
                                </div>
                                <p className="text-center text-xs text-gray-500 mt-1">{themes.find(t => t.id === currentTheme)?.name}</p>
                            </div>
                        </div>
                    </section>

                    <section className="space-y-4">
                        <div className="flex justify-between items-center">
                            <h2 className="text-xs uppercase text-gray-500 font-bold tracking-wider">Global GitHub</h2>
                            <button onClick={startGlobalEdit} className="text-xs flex items-center gap-1 bg-black/5 dark:bg-white/5 px-2 py-1 rounded text-slate-900 dark:text-white hover:bg-black/10 dark:hover:bg-white/10">
                                <span className="material-symbols-outlined text-sm">settings</span>
                                Edit
                            </button>
                        </div>
                        <div className="p-4 bg-white dark:bg-surface-dark rounded-xl border border-gray-200 dark:border-white/5 space-y-2">
                            <div className="text-sm font-medium text-slate-900 dark:text-white">GitHub PAT</div>
                            <p className="text-xs text-gray-500">
                                {globalSettings?.globalGithubToken ? 'Set (used when repo token is disabled)' : 'Not set'}
                            </p>
                        </div>
                    </section>

                    <section className="space-y-4">
                        <div className="flex justify-between items-center">
                            <h2 className="text-xs uppercase text-gray-500 font-bold tracking-wider">Repositories</h2>
                            <button onClick={() => startEdit()} className="flex items-center gap-1 bg-primary text-black px-3 py-1.5 rounded-lg text-sm font-bold">
                                <span className="material-symbols-outlined text-lg">add</span> New
                            </button>
                        </div>
                        {repos.map(repo => (
                            <button
                                key={repo.id}
                                onClick={() => startEdit(repo)}
                                type="button"
                                aria-label={`Edit repository ${repo.displayName || repo.name}`}
                                className="w-full text-left p-4 rounded-xl glass-card flex justify-between items-center cursor-pointer active:scale-[0.99] transition-transform"
                            >
                                <div>
                                    <h3 className="font-bold text-slate-900 dark:text-white">{repo.displayName || repo.name}</h3>
                                    <p className="text-xs text-gray-500">{repo.owner}/{repo.name}</p>
                                </div>
                                <span className="material-symbols-outlined text-gray-400" aria-hidden="true">edit</span>
                            </button>
                        ))}
                    </section>
                </main>
                <BottomNav onNotesClick={onNotesClick} />
            </div>
        );
    }

    if (view === 'global') {
        return (
            <div className="bg-background-light dark:bg-background-dark min-h-screen pb-safe">
                <header className="sticky top-0 z-20 flex items-center justify-between p-4 bg-background-light/95 dark:bg-background-dark/95 backdrop-blur-md border-b border-gray-200 dark:border-white/5">
                    <div className="flex items-center gap-3">
                        <button onClick={() => setView('list')} aria-label="Close global settings" className="p-1 rounded-full hover:bg-black/5 dark:hover:bg-white/10">
                            <span className="material-symbols-outlined text-slate-900 dark:text-white">close</span>
                        </button>
                        <h1 className="text-lg font-bold">Global Settings</h1>
                    </div>
                    <button
                        onClick={saveGlobalSettings}
                        disabled={saving}
                        className="text-primary font-bold text-sm disabled:opacity-50 disabled:pointer-events-none flex items-center gap-2"
                    >
                        {saving && <span className="size-4 border-2 border-current border-t-transparent rounded-full animate-spin"></span>}
                        {saving ? 'Saving...' : 'Save'}
                    </button>
                </header>
                {saveError && (
                    <div className="mx-4 mt-3 p-3 bg-red-500/10 border border-red-500/30 text-red-400 text-sm rounded-lg">
                        {saveError}
                    </div>
                )}
                <main className="p-4 space-y-6">
                    <section className="space-y-4">
                        <h2 className="text-sm font-bold uppercase tracking-wider text-primary">GitHub</h2>
                        <div className="space-y-2">
                            <label htmlFor="global-token" className="text-xs text-gray-500">Global GitHub Personal Access Token (PAT)</label>
                            <input
                                id="global-token"
                                value={globalForm.globalGithubToken || ''}
                                onChange={(e) => setGlobalForm({ ...globalForm, globalGithubToken: e.target.value })}
                                type="password"
                                placeholder="ghp_..."
                                maxLength={512}
                                className="w-full bg-white dark:bg-input-dark border-gray-200 dark:border-white/10 rounded-lg px-4 py-3 text-sm focus:ring-primary focus:border-primary text-slate-900 dark:text-white"
                            />
                            <p className="text-[10px] text-gray-500">Used for repositories that disable per-repo tokens.</p>
                        </div>
                    </section>
                </main>
            </div>
        );
    }

    return (
        <div className="bg-background-light dark:bg-background-dark min-h-screen pb-safe">
            <header className="sticky top-0 z-20 flex items-center justify-between p-4 bg-background-light/95 dark:bg-background-dark/95 backdrop-blur-md border-b border-gray-200 dark:border-white/5">
                <div className="flex items-center gap-3">
                    <button onClick={() => setView('list')} aria-label="Close configuration" className="p-1 rounded-full hover:bg-black/5 dark:hover:bg-white/10">
                        <span className="material-symbols-outlined text-slate-900 dark:text-white">close</span>
                    </button>
                    <h1 className="text-lg font-bold">{activeRepoId ? 'Edit Repository' : 'Add Repository'}</h1>
                </div>
                <div className="flex items-center gap-2">
                    {activeRepoId && (
                        <button
                            onClick={deleteRepo}
                            disabled={saving}
                            className="text-red-500 font-bold text-sm disabled:opacity-50 disabled:pointer-events-none flex items-center gap-1 border border-red-500/40 rounded-md px-2 py-1"
                        >
                            <span className="material-symbols-outlined text-base">delete</span>
                            Delete
                        </button>
                    )}
                    <button
                        onClick={saveRepo}
                        disabled={saving}
                        className="text-primary font-bold text-sm disabled:opacity-50 disabled:pointer-events-none flex items-center gap-2"
                    >
                        {saving && <span className="size-4 border-2 border-current border-t-transparent rounded-full animate-spin"></span>}
                        {saving ? 'Saving...' : 'Save'}
                    </button>
                </div>
            </header>

            {saveError && (
                <div className="mx-4 mt-3 p-3 bg-red-500/10 border border-red-500/30 text-red-400 text-sm rounded-lg">
                    {saveError}
                </div>
            )}

            <main className="p-4 space-y-6">
                <section className="space-y-4">
                    <h2 className="text-sm font-bold uppercase tracking-wider text-primary">GitHub Details</h2>
                    <div className="space-y-3">
                        <div className="space-y-1">
                            <label htmlFor="repo-display-name" className="text-xs text-gray-500">Display Name</label>
                            {/* SECURITY: Enforce length limit to prevent potential DoS */}
                            <input id="repo-display-name" value={formData.displayName} onChange={e => setFormData({...formData, displayName: e.target.value})} type="text" maxLength={100} className="w-full bg-white dark:bg-input-dark border-gray-200 dark:border-white/10 rounded-lg px-4 py-3 text-sm focus:ring-primary focus:border-primary text-slate-900 dark:text-white" autoFocus />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1">
                                <label htmlFor="repo-owner" className="text-xs text-gray-500">Owner</label>
                                {/* SECURITY: Enforce length limit (GitHub username max 39 chars) */}
                                <input id="repo-owner" value={formData.owner} onChange={e => setFormData({...formData, owner: e.target.value})} type="text" maxLength={39} placeholder="org" className="w-full bg-white dark:bg-input-dark border-gray-200 dark:border-white/10 rounded-lg px-4 py-3 text-sm focus:ring-primary focus:border-primary text-slate-900 dark:text-white" />
                            </div>
                            <div className="space-y-1">
                                <label htmlFor="repo-name" className="text-xs text-gray-500">Repo Name</label>
                                {/* SECURITY: Enforce length limit (GitHub repo name max 100 chars) */}
                                <input id="repo-name" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} type="text" maxLength={100} placeholder="repo" className="w-full bg-white dark:bg-input-dark border-gray-200 dark:border-white/10 rounded-lg px-4 py-3 text-sm focus:ring-primary focus:border-primary text-slate-900 dark:text-white" />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <div className="flex items-center justify-between">
                                <label htmlFor="repo-token-toggle" className="text-xs text-gray-500 cursor-pointer">Use repo-specific PAT</label>
                                <button
                                    id="repo-token-toggle"
                                    role="switch"
                                    aria-checked={useCustomToken}
                                    aria-label="Use repo-specific PAT"
                                    onClick={() => setFormData({ ...formData, useCustomToken: !useCustomToken })}
                                    className={`w-12 h-6 rounded-full p-1 transition-colors ${useCustomToken ? 'bg-primary' : 'bg-gray-300'}`}
                                    type="button"
                                >
                                    <div className={`w-4 h-4 bg-white rounded-full transition-transform ${useCustomToken ? 'translate-x-6' : ''}`}></div>
                                </button>
                            </div>
                            {useCustomToken ? (
                                <>
                                    <label htmlFor="repo-token" className="text-xs text-gray-500">GitHub Personal Access Token (PAT)</label>
                                    {/* SECURITY: Enforce length limit to prevent large payload injection */}
                                    <input id="repo-token" value={formData.githubToken || ''} onChange={e => setFormData({...formData, githubToken: e.target.value})} type="password" maxLength={512} placeholder="ghp_..." className="w-full bg-white dark:bg-input-dark border-gray-200 dark:border-white/10 rounded-lg px-4 py-3 text-sm focus:ring-primary focus:border-primary text-slate-900 dark:text-white" />
                                    <p className="text-[10px] text-gray-500">Used for reading/writing to this repository.</p>
                                </>
                            ) : (
                                <div className="rounded-lg border border-gray-200 dark:border-white/10 bg-white/60 dark:bg-input-dark px-3 py-2 text-xs text-gray-500">
                                    Using global GitHub token. {globalSettings?.globalGithubToken ? 'Global token is set.' : 'Global token is not set yet.'}
                                </div>
                            )}
                        </div>
                    </div>
                </section>

                <div className="h-px bg-gray-200 dark:bg-white/5"></div>

                <section className="space-y-4">
                    <div className="flex justify-between items-center">
                        <h2 className="text-sm font-bold uppercase tracking-wider text-primary">Apps & Builds</h2>
                        <button onClick={addApp} className="text-xs flex items-center gap-1 bg-black/5 dark:bg-white/5 px-2 py-1 rounded text-slate-900 dark:text-white hover:bg-black/10 dark:hover:bg-white/10">
                            <span className="material-symbols-outlined text-sm">add</span> Add App
                        </button>
                    </div>
                    
                    {formData.apps?.map((app, idx) => (
                        <div key={idx} className="p-4 bg-white dark:bg-surface-dark rounded-xl border border-gray-200 dark:border-white/5 space-y-3 relative group">
                            <button onClick={() => removeApp(idx)} aria-label="Delete app" className="absolute top-2 right-2 p-1 rounded hover:bg-red-500/10 text-gray-400 hover:text-red-500">
                                <span className="material-symbols-outlined text-lg">delete</span>
                            </button>
                            <div className="grid grid-cols-2 gap-3 pr-6">
                                <div className="space-y-1">
                                    <label htmlFor={`app-name-${idx}`} className="text-[10px] uppercase text-gray-500">App Name</label>
                                    <input id={`app-name-${idx}`} value={app.name} onChange={e => updateApp(idx, 'name', e.target.value)} type="text" maxLength={50} className="w-full bg-background-light dark:bg-background-dark border-transparent rounded px-2 py-1.5 text-sm text-slate-900 dark:text-white" />
                                </div>
                                <div className="space-y-1">
                                    <label htmlFor={`app-platform-${idx}`} className="text-[10px] uppercase text-gray-500">Platform</label>
                                    <select id={`app-platform-${idx}`} value={app.platform} onChange={e => updateApp(idx, 'platform', e.target.value as any)} className="w-full bg-background-light dark:bg-background-dark border-transparent rounded px-2 py-1.5 text-sm text-slate-900 dark:text-white">
                                        <option value="android">Android</option>
                                        <option value="ios">iOS</option>
                                        <option value="web">Web</option>
                                    </select>
                                </div>
                            </div>
                            <div className="space-y-1">
                                <label htmlFor={`app-url-${idx}`} className="text-[10px] uppercase text-gray-500">Test URL (Play Store/TestFlight)</label>
                                <input id={`app-url-${idx}`} value={app.playStoreUrl || ''} onChange={e => updateApp(idx, 'playStoreUrl', e.target.value)} type="text" placeholder="https://..." maxLength={2048} className="w-full bg-background-light dark:bg-background-dark border-transparent rounded px-2 py-1.5 text-sm text-slate-900 dark:text-white" />
                            </div>
                            <div className="space-y-1">
                                <label htmlFor={`app-build-${idx}`} className="text-[10px] uppercase text-gray-500">Current Build #</label>
                                <input id={`app-build-${idx}`} value={app.buildNumber} onChange={e => updateApp(idx, 'buildNumber', e.target.value)} type="text" maxLength={20} className="w-24 bg-background-light dark:bg-background-dark border-transparent rounded px-2 py-1.5 text-sm font-mono font-bold text-slate-900 dark:text-white" />
                            </div>
                        </div>
                    ))}
                </section>
            </main>
        </div>
    );
};

export default ConfigurationPage;
