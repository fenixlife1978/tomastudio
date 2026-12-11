import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
import App from '../App';

type Admin = { id: number; fullName: string; username: string; active: number; createdAt: string };
type Session = { administrator: { id: number; fullName: string; username: string } };

export default function DesktopGate() {
  const desktop = window.tomaDesktop;
  const [ready, setReady] = useState(false);
  const [setup, setSetup] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showAdmins, setShowAdmins] = useState(false);
  const [admins, setAdmins] = useState<Admin[]>([]);
  const [form, setForm] = useState({ fullName: '', username: '', password: '', confirm: '' });

  useEffect(() => {
    if (!desktop) { setError('TomaStudio debe ejecutarse desde su instalador de escritorio.'); setReady(true); return; }
    desktop.authState().then((state) => { setSetup(state.needsFirstAdmin); setReady(true); })
      .catch((e) => { setError(e.message || 'No se pudo abrir la base de datos local.'); setReady(true); });
  }, [desktop]);

  if (!ready) return <Shell><p className="text-zinc-400">Preparando TomaStudio…</p></Shell>;
  if (!desktop) return <Shell><h1 className="text-2xl font-semibold">TomaStudio de escritorio</h1><p className="mt-3 text-red-300">{error}</p></Shell>;
  if (!session) return <Shell>
    <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-8 shadow-2xl">
      <div className="mb-7"><p className="text-xs uppercase tracking-[.25em] text-violet-300">TomaStudio</p>
        <h1 className="mt-2 text-2xl font-semibold">{setup ? 'Crear primer administrador' : 'Iniciar sesión'}</h1>
        <p className="mt-2 text-sm text-zinc-400">{setup ? 'Configura la cuenta que tendrá control total de esta instalación.' : 'Acceso local a tu estudio y grabaciones.'}</p></div>
      <form className="space-y-4" onSubmit={async (e: FormEvent) => {
        e.preventDefault(); setError(''); setBusy(true);
        try {
          if (setup) {
            if (form.password !== form.confirm) throw new Error('Las contraseñas no coinciden.');
            await desktop.createFirstAdmin({ fullName: form.fullName, username: form.username, password: form.password });
            setSetup(false); setForm({ fullName: '', username: form.username, password: '', confirm: '' });
          } else {
            setSession(await desktop.login({ username: form.username, password: form.password }));
          }
        } catch (err) { setError(err instanceof Error ? err.message : 'No se pudo completar la operación.'); }
        finally { setBusy(false); }
      }}>
        {setup && <Field label="Nombre completo" value={form.fullName} onChange={(v) => setForm({ ...form, fullName: v })} />}
        <Field label="Usuario" value={form.username} onChange={(v) => setForm({ ...form, username: v })} />
        <Field label="Contraseña (mínimo 10 caracteres)" type="password" value={form.password} onChange={(v) => setForm({ ...form, password: v })} />
        {setup && <Field label="Confirmar contraseña" type="password" value={form.confirm} onChange={(v) => setForm({ ...form, confirm: v })} />}
        {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
        <button disabled={busy} className="w-full rounded-lg bg-violet-600 px-4 py-3 font-medium hover:bg-violet-500 disabled:opacity-50">{busy ? 'Procesando…' : setup ? 'Crear administrador' : 'Entrar'}</button>
      </form>
      <p className="mt-6 text-xs text-zinc-500">Base de datos SQLite guardada en este equipo. No requiere cuenta en la nube.</p>
    </div>
  </Shell>;

  return <div className="min-h-screen bg-[#09090B]">
    <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-950 px-5 py-2 text-xs">
      <span className="text-zinc-400">Sesión: <strong className="text-zinc-100">{session.administrator.fullName}</strong> · Administrador</span>
      <div className="flex gap-3"><button onClick={async () => { try { const r=await desktop.createBackup(); if(!r.cancelled) window.alert('Respaldo guardado en:\n'+r.path); } catch(err) { window.alert(err instanceof Error?err.message:'No se pudo crear el respaldo.'); } }} className="text-zinc-300 hover:text-white">Crear respaldo</button>
        <button onClick={async () => { if(window.confirm('Restaurar un respaldo reemplazará la base local y las grabaciones actuales. ¿Continuar?')) { try { const r=await desktop.restoreBackup(); if(!r.cancelled) window.location.reload(); } catch(err) { window.alert(err instanceof Error?err.message:'No se pudo restaurar.'); } } }} className="text-amber-300 hover:text-amber-200">Restaurar</button>
        <button onClick={async () => { setAdmins(await desktop.listAdmins()); setShowAdmins(true); }} className="text-violet-300 hover:text-violet-200">Administradores</button>
        <button onClick={async () => { await desktop.logout(); setSession(null); }} className="text-zinc-300 hover:text-white">Cerrar sesión</button></div>
    </div>
    <App />
    {showAdmins && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4"><div className="w-full max-w-xl rounded-xl border border-zinc-700 bg-zinc-900 p-6">
      <div className="flex justify-between"><h2 className="text-lg font-semibold">Administradores</h2><button onClick={() => setShowAdmins(false)} className="text-zinc-400">Cerrar</button></div>
      <form className="my-5 grid grid-cols-2 gap-2" onSubmit={async (e: FormEvent) => { e.preventDefault(); const f = e.currentTarget as HTMLFormElement; const data = new FormData(f); try { await desktop.createAdmin({ fullName: String(data.get('fullName')), username: String(data.get('username')), password: String(data.get('password')) }); setAdmins(await desktop.listAdmins()); f.reset(); } catch (err) { setError(err instanceof Error ? err.message : 'Error'); } }}>
        <input name="fullName" required placeholder="Nombre completo" className="rounded bg-zinc-800 p-2 text-sm" />
        <input name="username" required placeholder="Usuario" className="rounded bg-zinc-800 p-2 text-sm" />
        <input name="password" required minLength={10} type="password" placeholder="Contraseña (10+)" className="rounded bg-zinc-800 p-2 text-sm" />
        <button className="rounded bg-violet-600 p-2 text-sm">Agregar administrador</button>
      </form>
      {error && <p className="mb-3 text-sm text-red-300">{error}</p>}
      <div className="max-h-96 space-y-3 overflow-auto">{admins.map((a) => <div key={a.id} className="rounded bg-zinc-800 p-3 text-sm">
        <form className="grid grid-cols-2 gap-2" onSubmit={async (e: FormEvent) => { e.preventDefault(); const d=new FormData(e.currentTarget as HTMLFormElement); try { await desktop.updateAdmin(a.id,{fullName:String(d.get('fullName')),username:String(d.get('username'))}); setAdmins(await desktop.listAdmins()); } catch(err) { setError(err instanceof Error?err.message:'No se pudo actualizar.'); } }}>
          <input name="fullName" defaultValue={a.fullName} required className="min-w-0 rounded bg-zinc-950 p-2" aria-label="Nombre completo" />
          <input name="username" defaultValue={a.username} required className="min-w-0 rounded bg-zinc-950 p-2" aria-label="Usuario" />
          <button className="rounded bg-zinc-700 p-2 text-xs">Guardar datos</button>
          <button type="button" disabled={a.id === session.administrator.id || (a.active === 1 && admins.filter(x => x.active === 1).length === 1)} onClick={async () => { await desktop.setAdminActive(a.id, !a.active); setAdmins(await desktop.listAdmins()); }} className="rounded bg-zinc-700 p-2 text-xs text-violet-200 disabled:opacity-30">{a.active ? 'Desactivar' : 'Activar'} · {a.active ? 'Activo' : 'Inactivo'}</button>
        </form>
        <form className="mt-2 flex gap-2" onSubmit={async (e: FormEvent) => { e.preventDefault(); const f=e.currentTarget as HTMLFormElement; const d=new FormData(f); try { await desktop.resetAdminPassword(a.id,String(d.get('password'))); f.reset(); setError('Contraseña actualizada.'); } catch(err) { setError(err instanceof Error?err.message:'No se pudo cambiar la contraseña.'); } }}>
          <input name="password" type="password" required minLength={10} placeholder="Nueva contraseña (10+)" className="min-w-0 flex-1 rounded bg-zinc-950 p-2" />
          <button className="rounded bg-violet-700 px-3 text-xs">Restablecer clave</button>
        </form>
      </div>)}</div>
    </div></div>}
  </div>;
}

function Field({ label, value, onChange, type = 'text' }: { label: string; value: string; onChange: (v: string) => void; type?: string }) {
  return <label className="block text-sm text-zinc-300">{label}<input required type={type} value={value} onChange={e => onChange(e.target.value)} className="mt-1.5 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-3 text-white outline-none focus:border-violet-500" /></label>;
}
function Shell({ children }: { children: ReactNode }) {
  return <main className="flex min-h-screen items-center justify-center bg-[#09090B] p-6 text-white">{children}</main>;
}
