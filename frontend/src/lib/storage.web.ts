// Browser-only preview persistence. Native Android/iOS continue using SQLite.
const key='pitchmate-local-data-v1';
export async function loadData(){return window.localStorage.getItem(key)}
export async function saveData(body:string){window.localStorage.setItem(key,body)}
