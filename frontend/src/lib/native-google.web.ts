export type NativeGoogleResult =
  | {status: 'success'; idToken: string}
  | {status: 'cancelled'};

export async function signInWithNativeGoogle(_webClientId: string): Promise<NativeGoogleResult> {
  void _webClientId;
  throw new Error('Native Google Sign-In is only available on Android and iOS.');
}

export async function signOutNativeGoogle(): Promise<void> {
  // No-op on web.
}
