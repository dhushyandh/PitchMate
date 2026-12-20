import * as SQLite from 'expo-sqlite';
let database:Promise<SQLite.SQLiteDatabase>|undefined;
async function db(){
 if(!database)database=(async()=>{const d=await SQLite.openDatabaseAsync('pitchmate.db');await d.execAsync('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS app_data (id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL);');return d;})();
 return database;
}
export async function loadData(){const d=await db();const row=await d.getFirstAsync<{body:string}>('SELECT body FROM app_data WHERE id=1');return row?.body??null}
export async function saveData(body:string){const d=await db();await d.runAsync('INSERT INTO app_data (id,body) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body',body)}
