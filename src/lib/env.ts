/** Environment flags shared across the app. */
/** True when no backend is configured — dev/preview runs against the in-browser mock. */
export const mockEnabled = !import.meta.env.VITE_API_URL;
