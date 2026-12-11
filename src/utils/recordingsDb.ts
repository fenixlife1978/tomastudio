import { RecordedClip } from '../types/recorder';
const DB_NAME='TomaStudioDB', DB_VERSION=1, STORE_NAME='clips';
interface StoredClipRecord { id:string; title:string; blob:Blob; mimeType:string; extension:string; durationMs:number; sizeBytes:number; width:number; height:number; hasAudio:boolean; sourceLabel:string; createdAt:number; }
function openDb():Promise<IDBDatabase>{return new Promise((resolve,reject)=>{if(typeof indexedDB==='undefined')return reject(new Error('IndexedDB unavailable'));const req=indexedDB.open(DB_NAME,DB_VERSION);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(STORE_NAME))req.result.createObjectStore(STORE_NAME,{keyPath:'id'});};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
export async function saveClipToDb(clip:RecordedClip):Promise<void>{
 if(window.tomaDesktop){const bytes=new Uint8Array(await clip.blob.arrayBuffer());await window.tomaDesktop.saveRecording({id:clip.id,title:clip.title,mimeType:clip.mimeType,extension:clip.extension,durationMs:clip.durationMs,sizeBytes:clip.sizeBytes,width:clip.width,height:clip.height,hasAudio:clip.hasAudio,sourceLabel:clip.sourceLabel,createdAt:clip.createdAt},bytes);return;}
 const db=await openDb();try{await new Promise<void>((resolve,reject)=>{const tx=db.transaction(STORE_NAME,'readwrite');tx.objectStore(STORE_NAME).put({...clip});tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}finally{db.close();}
}
export async function loadClipsFromDb():Promise<RecordedClip[]>{
 if(window.tomaDesktop){const rows=await window.tomaDesktop.listRecordings();return Promise.all(rows.map(async row=>{const bytes=await window.tomaDesktop!.readRecording(row.id);const blob=new Blob([bytes.slice().buffer as ArrayBuffer],{type:row.mimeType});return {...row,hasAudio:Boolean(row.hasAudio),blob,url:URL.createObjectURL(blob)};}));}
 const db=await openDb();try{const records=await new Promise<StoredClipRecord[]>((resolve,reject)=>{const tx=db.transaction(STORE_NAME,'readonly');const req=tx.objectStore(STORE_NAME).getAll();req.onsuccess=()=>resolve(req.result||[]);req.onerror=()=>reject(req.error);});return records.sort((a,b)=>b.createdAt-a.createdAt).map(rec=>({...rec,url:URL.createObjectURL(rec.blob)}));}finally{db.close();}
}
export async function updateClipTitleInDb(id:string,title:string):Promise<void>{
 if(window.tomaDesktop){await window.tomaDesktop.renameRecording(id,title);return;}
 const db=await openDb();try{await new Promise<void>((resolve,reject)=>{const tx=db.transaction(STORE_NAME,'readwrite');const store=tx.objectStore(STORE_NAME);const req=store.get(id);req.onsuccess=()=>{const old=req.result as StoredClipRecord|undefined;if(old)store.put({...old,title});};tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);});}finally{db.close();}
}
export async function deleteClipFromDb(id:string):Promise<void>{
 if(window.tomaDesktop){await window.tomaDesktop.deleteRecording(id);return;}
 const db=await openDb();try{await new Promise<void>((resolve,reject)=>{const tx=db.transaction(STORE_NAME,'readwrite');tx.objectStore(STORE_NAME).delete(id);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);});}finally{db.close();}
}
