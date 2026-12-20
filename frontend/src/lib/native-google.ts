import {
  GoogleSignin,
  isCancelledResponse,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes
} from '@react-native-google-signin/google-signin';

export type NativeGoogleResult =
  | {status: 'success'; idToken: string}
  | {status: 'cancelled'};

let configuredFor: string | null = null;

function ensureConfigured(webClientId: string): void {
  if (configuredFor === webClientId) return;
  GoogleSignin.configure({
    webClientId,
    offlineAccess: false
  });
  configuredFor = webClientId;
}

export async function signInWithNativeGoogle(webClientId: string): Promise<NativeGoogleResult> {
  if (!webClientId || !/^[\w.-]+\.apps\.googleusercontent\.com$/.test(webClientId)) {
    throw new Error('Set EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID to your Google Web application Client ID.');
  }
  ensureConfigured(webClientId);
  try {
    await GoogleSignin.hasPlayServices({showPlayServicesUpdateDialog: true});
    const response = await GoogleSignin.signIn();
    if (isCancelledResponse(response)) {
      return {status: 'cancelled'};
    }
    if (!isSuccessResponse(response)) {
      return {status: 'cancelled'};
    }
    const idToken = response.data.idToken;
    if (!idToken) {
      throw new Error('Google sign-in did not return an ID token. Verify your Web Client ID and Android SHA-1.');
    }
    return {status: 'success', idToken};
  } catch (err) {
    if (isErrorWithCode(err)) {
      if (err.code === statusCodes.SIGN_IN_CANCELLED) {
        return {status: 'cancelled'};
      }
      if (err.code === statusCodes.IN_PROGRESS) {
        return {status: 'cancelled'};
      }
      if (err.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        throw new Error('Google Play Services is unavailable or needs an update on this device.');
      }
    }
    throw err instanceof Error ? err : new Error('Google sign-in failed. Please try again.');
  }
}

export async function signOutNativeGoogle(): Promise<void> {
  try {
    if (configuredFor) {
      await GoogleSignin.signOut();
    }
  } catch {
    // Ignore native sign-out errors so Supabase sign-out always completes.
  }
}
