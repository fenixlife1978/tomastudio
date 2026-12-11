export {};

declare global {
  interface Window {
    tomastudio: {
      getBootstrapState(): Promise<{ needsSetup: boolean; authenticated: boolean; admin: AdminAccount | null }>;
      createFirstAdmin(input: AdminCredentials): Promise<AdminAccount>;
      login(input: { username: string; password: string }): Promise<AdminAccount>;
      logout(): Promise<boolean>;
      listAdmins(): Promise<AdminAccount[]>;
      createAdmin(input: AdminCredentials): Promise<AdminAccount>;
      updateAdmin(input: { id: string; fullName: string; username: string }): Promise<boolean>;
      resetAdminPassword(input: { id: string; password: string; confirmPassword: string }): Promise<boolean>;
      setAdminActive(input: { id: string; active: boolean }): Promise<boolean>;
      listRecordings(): Promise<StoredRecording[]>;
      saveRecording(clip: RecordingPayload): Promise<boolean>;
      readRecording(id: string): Promise<Uint8Array>;
      renameRecording(input: { id: string; title: string }): Promise<boolean>;
      deleteRecording(id: string): Promise<boolean>;
      getPaths(): Promise<{ recordings: string }>;
    };
  }
  interface AdminAccount {
    id: string; fullName: string; username: string; active: boolean; createdAt: number;
  }
  interface AdminCredentials {
    fullName: string; username: string; password: string; confirmPassword: string;
  }
  interface StoredRecording {
    id: string; title: string; mimeType: string; extension: string; durationMs: number;
    sizeBytes: number; width: number; height: number; hasAudio: boolean;
    sourceLabel: string; createdAt: number; fileName: string;
  }
  interface RecordingPayload extends Omit<StoredRecording, 'fileName'> { data: Uint8Array }
}
