export {};
declare global { interface Window { tomaDesktop?: {
 setCaptureSurface(surface:'monitor'|'window'):Promise<{success:boolean}>;
 authState():Promise<{needsFirstAdmin:boolean}>;
 createBackup():Promise<{cancelled:boolean;path?:string}>;
 restoreBackup():Promise<{cancelled:boolean}>;
 createFirstAdmin(data:{fullName:string;username:string;password:string}):Promise<{success:boolean}>;
 login(data:{username:string;password:string}):Promise<{administrator:{id:number;fullName:string;username:string}}>;
 logout():Promise<{success:boolean}>;
 listAdmins():Promise<Array<{id:number;fullName:string;username:string;active:number;createdAt:string}>>;
 createAdmin(data:{fullName:string;username:string;password:string}):Promise<{success:boolean}>;
 setAdminActive(id:number,active:boolean):Promise<{success:boolean}>;
 updateAdmin(id:number,data:{fullName:string;username:string}):Promise<{success:boolean}>;
 resetAdminPassword(id:number,password:string):Promise<{success:boolean}>;
 listRecordings():Promise<Array<{id:string;title:string;mimeType:string;extension:string;durationMs:number;sizeBytes:number;width:number;height:number;hasAudio:number;sourceLabel:string;createdAt:number}>>;
 saveRecording(metadata:Record<string,unknown>,bytes:Uint8Array):Promise<{success:boolean}>;
 importRecording(metadata:Record<string,unknown>,bytes:Uint8Array):Promise<{success:boolean;id:string}>;
 readRecording(id:string):Promise<Uint8Array>;
 renameRecording(id:string,title:string):Promise<{success:boolean}>;
 deleteRecording(id:string):Promise<{success:boolean}>;
}; } }
