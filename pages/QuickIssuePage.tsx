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

const QuickIssuePage = ({ repos, globalSettings }: { repos: Repository[]; globalSettings: GlobalSettings }) => {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const repoId = searchParams.get('repo');
    const buildParam = searchParams.get('build') || '';
    const repo = repos.find(r => r.id === repoId) || repos[0];
    const token = repo ? resolveGithubToken(repo, globalSettings) : '';
    const [title, setTitle] = useState('');
    const [desc, setDesc] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [buildNumber, setBuildNumber] = useState(buildParam || repo?.apps[0]?.buildNumber || '');
    const autoFixAvailable = typeof window !== 'undefined' && Boolean((window as any).QAVT_AUTO_FIX?.issueCreated);
    const autoFixToggleAvailable = typeof window !== 'undefined' && typeof (window as any).QAVT_AUTO_FIX?.setEnabled === 'function';
    const [autoFixEnabled, setAutoFixEnabled] = useState(() => {
        if (typeof window === 'undefined') return false;
        return Boolean((window as any).QAVT_AUTO_FIX?.enabled);
    });

    useEffect(() => {
        setBuildNumber(buildParam || repo?.apps[0]?.buildNumber || '');
    }, [buildParam, repo?.id, repo?.apps]);

    useEffect(() => {
        if (!autoFixAvailable || typeof window === 'undefined') return;
        const handler = (event: Event) => {
            const detail = (event as CustomEvent).detail as { enabled?: boolean } | undefined;
            setAutoFixEnabled(Boolean(detail?.enabled));
        };
        window.addEventListener('qavt-auto-fix-changed', handler);
        setAutoFixEnabled(Boolean((window as any).QAVT_AUTO_FIX?.enabled));
        return () => window.removeEventListener('qavt-auto-fix-changed', handler);
    }, [autoFixAvailable]);

    const handleAutoFixToggle = (nextEnabled: boolean) => {
        setAutoFixEnabled(nextEnabled);
        if (!autoFixToggleAvailable) return;
        try {
            (window as any).QAVT_AUTO_FIX.setEnabled(nextEnabled);
        } catch (notifyError) {
            console.warn('Failed to update auto-fix state', notifyError);
        }
    };

    const handleSubmit = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        if (!repo || !token) {
            alert("No GitHub token configured. Add a global or repo token.");
            return;
        }
        setIsSubmitting(true);
        try {
            githubService.initialize(token);
            const cleanTitle = sanitizeInput(title, 256);
            const cleanDesc = sanitizeInput(desc, 5000);
            const created = await githubService.createIssue(repo.id, { title: cleanTitle, description: cleanDesc, labels: [] }, repo.owner, repo.name);
            const tag = (buildNumber || '').trim();
            if (tag) {
                try {
                    await githubService.addComment(repo.owner, repo.name, created.number, `open v${tag}`);
                } catch (commentError) {
                    console.error('Failed to add build comment', commentError);
                    alert("Issue created, but failed to add the build comment.");
                }
            }
            if (autoFixAvailable && autoFixEnabled) {
                try {
                    const payload = new URLSearchParams({
                        repoId: repo.id,
                        repoOwner: repo.owner,
                        repoName: repo.name,
                        issueNumber: created.number.toString(),
                        title: created.title || cleanTitle,
                        description: cleanDesc || '',
                        buildNumber: tag
                    }).toString();
                    (window as any).QAVT_AUTO_FIX.issueCreated(payload);
                } catch (notifyError) {
                    console.warn('Failed to notify auto-fix bridge', notifyError);
                }
            }
            setTitle('');
            setDesc('');
            alert("Issue created successfully!");
        } catch (e) {
            alert("Failed to create issue.");
        } finally {
            setIsSubmitting(false);
        }
    };
    // ... Simplified render for brevity, assuming standard overlay UI ...
     return (
        <div className="bg-transparent h-screen w-full relative">
            <div onClick={() => navigate(-1)} className="absolute inset-0 bg-black/60 backdrop-blur-sm z-10"></div>
            <div className="absolute bottom-0 left-0 right-0 z-20 flex flex-col h-[90vh] bg-surface-dark rounded-t-[32px] shadow-2xl border-t border-white/10 animate-slide-up">
                 <div className="sticky top-0 z-30 bg-surface-dark border-b border-white/10">
                      <div className="w-full flex justify-center pt-4 pb-2"><div className="w-14 h-1.5 bg-gray-600/40 rounded-full"></div></div>
                      <div className="px-6 py-2 flex justify-between items-center">
                          <div>
                              <h2 className="text-white text-2xl font-bold">New Issue</h2>
                              {autoFixAvailable && (
                                  <div className="mt-2 flex items-center gap-2 text-[11px] text-gray-400">
                                      <span>Auto-fix on submit</span>
                                      <button
                                          type="button"
                                          role="switch"
                                          aria-checked={autoFixEnabled}
                                          aria-label="Enable auto-fix on submit"
                                          onClick={() => handleAutoFixToggle(!autoFixEnabled)}
                                          className={`relative inline-flex h-5 w-9 items-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface-dark ${
                                              autoFixEnabled ? 'bg-primary/90' : 'bg-white/15'
                                          }`}
                                      >
                                          <span
                                              className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                                                  autoFixEnabled ? 'translate-x-4' : 'translate-x-1'
                                              }`}
                                          />
                                      </button>
                                      <span>{autoFixEnabled ? 'On' : 'Off'}</span>
                                  </div>
                              )}
                          </div>
                          <button onClick={() => navigate(-1)} aria-label="Close" className="size-10 rounded-full bg-white/5 flex items-center justify-center text-white">
                              <span className="material-symbols-outlined">close</span>
                          </button>
                      </div>
                 </div>
                 <div className="flex-1 overflow-y-auto scroll-smooth">
                 <form onSubmit={handleSubmit} className="p-6 space-y-4">
                      <div className="space-y-1">
                          <label htmlFor="quick-issue-build" className="text-xs uppercase font-bold text-gray-500">Found in Build</label>
                          <input
                              id="quick-issue-build"
                              value={buildNumber}
                              onChange={(e) => setBuildNumber(e.target.value)}
                              className="w-full bg-input-dark rounded-xl px-4 py-3 text-white font-mono text-sm focus:ring-primary focus:border-primary"
                              placeholder="e.g. 10"
                              maxLength={20}
                          />
                      </div>
                      <div className="space-y-1">
                          <label htmlFor="quick-issue-title" className="text-xs uppercase font-bold text-gray-500">Title</label>
                          {/* SECURITY: Enforce length limit (GitHub issue title max 256 chars) */}
                          <input id="quick-issue-title" value={title} onChange={e=>setTitle(e.target.value)} maxLength={256} className="w-full bg-input-dark rounded-xl px-4 py-4 text-white text-lg focus:ring-primary focus:border-primary" placeholder="Title" autoFocus required />
                      </div>
                      <div className="space-y-1">
                          <label htmlFor="quick-issue-desc" className="text-xs uppercase font-bold text-gray-500">Description</label>
                          {/* SECURITY: Enforce length limit (GitHub issue body max 65536 chars) */}
                          <textarea id="quick-issue-desc" value={desc} onChange={e=>setDesc(e.target.value)} maxLength={65536} className="w-full bg-input-dark rounded-xl p-4 text-white min-h-[200px] focus:ring-primary focus:border-primary" placeholder="Description"></textarea>
                      </div>
                      <button type="submit" disabled={!title || isSubmitting} className="w-full bg-primary h-14 rounded-xl font-bold text-black disabled:opacity-50">{isSubmitting ? 'Submitting...' : 'Submit'}</button>
                 </form>
                 </div>
            </div>
        </div>
    );
};

export default QuickIssuePage;
