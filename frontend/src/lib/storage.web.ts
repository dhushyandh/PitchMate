import {normalizeData,type Data} from './local-data';
// Browser preview continues to use the existing storage key and format.
const key='pitchmate-local-data-v1';
export async function loadData(){const body=window.localStorage.getItem(key);return normalizeData(body?JSON.parse(body):{})}
export async function saveData(next:Data,_previous:Data){void _previous;window.localStorage.setItem(key,JSON.stringify(next))}
