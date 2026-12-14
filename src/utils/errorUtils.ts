import { Alert, Platform } from 'react-native';

const FIREBASE_ERROR_MESSAGES: Record<string, string> = {
  'permission-denied': 'You do not have permission to perform this action.',
  unavailable: 'Service is temporarily unavailable. Please check your connection and try again.',
  'network-request-failed': 'Network error. Please check your internet connection.',
  'auth/network-request-failed': 'Network error. Please check your internet connection.',
  'auth/too-many-requests': 'Too many attempts. Please wait a moment and try again.',
  'auth/user-disabled': 'This account has been disabled.',
  'auth/user-not-found': 'No account found with those credentials.',
  'auth/wrong-password': 'Incorrect password. Please try again.',
  'auth/invalid-credential': 'Invalid email/IGN or password.',
  'auth/invalid-email': 'Please enter a valid email address.',
  'auth/email-already-in-use': 'This email address is already in use.',
  'auth/weak-password': 'Password must be at least 6 characters.',
  unauthenticated: 'Your session has expired. Please sign in again.',
  'not-found': 'The requested record could not be found.',
  'deadline-exceeded': 'The request timed out. Please try again.',
};

/**
 * Extracts a user-friendly error message from an unknown thrown value or Firebase error.
 */
export function getErrorMessage(
  err: unknown,
  fallback = 'An unexpected error occurred. Please try again.'
): string {
  if (!err) return fallback;

  if (typeof err === 'string') {
    return err.trim() || fallback;
  }

  if (typeof err === 'object') {
    const maybeErr = err as { code?: unknown; message?: unknown };
    if (typeof maybeErr.code === 'string' && FIREBASE_ERROR_MESSAGES[maybeErr.code]) {
      return FIREBASE_ERROR_MESSAGES[maybeErr.code];
    }
    if (typeof maybeErr.message === 'string' && maybeErr.message.trim()) {
      return maybeErr.message;
    }
  }

  return fallback;
}

/**
 * Displays an alert dialog on native platforms and window.alert on web.
 */
export function showAlert(title: string, message: string): void {
  if (Platform.OS === 'web') {
    window.alert(`${title}: ${message}`);
    return;
  }
  Alert.alert(title, message);
}

/**
 * Displays a confirmation dialog on native platforms and window.confirm on web.
 */
export function showConfirm(options: {
  title: string;
  message: string;
  confirmText?: string;
  destructive?: boolean;
  onConfirm: () => void | Promise<void>;
}): void {
  const { title, message, confirmText = 'Confirm', destructive = false, onConfirm } = options;

  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${message}`)) {
      void onConfirm();
    }
    return;
  }

  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    {
      text: confirmText,
      style: destructive ? 'destructive' : 'default',
      onPress: () => {
        void onConfirm();
      },
    },
  ]);
}
