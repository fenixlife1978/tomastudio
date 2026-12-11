export {};
declare global {
  interface Window {
    tomaDesktop?: {
      authState(): Promise<{ needsFirstAdmin: boolean }>;
      createFirstAdmin(data: { fullName: string; username: string; password: string }): Promise<{ success: boolean }>;
      login(data: { username: string; password: string }): Promise<{ token: string; administrator: { id: number; fullName: string; username: string } }>;
      logout(token: string): Promise<{ success: boolean }>;
      listAdmins(token: string): Promise<Array<{ id: number; fullName: string; username: string; active: number; createdAt: string }>>;
      createAdmin(token: string, data: { fullName: string; username: string; password: string }): Promise<{ success: boolean }>;
      setAdminActive(token: string, id: number, active: boolean): Promise<{ success: boolean }>;
    };
  }
}
