# Google OAuth — Pitchmate v0.9.0

Pitchmate uses Supabase Auth's browser-based OAuth authorization-code flow with PKCE, with native refresh/session storage in Expo SecureStore. No Google secret is in the Android/iOS/web bundle. Configure your **own new Pitchmate Supabase project**, not an unrelated application's database.

## 1. Google Cloud Console
1. Create/select your Google Cloud project. Configure the OAuth consent screen, including app name and support email. While testing an external consent screen, add your own Google account as a test user.
2. Create an OAuth Client ID of type **Web application**, because Google returns to Supabase's server-side OAuth endpoint. Use the exact callback shown on the Supabase Google provider settings page (normally `https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback`). Enter it under Authorized redirect URIs. It is NOT `pitchmate://auth-callback`.
3. Save the generated Client ID and Client Secret in the private setup env file below. Do not paste secrets into chat or commit them.

## 2. Configure hosted Supabase — choose one method

### Option A — preferred: private env + one-time setup script
From the extracted project root (Node 26.15.1):
```powershell
Copy-Item supabase/.env.example supabase/.env
```
On Mac/Linux: `cp supabase/.env.example supabase/.env`.

Fill in `supabase/.env`:
```dotenv
SUPABASE_PROJECT_REF=
SUPABASE_ACCESS_TOKEN=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
PITCHMATE_WEB_ORIGINS=http://localhost:8081
```
Generate the temporary Supabase personal access token in your account's Access Tokens settings. It is a management credential, NOT the public anon key or service role key. Use your actual local web origin; for a deployed web app add its exact HTTPS origin separated by commas (or leave blank for native only). Do not set wildcard redirect origins.

Run a dry run:
```bash
node --env-file=supabase/.env supabase/configure-google.ts
```
It displays callback URLs but not the ID, secret or token. Once the project reference and callbacks are correct:
```bash
node --env-file=supabase/.env supabase/configure-google.ts --apply
```
The script reads the current Auth config and PATCHes only Google provider fields and the merged redirect list; does not alter the site URL, existing redirects, or unrelated provider configurations. Revoke the temporary access token after successful setup and remove it from the private file. If the update fails, inspect the selected project's Auth settings before a retry.

### Option B — Dashboard (no management token needed)
Open your project's Authentication settings → Google provider. Enable it, paste the ID and secret, then save. Under Authentication → URL Configuration, add exactly `pitchmate://auth-callback` and the actual web origin with `/auth-callback` appended, e.g. `http://localhost:8081/auth-callback`. Configure Site URL deliberately; for a deployed web client use its HTTPS origin. Do not remove unrelated existing URLs.

## 3. Configure app/backend
The Google credentials are consumed by Supabase Auth, not by Express or Expo directly. In the frontend copy `.env.example` to `.env`:
```dotenv
EXPO_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=
EXPO_PUBLIC_API_URL=http://YOUR_PC_LAN_IP:4000
```
Use the public publishable/anon key only. On a real phone the API must be reachable (LAN IP in development, HTTPS API in production). Apply the SQL migrations from README in order; configure `backend/.env` using its template (service role key remains server-only). Launch the backend, then the mobile application.

## 4. Test
Build/install a development or preview Android app; the custom scheme and new icon/splash need a native build. Open Profile → Continue with Google. Select the configured test account, return to Pitchmate, and create/edit the cricket profile. Confirm sign-out and sign-in again, cancelling the Google picker, and application relaunch. If web testing use the exact allowlisted web origin and serving configuration that falls back to index.html on auth-callback. Do not use Expo Go for the custom redirect scheme.

Official documentation:
- https://supabase.com/docs/guides/auth/social-sign-in/auth-google
- https://supabase.com/docs/reference/api/v1-update-auth-service-config
- https://supabase.com/docs/guides/auth/redirect-urls
- https://docs.expo.dev/versions/v58.0.0/sdk/webbrowser/

No actual provider credentials or live Supabase project are configured in this source release. End-to-end Google consent and login must be tested on your configured project.
