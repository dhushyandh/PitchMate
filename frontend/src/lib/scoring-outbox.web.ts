const key=(scope:string)=>'pitchmate:pending-score:'+scope;
export async function readPending<T>(scope:string):Promise<T|null>{const value=localStorage.getItem(key(scope));return value?JSON.parse(value) as T:null}
export async function writePending(scope:string,payload:unknown|null){if(payload===null)localStorage.removeItem(key(scope));else localStorage.setItem(key(scope),JSON.stringify(payload))}
