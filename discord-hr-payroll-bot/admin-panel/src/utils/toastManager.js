/**
 * Toast Manager - Prevents duplicate toast messages and provides centralized error handling
 */
import toast from 'react-hot-toast';

// Track recently shown toast messages to prevent duplicates
const recentToasts = new Map();
const TOAST_COOLDOWN = 5000; // 5 seconds cooldown for same message

// Clean up old entries periodically
setInterval(() => {
  const now = Date.now();
  for (const [key, timestamp] of recentToasts.entries()) {
    if (now - timestamp > TOAST_COOLDOWN) {
      recentToasts.delete(key);
    }
  }
}, 10000);

/**
 * Check if a toast with this message was recently shown
 */
const wasRecentlyShown = (message) => {
  const key = message.toLowerCase().trim();
  const lastShown = recentToasts.get(key);
  if (lastShown && Date.now() - lastShown < TOAST_COOLDOWN) {
    return true;
  }
  recentToasts.set(key, Date.now());
  return false;
};

/**
 * Show an error toast (with deduplication)
 */
export const showError = (message, options = {}) => {
  // Skip if no message
  if (!message) return;
  
  // Normalize the message
  const normalizedMessage = String(message).trim();
  
  // Skip generic network errors that happen when server is down
  const suppressedMessages = [
    'network error',
    'failed to fetch',
    'network request failed',
    'err_connection_refused',
    'econnrefused',
    'timeout',
    'request aborted',
  ];
  
  const lowerMessage = normalizedMessage.toLowerCase();
  if (suppressedMessages.some(m => lowerMessage.includes(m))) {
    console.warn('API Error (suppressed toast):', normalizedMessage);
    return;
  }
  
  // Check for duplicates
  if (wasRecentlyShown(normalizedMessage)) {
    return;
  }
  
  toast.error(normalizedMessage, {
    duration: 4000,
    ...options,
  });
};

/**
 * Show a success toast (with deduplication)
 */
export const showSuccess = (message, options = {}) => {
  if (!message) return;
  
  const normalizedMessage = String(message).trim();
  
  if (wasRecentlyShown(normalizedMessage)) {
    return;
  }
  
  toast.success(normalizedMessage, {
    duration: 3000,
    ...options,
  });
};

/**
 * Show an info toast
 */
export const showInfo = (message, options = {}) => {
  if (!message) return;
  
  const normalizedMessage = String(message).trim();
  
  if (wasRecentlyShown(normalizedMessage)) {
    return;
  }
  
  toast(normalizedMessage, {
    duration: 3000,
    icon: 'ℹ️',
    ...options,
  });
};

/**
 * Handle API errors and show appropriate toast
 * @param {Error} error - The error object from axios or fetch
 * @param {string} fallbackMessage - Fallback message if error doesn't have one
 * @param {boolean} silent - If true, don't show toast
 */
export const handleApiError = (error, fallbackMessage = 'An error occurred', silent = false) => {
  // Extract error message
  let message = fallbackMessage;
  
  if (error?.response?.data?.message) {
    message = error.response.data.message;
  } else if (error?.response?.data?.error) {
    message = error.response.data.error;
  } else if (error?.message) {
    // Check for network errors
    if (error.message === 'Network Error' || error.code === 'ERR_NETWORK') {
      console.warn('Network error - server may be down');
      if (!silent) {
        // Only show this once per session
        const networkErrorKey = 'network_error_shown';
        if (!sessionStorage.getItem(networkErrorKey)) {
          sessionStorage.setItem(networkErrorKey, 'true');
          showError('Unable to connect to server. Please check if the server is running.');
        }
      }
      return message;
    }
    message = error.message;
  }
  
  if (!silent) {
    showError(message);
  }
  
  return message;
};

/**
 * Clear the network error flag (call when connection is restored)
 */
export const clearNetworkErrorFlag = () => {
  sessionStorage.removeItem('network_error_shown');
};

export default {
  error: showError,
  success: showSuccess,
  info: showInfo,
  handleApiError,
  clearNetworkErrorFlag,
};
