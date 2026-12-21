import {TurboModuleRegistry} from 'react-native';

export type NativeGoogleResult =
  | {status: 'success'; idToken: string}
  | {status: 'cancelled'};

type GoogleModule = typeof import('@react-native-google-signin/google-signin');

let configuredFor: string | null = null;
let cachedModule: GoogleModule | null = null;

function isNativeModuleAvailable(): boolean {
  try {
    return TurboModuleRegistry.get('RNGoogleSignin') != null;
  } catch {
    return false;
  }
}

function loadGoogleModule(): GoogleModule {
  if (!isNativeModuleAvailable()) {
    throw new Error(
      'Native Google Sign-In requires an installed Pitchmate APK (development or preview build), not Expo Go.'
    );
  }
  if (!cachedModule) {
    // Lazy require avoids crashing Expo Go at module evaluation time.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cachedModule = require('@react-native-google-signin/google-signin') as GoogleModule;
  }
  return cachedModule;
}

export async function signInWithNativeGoogle(webClientId: string): Promise<NativeGoogleResult> {
  if (!webClientId || !/^[\w.-]+\.apps\.googleusercontent\.com$/.test(webClientId)) {
    throw new Error('Set EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID to your Google Web application Client ID.');
  }
  const {GoogleSignin, isCancelledResponse, isErrorWithCode, isSuccessResponse, statusCodes} =
    loadGoogleModule();
  if (configuredFor !== webClientId) {
    GoogleSignin.configure({
      webClientId,
      offlineAccess: false
    });
    configuredFor = webClientId;
  }
  try {
    await GoogleSignin.hasPlayServices({showPlayServicesUpdateDialog: true});
    const response = await GoogleSignin.signIn();
    if (isCancelledResponse(response) || !isSuccessResponse(response)) {
      return {status: 'cancelled'};
    }
    const idToken = response.data.idToken;
    if (!idToken) {
      throw new Error('Google sign-in did not return an ID token. Verify your Web Client ID and Android SHA-1.');
    }
    return {status: 'success', idToken};
  } catch (err) {
    if (isErrorWithCode(err)) {
      if (err.code === statusCodes.SIGN_IN_CANCELLED || err.code === statusCodes.IN_PROGRESS) {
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
    if (configuredFor && cachedModule) {
      await cachedModule.GoogleSignin.signOut();
    }
  } catch {
    // Ignore native sign-out errors so Supabase sign-out always completes.
  }
}
