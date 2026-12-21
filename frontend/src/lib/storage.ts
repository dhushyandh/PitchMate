import * as SQLite from 'expo-sqlite';
import {schema,migrateRows,writeRows} from './local-storage-core';
import type {Data} from './local-data';
let database:Promise<SQLite.SQLiteDatabase>|undefined;
async function db(){
 if(!database)database=(async()=>{const d=await SQLite.openDatabaseAsync('pitchmate.db');await d.execAsync('PRAGMA journal_mode=WAL;'+schema);return d;})().catch(e=>{database=undefined;throw e});
 return database;
}
export async function loadData():Promise<Data>{
 const d=await db();let data:Data|undefined;
 await d.withExclusiveTransactionAsync(async txn=>{data=await migrateRows(txn)});
 if(!data)throw new Error('Unable to load match data.');
 return data;
}
export async function saveData(next:Data,previous:Data){
 const d=await db();await d.withExclusiveTransactionAsync(async txn=>{await writeRows(txn,next,previous)});
}
