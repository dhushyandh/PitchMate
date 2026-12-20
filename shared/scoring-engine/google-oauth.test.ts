import test from 'node:test';
import assert from 'node:assert/strict';
import {nativeAuthorizationCode} from '../../frontend/src/lib/google-oauth.ts';
test('native callback accepts the one PKCE authorization code on the app scheme',()=>assert.equal(nativeAuthorizationCode('pitchmate://auth-callback?code=test%2Bcode'),'test+code'));
test('native callback rejects redirects to other URLs, duplicates, fragments and OAuth errors',()=>{for(const url of ['https://auth-callback?code=test','pitchmate://evil?code=test','pitchmate://auth-callback/other?code=test','pitchmate://auth-callback?code=one&code=two','pitchmate://auth-callback?error=access_denied&code=test','pitchmate://auth-callback#access_token=test','pitchmate://auth-callback'])assert.throws(()=>nativeAuthorizationCode(url))});
