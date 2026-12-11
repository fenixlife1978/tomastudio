# TomaStudio Desktop

## Architecture in this branch
- Electron main process owns SQLite and privileged local file operations.
- React renderer runs with context isolation, sandbox enabled and Node integration disabled.
- SQLite database is stored in Electron's per-user application data directory as `tomastudio.sqlite`.
- Completed recordings are stored as files in the user's Videos/TomaStudio directory; SQLite stores metadata and local paths.
- Desktop capture uses Electron's source picker for screens and application windows. Browser-tab capture is not offered in the desktop build.
- System loopback audio is supported by Electron on Windows and macOS 14.2+ (macOS requires the packaged audio permission description); Linux system loopback is not currently enabled. Microphone capture remains a separate input.
- Renderer persistence switches to Electron IPC in desktop mode; IndexedDB remains only as a compatibility fallback when the UI is opened outside Electron.

## First launch and administrator accounts
1. Electron creates the SQLite database and schema.
2. If no administrator exists, the first-run screen requests the first administrator.
3. Passwords are hashed with Node scrypt and a random per-account salt.
4. Later launches require login. The first-admin endpoint refuses setup once an account exists.
5. Every account is an administrator. Administrators can add accounts and activate/deactivate accounts. The last active administrator cannot be disabled.
6. Sessions expire after 12 hours of inactivity; five consecutive failed login attempts lock that username for 30 seconds.
7. Initial administrator creation is executed in a SQLite transaction so two simultaneous first-run requests cannot create multiple initial accounts.
8. Administrative and recording changes are written to the audit log with the ID of the signed-in administrator.

## Development and packaging
- `npm run desktop:dev`: Vite + Electron.
- `npm run dist:win`, `npm run dist:mac`, `npm run dist:linux`: platform installers.
- No Vercel deployment, cloud database, remote authentication, or PWA service worker is used by the desktop startup path.

## Release blockers / validation still required
- Run dependency installation, TypeScript validation, and production build on a supported Node version (CI validation is configured on Ubuntu).
- Build and smoke-test Windows, macOS, and Linux packages; validate native `better-sqlite3` rebuild on each target.
- Test display/audio capture on each target OS, including macOS privacy prompts and the absence of system loopback on Linux.
- Test database + media backup/restore and recovery after interrupted writes.
- Add a migration/import path for existing IndexedDB clips before retiring the browser build.
- Add session expiry/lock policy and complete the security review.
- Validate update installation preserves the user-data database and media directory.
