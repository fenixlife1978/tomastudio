# TomaStudio Desktop

## Target architecture
- Electron main process owns SQLite and all privileged filesystem/database operations.
- React renderer runs with context isolation, sandbox enabled and Node integration disabled.
- SQLite file is stored in Electron's per-user application data directory as `tomastudio.sqlite`.
- Screen recordings remain local. The browser/PWA persistence layer is not used as the desktop database.

## First launch and administrators
1. Electron creates the local SQLite database and schema.
2. If no administrator exists, the renderer displays the first-administrator setup screen.
3. The first account is created atomically in the local database. Passwords use Node scrypt with a random per-account salt.
4. Later launches show login. The first-admin endpoint refuses setup once an account exists.
5. All accounts have the same administrator role. Authenticated administrators can create and deactivate other administrators. The last active administrator cannot be deactivated.

## Development and packaging
- `npm run desktop:dev`: Vite + Electron.
- `npm run dist:win`, `npm run dist:mac`, `npm run dist:linux`: platform installers.
- No Vercel deployment, cloud database, remote authentication, or PWA service worker is part of the desktop startup path.

## Remaining migration work
The existing recorder currently persists media blobs through IndexedDB. The desktop recorder must be migrated to save completed media files to the local recordings directory and store only their metadata/path in SQLite. This is intentionally not represented as complete in this initial desktop foundation. Before release, add backup/restore, migration of existing IndexedDB recordings, native capture testing on each OS, and automated packaging/signing tests.
