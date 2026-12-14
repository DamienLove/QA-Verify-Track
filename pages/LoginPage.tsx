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

const LoginPage = () => {
    const [isLogin, setIsLogin] = useState(true);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleAuth = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            if (isLogin) {
                await signInWithEmailAndPassword(auth, email, password);
            } else {
                await createUserWithEmailAndPassword(auth, email, password);
            }
        } catch (err: any) {
            setError(err.message.replace('Firebase: ', ''));
        } finally {
            setLoading(false);
        }
    };

    const handleGoogle = async () => {
        try {
            await firebaseService.signInWithGoogle();
        } catch (err: any) {
            setError(err.message);
        }
    };

    return (
        <div className="min-h-screen bg-background-dark flex items-center justify-center p-6">
            <div className="w-full max-w-sm space-y-8 animate-fade-in">
                <div className="text-center space-y-2">
                    <div className="inline-flex items-center justify-center size-16 rounded-2xl bg-primary/20 text-primary mb-4 shadow-[0_0_15px_var(--color-primary)]">
                        <span className="material-symbols-outlined text-4xl">monitor_heart</span>
                    </div>
                    <h1 className="text-3xl font-bold text-white tracking-tight">QA Verify & Track</h1>
                    <p className="text-gray-400">Sync your testing workflow across all devices.</p>
                </div>

                <div className="bg-surface-dark p-6 rounded-2xl border border-white/5 space-y-6">
                    {error && <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-400 text-sm rounded-lg">{error}</div>}
                    
                    <form onSubmit={handleAuth} className="space-y-4">
                        <div className="space-y-1">
                            <label htmlFor="email" className="text-xs uppercase font-bold text-gray-500">Email</label>
                            <input id="email" value={email} onChange={e=>setEmail(e.target.value)} type="email" required maxLength={254} className="w-full bg-input-dark border-transparent rounded-lg p-3 text-white focus:ring-primary focus:border-primary" placeholder="qa@acme.inc" />
                        </div>
                        <div className="space-y-1">
                            <label htmlFor="password" className="text-xs uppercase font-bold text-gray-500">Password</label>
                            <input id="password" value={password} onChange={e=>setPassword(e.target.value)} type="password" required maxLength={128} className="w-full bg-input-dark border-transparent rounded-lg p-3 text-white focus:ring-primary focus:border-primary" placeholder="••••••••" />
                        </div>
                        <button disabled={loading} className="w-full bg-primary text-black font-bold h-12 rounded-lg hover:bg-primary-hover transition-colors disabled:opacity-50">
                            {loading ? 'Processing...' : (isLogin ? 'Sign In' : 'Create Account')}
                        </button>
                    </form>

                    <div className="relative">
                        <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-white/10"></div></div>
                        <div className="relative flex justify-center text-xs uppercase"><span className="bg-surface-dark px-2 text-gray-500">Or continue with</span></div>
                    </div>

                    <button onClick={handleGoogle} className="w-full bg-white text-black font-bold h-12 rounded-lg hover:bg-gray-100 transition-colors flex items-center justify-center gap-2">
                         <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" className="w-5 h-5" alt="Google" />
                         Google
                    </button>

                    <div className="text-center">
                        <button onClick={() => setIsLogin(!isLogin)} className="text-primary text-sm hover:underline">
                            {isLogin ? "Need an account? Sign up" : "Already have an account? Sign in"}
                        </button>
                    </div>
                </div>

            </div>
        </div>
    );
};

export default LoginPage;
