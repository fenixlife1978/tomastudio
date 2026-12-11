export {};
declare global {
 interface Window {
  tomaDesktop?: {
   authState(): Promise<{needsFirstAdmin:boolean}>;
   createFirstAdmin(data:{fullName:string;username:string;password:string}):Promise<{success:boolean}>;
   login(data:{username:string;password:string}):Promise<{token:string;administrator:{id:number;fullName:string;username:string}}>;
   logout(token?:string):Promise<{success:boolean}>;
   listAdmins(token?:string):Promise<Array<{id:number;fullName:string;username:string;active:number;createdAt:string}>>;
   createAdmin(token:string,data:{fullName:string;username:string;password:string}):Promise<{success:boolean}>;
   setAdminActive(token:string,id:number,active:boolean):Promise<{success:boolean}>;
   listRecordings(token?:string):Promise<Array<{id:string;title:string;mimeType:string;extension:string;durationMs:number;sizeBytes:number;width:number;height:number;hasAudio:number;sourceLabel:string;createdAt:number}>>;
   saveRecording(token:string,metadata:Record<string,unknown>,bytes:Uint8Array):Promise<{success:boolean}>;
   readRecording(token:string,id:string):Promise<Uint8Array>;
   renameRecording(token:string,id:string,title:string):Promise<{success:boolean}>;
   deleteRecording(token:string,id:string):Promise<{success:boolean}>;
  };
 }
}
