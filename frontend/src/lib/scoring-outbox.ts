import * as SQLite from 'expo-sqlite';
let database:Promise<SQLite.SQLiteDatabase>|undefined;
async function db(){
 if(!database)database=(async()=>{const d=await SQLite.openDatabaseAsync('pitchmate-outbox.db');await d.execAsync('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS pending_scores (scope TEXT PRIMARY KEY, payload TEXT NOT NULL)');return d})().catch(e=>{database=undefined;throw e});
 return database;
}
export async function readPending<T>(scope:string):Promise<T|null>{const row=await (await db()).getFirstAsync<{payload:string}>('SELECT payload FROM pending_scores WHERE scope=?',scope);return row?JSON.parse(row.payload) as T:null}
export async function writePending(scope:string,payload:unknown|null){const d=await db();if(payload===null)await d.runAsync('DELETE FROM pending_scores WHERE scope=?',scope);else await d.runAsync('INSERT INTO pending_scores(scope,payload) VALUES(?,?) ON CONFLICT(scope) DO UPDATE SET payload=excluded.payload',scope,JSON.stringify(payload))}
