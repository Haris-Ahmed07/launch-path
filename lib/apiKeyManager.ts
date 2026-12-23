// Stores a visitor's own Gemini API key in the browser. The site's own key
// lives only on the server (GOOGLE_API_KEY) and never reaches this module.
const API_KEY_STORAGE_KEY = 'geminiApiKey';
const MIN_API_KEY_LENGTH = 20;

const isValidApiKeyFormat = (key: string | null | undefined): key is string =>
  !!key && key.length >= MIN_API_KEY_LENGTH && !/\s/.test(key);

export interface ApiKeyManager {
  saveApiKey: (key: string) => void;
  getApiKey: () => string | null;
  clearApiKey: () => void;
}

export const saveApiKey = (key: string): void => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(API_KEY_STORAGE_KEY, key.trim());
  } catch (error) {
    console.error('Error saving API key:', error);
  }
};

export const getApiKey = (): string | null => {
  if (typeof window === 'undefined') return null;
  try {
    const key = localStorage.getItem(API_KEY_STORAGE_KEY);
    return isValidApiKeyFormat(key) ? key : null;
  } catch (error) {
    console.error('Error getting API key:', error);
    return null;
  }
};

export const clearApiKey = (): void => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(API_KEY_STORAGE_KEY);
  } catch (error) {
    console.error('Error clearing API key:', error);
  }
};

export const apiKeyManager: ApiKeyManager = {
  saveApiKey,
  getApiKey,
  clearApiKey,
};

export default apiKeyManager;
