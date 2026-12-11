import { FormEvent, ReactNode, useEffect, useState } from 'react';

type Mode = 'loading' | 'setup' | 'login' | 'workspace';
type Admin = AdminAccount;

const inputClass = 'w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-sm text-zinc-100 outline-none focus:border-zinc-400';
const labelClass = 'mb-1.5 block text-xs font-medium text-zinc-300';

export function AuthGate({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<Mode>('loading');
  const [admin, setAdmin] = useState<Admin | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showAdmins, setShowAdmins] = useState(false);

  const refresh = async () => {
    const state = await window.tomastudio.getBootstrapState();
    setAdmin(state.admin);
    setMode(state.authenticated ? 'workspace' : state.needsSetup ? 'setup' : 'login');
  };
  useEffect(() => { void refresh().catch((e) => { setError(e.message); setMode('login'); }); }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError(''); setBusy(true);
    const form = new FormData(event.currentTarget);
    const input = Object.fromEntries(form.entries()) as Record<string,string>;
    try {
      const account = mode === 'setup'
        ? await window.tomastudio.createFirstAdmin(input as unknown as AdminCredentials)
        : await window.tomastudio.login({ username: input.username, password: input.password });
      setAdmin(account); setMode('workspace');
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo completar la operación.'); }
    finally { setBusy(false); }
  };

  const logout = async () => { await window.tomastudio.logout(); setAdmin(null); setShowAdmins(false); await refresh(); };

  if (mode === 'loading') return <div className="min-h-screen bg-[#09090B] grid place-items-center text-zinc-300">Iniciando TomaStudio…</div>;

  if (mode !== 'workspace') return (
    <main className="min-h-screen bg-[#09090B] text-zinc-100 flex items-center justify-center p-6">
      <section className="w-full max-w-md rounded-2xl border border-zinc-800 bg-[#111114] p-8 shadow-2xl">
        <div className="mb-7"><div className="mb-3 text-xs font-semibold uppercase tracking-[.25em] text-red-400">TomaStudio</div>
          <h1 className="text-2xl font-semibold">{mode === 'setup' ? 'Crear primer administrador' : 'Iniciar sesión'}</h1>
          <p className="mt-2 text-sm leading-relaxed text-zinc-400">{mode === 'setup' ? 'Configura la cuenta que tendrá el control total de esta instalación. Este paso solo se permite una vez.' : 'Accede con una cuenta de administrador local.'}</p>
        </div>
        <form onSubmit={submit} className="space-y-4">
          {mode === 'setup' && <div><label className={labelClass}>Nombre completo</label><input className={inputClass} name="fullName" autoComplete="name" required minLength={2} maxLength={100}/></div>}
          <div><label className={labelClass}>Usuario</label><input className={inputClass} name="username" autoComplete="username" required minLength={3} maxLength={40} autoCapitalize="none"/></div>
          <div><label className={labelClass}>Contraseña</label><input className={inputClass} name="password" type="password" autoComplete={mode === 'setup' ? 'new-password' : 'current-password'} required minLength={10}/></div>
          {mode === 'setup' && <div><label className={labelClass}>Confirmar contraseña</label><input className={inputClass} name="confirmPassword" type="password" autoComplete="new-password" required minLength={10}/></div>}
          {error && <p role="alert" className="rounded-lg border border-red-900 bg-red-950/50 p-3 text-sm text-red-200">{error}</p>}
          <button disabled={busy} className="w-full rounded-lg bg-zinc-100 px-4 py-3 text-sm font-semibold text-zinc-950 hover:bg-white disabled:opacity-50">{busy ? 'Procesando…' : mode === 'setup' ? 'Crear administrador' : 'Entrar'}</button>
        </form>
        <p className="mt-6 text-center text-[11px] text-zinc-500">Los datos y las cuentas se guardan únicamente en este equipo.</p>
      </section>
    </main>
  );

  return <>
    <div className="fixed right-4 top-3 z-50 flex items-center gap-2 rounded-lg border border-zinc-800 bg-[#111114]/95 p-2 shadow-xl backdrop-blur">
      <span className="px-2 text-xs text-zinc-300">{admin?.fullName} · Administrador</span>
      <button onClick={() => setShowAdmins(v => !v)} className="rounded-md bg-zinc-800 px-3 py-2 text-xs hover:bg-zinc-700">Administradores</button>
      <button onClick={() => void logout()} className="rounded-md border border-zinc-700 px-3 py-2 text-xs text-zinc-300 hover:bg-zinc-800">Cerrar sesión</button>
    </div>
    <div className="pt-12">{children}</div>
    {showAdmins && <AdminManager onClose={() => setShowAdmins(false)}/>}
  </>;
}

function AdminManager({ onClose }: { onClose: () => void }) {
  const [admins, setAdmins] = useState<Admin[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const load = async () => setAdmins(await window.tomastudio.listAdmins());
  useEffect(() => { void load().catch(e => setError(e.message)); }, []);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError(''); setNotice(''); setBusy(true);
    const form = new FormData(event.currentTarget);
    try {
      await window.tomastudio.createAdmin(Object.fromEntries(form.entries()) as unknown as AdminCredentials);
      event.currentTarget.reset(); await load(); setNotice('Administrador creado correctamente.');
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo crear el administrador.'); }
    finally { setBusy(false); }
  };
  const toggle = async (admin: Admin) => {
    setError(''); try { await window.tomastudio.setAdminActive({ id: admin.id, active: !admin.active }); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo actualizar la cuenta.'); }
  };
  return <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4">
    <section className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-zinc-700 bg-[#111114] p-6 shadow-2xl">
      <div className="mb-5 flex items-center justify-between"><div><h2 className="text-xl font-semibold">Administradores</h2><p className="mt-1 text-xs text-zinc-400">Todas las cuentas tienen los mismos privilegios.</p></div><button onClick={onClose} className="rounded-md px-3 py-2 text-sm text-zinc-300 hover:bg-zinc-800">Cerrar</button></div>
      <div className="mb-6 space-y-2">{admins.map(a => <div key={a.id} className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900/60 p-3"><div><p className="text-sm font-medium">{a.fullName}</p><p className="text-xs text-zinc-400">@{a.username}</p></div><div className="flex items-center gap-3"><span className={a.active ? 'text-xs text-emerald-400' : 'text-xs text-zinc-500'}>{a.active ? 'Activo' : 'Desactivado'}</span><button onClick={() => void toggle(a)} className="rounded-md border border-zinc-700 px-3 py-1.5 text-xs hover:bg-zinc-800">{a.active ? 'Desactivar' : 'Activar'}</button></div></div>)}</div>
      <form onSubmit={submit} className="grid gap-3 rounded-xl border border-zinc-800 p-4 sm:grid-cols-2">
        <h3 className="sm:col-span-2 text-sm font-semibold">Crear otro administrador</h3>
        <div><label className={labelClass}>Nombre completo</label><input className={inputClass} name="fullName" required minLength={2}/></div>
        <div><label className={labelClass}>Usuario</label><input className={inputClass} name="username" required minLength={3}/></div>
        <div><label className={labelClass}>Contraseña (mínimo 10 caracteres)</label><input className={inputClass} name="password" type="password" required minLength={10}/></div>
        <div><label className={labelClass}>Confirmar contraseña</label><input className={inputClass} name="confirmPassword" type="password" required minLength={10}/></div>
        <button disabled={busy} className="rounded-lg bg-zinc-100 px-4 py-2.5 text-sm font-semibold text-zinc-950 disabled:opacity-50 sm:col-span-2">{busy ? 'Creando…' : 'Crear administrador'}</button>
      </form>
      {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}{notice && <p className="mt-3 text-sm text-emerald-300">{notice}</p>}
    </section>
  </div>;
}
