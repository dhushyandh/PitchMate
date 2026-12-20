export const NATIVE_GOOGLE_CALLBACK='pitchmate://auth-callback';
export function nativeAuthorizationCode(value:string){
 const url=new URL(value),expected=new URL(NATIVE_GOOGLE_CALLBACK);
 if(url.protocol!==expected.protocol||url.host!==expected.host||url.pathname!==expected.pathname||url.username||url.password||url.hash)throw new Error('Unexpected Google sign-in redirect. Please try again.');
 if(url.searchParams.has('error')||url.searchParams.has('error_code'))throw new Error('Google sign-in was not completed. Please try again.');
 const codes=url.searchParams.getAll('code');
 if(codes.length!==1||!codes[0]||codes[0].length>2048)throw new Error('Google sign-in did not return a valid authorization code.');
 return codes[0]
}
