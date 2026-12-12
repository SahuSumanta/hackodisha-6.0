declare global {
  interface Window {
    TUNEKIT_API?: string;
  }
}
export const API_BASE: string = (typeof window !== 'undefined' && window.TUNEKIT_API) || 'http://localhost:3000/api';
