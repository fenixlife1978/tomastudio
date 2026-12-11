# TomaStudio

Aplicación de escritorio para grabar pantalla, audio del sistema y micrófono. TomaStudio funciona localmente: no requiere Vercel, servicios web, cuentas en la nube ni una base de datos remota.

## Requisitos

- Node.js 22 o superior
- npm
- Windows, macOS o Linux

## Desarrollo

\`\`\`bash
npm install
npm run desktop:dev
\`\`\`

## Compilar instaladores

\`\`\`bash
npm run dist
\`\`\`

Los instaladores se generan en \`release/\` para Windows (NSIS y portable), macOS (DMG) y Linux (AppImage).

## Datos locales

La base SQLite y los videos se guardan en el directorio de datos de usuario de Electron, dentro de \`TomaStudio/\`. La base se llama \`tomastudio.sqlite3\` y las grabaciones se almacenan como archivos separados en \`recordings/\`; SQLite conserva sus metadatos. Los datos no se guardan dentro de la carpeta de instalación, por lo que una actualización normal no debe sobrescribirlos.

## Primer inicio y administradores

En una instalación sin cuentas, TomaStudio muestra **Crear primer administrador**. La primera cuenta se crea una sola vez. Después, la aplicación exige inicio de sesión. Un administrador autenticado puede crear y desactivar otras cuentas de administrador. Todos tienen los mismos privilegios; no existen roles de operador ni registro público. Las contraseñas se almacenan con scrypt y salt aleatorio.

## Seguridad

La interfaz no tiene acceso directo a Node.js ni a SQLite. Las operaciones locales pasan por una API limitada en preload e IPC. La ventana usa \`contextIsolation\` y \`nodeIntegration: false\`.

## Privacidad y conectividad

La aplicación no usa Vercel, Firebase, Supabase ni bases de datos remotas. Para mantener el funcionamiento sin conexión, la interfaz no carga fuentes desde Google Fonts.
