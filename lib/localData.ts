import { clearTokens } from './tokenStore';

// Remove per-device data that must not stay after a user signs out.
export const clearUserLocalData = (userId?: string) => {
  try {
    if (userId) {
      localStorage.removeItem(`notes_${userId}`);
    }
  } catch {
    // Storage can be blocked. Nothing to clear in that case.
  }
  clearTokens();
};
