import { initializeApp, type FirebaseOptions } from "firebase/app";
import { getAuth, GoogleAuthProvider, signInWithPopup } from "firebase/auth";
import {
    getFirestore,
    doc,
    setDoc,
    onSnapshot,
    runTransaction,
    type DocumentReference
} from "firebase/firestore";
import { getAnalytics, isSupported as isAnalyticsSupported } from "firebase/analytics";
import { GlobalSettings, Repository } from "../types";
import { GLOBAL_TOKEN_KEY, pruneRepoTokens, readSession, repoTokenKey, writeSession } from "../lib/tokenStore";

const firebaseConfig: FirebaseOptions = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

const stripRepoTokens = (repos: Repository[]): Repository[] =>
  repos.map((repo) => {
    const { githubToken, ...rest } = repo;
    return rest as Repository;
  });

const stripGlobalToken = (settings: GlobalSettings): GlobalSettings => {
  const { globalGithubToken, ...rest } = settings;
  return rest as GlobalSettings;
};

const hydrateRepoTokens = (repos: Repository[]): Repository[] =>
  repos.map((repo) => {
    const saved = readSession(repoTokenKey(repo.id));
    if (saved) return { ...repo, githubToken: saved };
    if (repo.githubToken) writeSession(repoTokenKey(repo.id), repo.githubToken);
    return repo;
  });

const hydrateGlobalToken = (settings: GlobalSettings): GlobalSettings => {
  const saved = readSession(GLOBAL_TOKEN_KEY);
  if (saved) return { ...settings, globalGithubToken: saved };
  if (settings.globalGithubToken) writeSession(GLOBAL_TOKEN_KEY, settings.globalGithubToken);
  return settings;
};

// Only delete a token from Firestore after it is safely in sessionStorage.
const repoTokensAreSaved = (repos: Repository[]): boolean =>
  repos.every((repo) => !repo.githubToken || readSession(repoTokenKey(repo.id)) === repo.githubToken);

const globalTokenIsSaved = (settings: GlobalSettings): boolean =>
  !settings.globalGithubToken || readSession(GLOBAL_TOKEN_KEY) === settings.globalGithubToken;

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();

// Analytics is optional; only initialize when supported (browser, not SSR)
isAnalyticsSupported().then((supported) => {
  if (supported) {
    getAnalytics(app);
  }
});

// One-time migration for documents written by older versions, which kept the
// token in Firestore. A transaction reads the latest document, so a save that
// happens at the same time cannot be overwritten by an older array.
const migrationsInFlight = new Set<string>();

const migrateRepoTokens = async (docRef: DocumentReference) => {
    if (migrationsInFlight.has(docRef.path)) return;
    migrationsInFlight.add(docRef.path);
    try {
        await runTransaction(db, async (transaction) => {
            const snapshot = await transaction.get(docRef);
            const data = snapshot.data();
            const repos: Repository[] = Array.isArray(data?.repos) ? data.repos : [];
            if (!repos.some((repo) => !!repo.githubToken)) return;
            transaction.set(docRef, { repos: stripRepoTokens(repos) }, { merge: true });
        });
    } catch (error) {
        console.error('Failed to remove stored tokens', error);
    } finally {
        migrationsInFlight.delete(docRef.path);
    }
};

const migrateGlobalToken = async (docRef: DocumentReference) => {
    const key = `${docRef.path}:global`;
    if (migrationsInFlight.has(key)) return;
    migrationsInFlight.add(key);
    try {
        await runTransaction(db, async (transaction) => {
            const snapshot = await transaction.get(docRef);
            const data = snapshot.data();
            const settings: GlobalSettings = data?.globalSettings || {};
            if (!settings.globalGithubToken) return;
            transaction.set(docRef, { globalSettings: stripGlobalToken(settings) }, { merge: true });
        });
    } catch (error) {
        console.error('Failed to remove stored global token', error);
    } finally {
        migrationsInFlight.delete(key);
    }
};

export const firebaseService = {
    // Auth
    signInWithGoogle: async () => {
        try {
            const result = await signInWithPopup(auth, googleProvider);
            return result.user;
        } catch (error) {
            console.error("Error signing in with Google", error);
            throw error;
        }
    },

    // Database Sync
    // Subscribe to the user's repository configuration
    subscribeToRepos: (userId: string, callback: (repos: Repository[]) => void) => {
        const docRef = doc(db, "user_settings", userId);
        return onSnapshot(docRef, (docSnap) => {
            if (!docSnap.exists()) {
                callback([]);
                return;
            }
            const data = docSnap.data();
            const storedRepos: Repository[] = Array.isArray(data.repos) ? data.repos : [];
            callback(hydrateRepoTokens(storedRepos));
            if (storedRepos.some((repo) => !!repo.githubToken) && repoTokensAreSaved(storedRepos)) {
                void migrateRepoTokens(docRef);
            }
        });
    },
    subscribeToGlobalSettings: (userId: string, callback: (settings: GlobalSettings) => void) => {
        const docRef = doc(db, "user_settings", userId);
        return onSnapshot(docRef, (docSnap) => {
            if (!docSnap.exists()) {
                callback({});
                return;
            }
            const data = docSnap.data();
            const storedSettings: GlobalSettings = data.globalSettings || {};
            callback(hydrateGlobalToken(storedSettings));
            if (storedSettings.globalGithubToken && globalTokenIsSaved(storedSettings)) {
                void migrateGlobalToken(docRef);
            }
        });
    },

    // Save repository configuration
    saveUserRepos: async (userId: string, repos: Repository[]) => {
        const docRef = doc(db, "user_settings", userId);
        repos.forEach((repo) => writeSession(repoTokenKey(repo.id), repo.githubToken));
        pruneRepoTokens(repos.map((repo) => repo.id));
        await setDoc(docRef, { repos: stripRepoTokens(repos) }, { merge: true });
    },
    saveGlobalSettings: async (userId: string, settings: GlobalSettings) => {
        const docRef = doc(db, "user_settings", userId);
        writeSession(GLOBAL_TOKEN_KEY, settings.globalGithubToken);
        await setDoc(docRef, { globalSettings: stripGlobalToken(settings) }, { merge: true });
    }
};
