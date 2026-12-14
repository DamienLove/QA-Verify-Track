// GitHub tokens live in sessionStorage: they survive a page reload in the same
// tab and are gone when the tab closes. They are never written to Firestore.

export const TOKEN_PREFIX = 'qavt_token_';

export const repoTokenKey = (repoId: string) => `${TOKEN_PREFIX}repo_${repoId}`;

export const GLOBAL_TOKEN_KEY = `${TOKEN_PREFIX}global`;

export const readSession = (key: string): string => {
  try {
    return sessionStorage.getItem(key) || '';
  } catch {
    return '';
  }
};

// Returns true when the value reached storage.
export const writeSession = (key: string, value?: string): boolean => {
  try {
    if (value) {
      sessionStorage.setItem(key, value);
    } else {
      sessionStorage.removeItem(key);
    }
    return true;
  } catch {
    // Storage can be blocked in private mode. The app still works with the token in memory.
    return false;
  }
};

// Drop tokens for repositories the user deleted.
export const pruneRepoTokens = (repoIds: string[]) => {
  try {
    Object.keys(sessionStorage)
      .filter((key) => key.startsWith(`${TOKEN_PREFIX}repo_`))
      .forEach((key) => {
        const repoId = key.slice(`${TOKEN_PREFIX}repo_`.length);
        if (!repoIds.includes(repoId)) sessionStorage.removeItem(key);
      });
  } catch {
    // Ignore blocked storage.
  }
};

// Remove every stored GitHub token. Used on sign-out and by the token migration.
export const clearTokens = () => {
  try {
    Object.keys(sessionStorage)
      .filter((key) => key.startsWith(TOKEN_PREFIX))
      .forEach((key) => sessionStorage.removeItem(key));
  } catch {
    // Ignore blocked storage.
  }
};
