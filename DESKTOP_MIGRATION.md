# TomaStudio Desktop

## Architecture in this branch
- Electron main process owns SQLite and privileged local file operations.
- React renderer runs with context isolation, sandbox enabled and Node integration disabled.
- SQLite database is stored in Electron's per-user application data directory as `tomastudio.sqlite`.
- Completed recordings are stored as files in the user's Videos/TomaStudio directory; SQLite stores metadata and local paths.
- Renderer persistence switches to Electron IPC in desktop mode; IndexedDB remains only as a compatibility fallback when the UI is opened outside Electron.

## First launch and administrator accounts
1. Electron creates the SQLite database and schema.
2. If no administrator exists, the first-run screen requests the first administrator.
3. Passwords are hashed with Node scrypt and a random per-account salt.
4. Later launches require login. The first-admin endpoint refuses setup once an account exists.
5. Every account is an administrator. Administrators can add accounts and activate/deactivate accounts. The last active administrator cannot be disabled.

## Development and packaging
- `npm run desktop:dev`: Vite + Electron.
- `npm run dist:win`, `npm run dist:mac`, `npm run dist:linux`: platform installers.
- No Vercel deployment, cloud database, remote authentication, or PWA service worker is used by the desktop startup path.

## Release blockers / validation still required
- Run dependency installation, TypeScript validation, and production build on a supported Node version.
- Build and smoke-test Windows, macOS, and Linux packages; validate native `better-sqlite3` rebuild on each target.
- Test display/audio capture on each target OS.
- Implement and test database + media backup/restore and recovery after interrupted writes.
- Add a migration/import path for existing IndexedDB clips before retiring the browser build.
- Add admin password reset/change flow, session expiry/lock policy, and security review.
- Validate update installation preserves the user-data database and media directory.
