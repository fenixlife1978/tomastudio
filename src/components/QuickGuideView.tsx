interface QuickGuideViewProps {
  onBackToStudio: () => void;
}

export function QuickGuideView({ onBackToStudio }: QuickGuideViewProps) {
  return (
    <div className="flex-1 p-6 lg:p-10 max-w-4xl mx-auto w-full space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-zinc-800/80">
        <div>
          <h1 className="text-xl font-semibold text-zinc-100">
            Guía rápida para grabar tutoriales de PC
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Consejos prácticos para obtener video fluido y audio limpio sin software externo.
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToStudio}
          className="px-4 py-2 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          Volver al estudio
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-5 space-y-2">
          <h2 className="text-sm font-semibold text-zinc-100">
            01. Elige la fuente adecuada
          </h2>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Usa <strong className="text-zinc-200">Pantalla completa</strong> cuando muestres varias aplicaciones a la vez. Elige <strong className="text-zinc-200">Ventana</strong> para aislar un editor de código o software específico y ocultar notificaciones del escritorio.
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-5 space-y-2">
          <h2 className="text-sm font-semibold text-zinc-100">
            02. Configura Con audio o Sin audio
          </h2>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Para tutoriales narrados, activa <strong className="text-zinc-200">Con audio</strong> y marca <strong className="text-zinc-200">Micrófono</strong>. Si además quieres capturar sonidos de una web o video, marca la casilla de compartir audio en la ventana del navegador.
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-5 space-y-2">
          <h2 className="text-sm font-semibold text-zinc-100">
            03. Revisa y ajusta la velocidad
          </h2>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Al presionar <strong className="text-zinc-200">Detener</strong>, el reproductor de vista previa se abre automáticamente. Puedes comprobar el audio, avanzar por la línea de tiempo o acelerar a 1.5× / 2× antes de descargar el archivo.
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800/80 bg-[#111114] p-5 space-y-3">
          <h2 className="text-sm font-semibold text-zinc-100">
            04. Atajos de teclado
          </h2>
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between text-zinc-300">
              <span>Iniciar o detener grabación</span>
              <kbd className="px-2 py-0.5 rounded border border-zinc-700 bg-zinc-900 font-mono text-zinc-200">
                Alt + R
              </kbd>
            </div>
            <div className="flex items-center justify-between text-zinc-300">
              <span>Pausar o reanudar toma</span>
              <kbd className="px-2 py-0.5 rounded border border-zinc-700 bg-zinc-900 font-mono text-zinc-200">
                Alt + P
              </kbd>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
