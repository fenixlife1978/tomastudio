# TomaStudio Desktop

## Architecture in this branch
- Electron 45.7.0 (supported stable line) main process owns SQLite and privileged local file operations.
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

## Migrating recordings from the previous browser version
1. Keep the old browser profile and do not clear its site data. IndexedDB belongs to the original site origin and browser profile; the desktop app cannot read it directly.
2. After the migration page is deployed on the same site origin, open `/export-legacy.html` in the same browser/profile that contains the old recordings. Export each clip to a `.toma-clip` file. The binary format stores a small metadata header followed by the original video bytes, avoiding Base64 expansion and large temporary strings. The desktop import currently reads each selected clip into memory before IPC transfer; use clips up to 512 MB only on machines with sufficient available RAM. The exporter reads the old `TomaStudioDB/clips` store and does not delete or modify source recordings.
3. In the desktop app, sign in, open **Grabaciones**, choose **Importar archivo antiguo**, and select each exported file. Imported videos are copied into Videos/TomaStudio and indexed in SQLite. The import endpoint validates the session, media type, extension and size (512 MB maximum per clip), generates a new local ID and writes an audit event.
4. Confirm the imported clips play and download before removing any old browser data. Keep the original browser data and exported files until verification is complete.

New exports use the `tomastudio-clip-v2` binary format and append the video bytes directly; the desktop importer continues to accept earlier `tomastudio-clip-v1` Base64 JSON exports for compatibility. Large recordings over 512 MB must be moved manually.

## Development and packaging
- `npm run desktop:dev`: Vite + Electron.
- Build each installer on its native OS: `npm run dist:win` on Windows, `npm run dist:mac` on macOS, or `npm run dist:linux` on Linux (AppImage; `.deb` is deferred until a maintainer contact is configured).
- No Vercel deployment, cloud database, remote authentication, or PWA service worker is used by the desktop startup path.

## Release validation status
- CI packaging matrix: passed on Windows, macOS and Linux; each platform artifact was uploaded successfully. This confirms build/package completion, not runtime installation.
- Manual installation and smoke tests are still required on each target OS.
- Test display/audio capture on each target OS, including macOS privacy prompts and the absence of system loopback on Linux.
- Test database + media backup/restore and recovery after interrupted writes.
- Smoke-test the legacy export/import flow with real IndexedDB clips, including duplicate imports, codec-qualified MIME types, large files and damaged JSON.
- Complete the final security review, including recovery and session-expiration behavior.
- Validate update installation preserves the user-data database and media directory.
