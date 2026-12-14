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

const HomePage = ({
    repos,
    user,
    globalSettings,
    onNotesClick
}: {
    repos: Repository[],
    user: User,
    globalSettings: GlobalSettings,
    onNotesClick: () => void
}) => {
    const [repoStats, setRepoStats] = useState<Record<string, { issues: number; prs: number }>>({});
    const [repoStatsError, setRepoStatsError] = useState<Record<string, string>>({});

    useEffect(() => {
        let isMounted = true;
        const fetchStats = async () => {
            const stats: Record<string, { issues: number; prs: number }> = {};
            const errors: Record<string, string> = {};

            await Promise.all(repos.map(async (repo) => {
                const token = resolveGithubToken(repo, globalSettings);
                if (!token) {
                    errors[repo.id] = 'Missing GitHub token.';
                    return;
                }

                try {
                    // Use optimized repository stats fetch (combines repos.get and search)
                    const { issues, prs } = await githubService.getRepositoryStats(repo.owner, repo.name, token);
                    stats[repo.id] = { issues, prs };
                } catch (error) {
                    console.error(`Failed to fetch stats for ${repo.owner}/${repo.name}`, error);
                    errors[repo.id] = describeGithubError(error);
                }
            }));

            if (isMounted) {
                setRepoStats(stats);
                setRepoStatsError(errors);
            }
        };

        if (repos.length > 0) {
            fetchStats();
        } else {
            setRepoStats({});
            setRepoStatsError({});
        }

        return () => {
            isMounted = false;
        };
    }, [repos, globalSettings]);

    return (
        <div className="relative flex h-full min-h-screen w-full flex-col overflow-hidden pb-20">
            <header className="sticky top-0 z-10 flex items-center justify-between bg-background-light/95 dark:bg-background-dark/95 backdrop-blur-md p-4 pb-2 border-b border-gray-200 dark:border-white/5">
                <div className="flex items-center gap-3">
                    <button className="relative group cursor-pointer rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background-light dark:focus-visible:ring-offset-background-dark" onClick={() => { void signOut(auth); }} aria-label="Sign out" title="Sign out">
                        <img src={user.photoURL || `https://ui-avatars.com/api/?name=${user.email}`} className="size-10 rounded-full border-2 border-transparent hover:border-primary transition-colors bg-surface-dark" alt="Profile" />
                        <div className="absolute bottom-0 right-0 size-3 bg-primary rounded-full border-2 border-background-light dark:border-background-dark"></div>
                    </button>
                    <div>
                        <h2 className="text-xl font-bold leading-tight tracking-tight">My Projects</h2>
                        <p className="text-xs text-gray-500 dark:text-gray-400 font-medium truncate max-w-[150px]">{user.email}</p>
                    </div>
                </div>
                <Link to="/config" aria-label="Add new repository" className="flex items-center justify-center size-10 rounded-full bg-white/5 hover:bg-white/10 text-primary border border-primary/20 transition-all">
                    <span className="material-symbols-outlined font-bold">add_link</span>
                </Link>
            </header>

            <main className="flex-1 flex flex-col gap-5 p-4">
                {repos.length === 0 ? (
                    <div className="text-center py-20 opacity-60">
                         <span className="material-symbols-outlined text-6xl mb-4">move_to_inbox</span>
                         <p className="text-lg font-bold">No Projects Found</p>
                         <p className="text-sm">Go to Config to add your first repo.</p>
                    </div>
                ) : (
                    repos.map(repo => (
                        <div key={repo.id} className="group flex flex-col gap-0 rounded-xl glass-card shadow-md hover:shadow-lg transition-shadow overflow-hidden">
                            <div className="p-3 flex items-start justify-between">
                                <div className="flex flex-col gap-0.5">
                                    <div className="flex items-center gap-2 text-gray-400 mb-1">
                                        <span className="material-symbols-outlined text-sm">folder_open</span>
                                        <span className="text-xs font-medium uppercase tracking-wider">{repo.apps[0]?.platform || 'Generic'}</span>
                                    </div>
                                    <h3 className="text-lg font-bold leading-tight group-hover:text-primary transition-colors">
                                        {repo.displayName || repo.name}
                                        <span className="text-xs font-normal text-gray-500 ml-2">({repo.owner}/{repo.name})</span>
                                    </h3>
                                    <div className="flex items-center gap-2 mt-0.5">
                                        <span className="relative flex h-2 w-2">
                                            <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
                                        </span>
                                        <p className="text-primary text-xs font-bold">Build #{repo.apps[0]?.buildNumber}</p>
                                    </div>
                                    <div className="flex items-center gap-3 text-[11px] text-gray-500 dark:text-gray-400 mt-1">
                                        <span>Issues: <span className="font-semibold text-slate-900 dark:text-white">{repoStats[repo.id]?.issues ?? '—'}</span></span>
                                        <span>PRs: <span className="font-semibold text-slate-900 dark:text-white">{repoStats[repo.id]?.prs ?? '—'}</span></span>
                                    </div>
                                    {repoStatsError[repo.id] && (
                                        <p className="mt-1 text-[10px] text-red-500 dark:text-red-400">
                                            {repoStatsError[repo.id]}
                                        </p>
                                    )}
                                </div>
                                <Link to={`/dashboard?repo=${repo.id}`} aria-label="View repository dashboard" className="flex items-center justify-center size-10 rounded-full bg-gray-100 dark:bg-surface-dark-lighter backdrop-blur-sm text-primary">
                                    <span className="material-symbols-outlined">arrow_forward</span>
                                </Link>
                            </div>
                        </div>
                    ))
                )}
            </main>
            <BottomNav onNotesClick={onNotesClick} />
        </div>
    );
};

export default HomePage;
