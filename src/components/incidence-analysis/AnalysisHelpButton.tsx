"use client";
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes } from 'react';

export function AnalysisHelpButton({ help, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { help: string }) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null), trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);
  return <span className="inline-flex items-center gap-1">
    <button type="button" {...props} className={`mining-action disabled:opacity-40 ${props.className || ''}`}>{children}</button>
    <button data-mining-auxiliary ref={trigger} type="button" aria-label={`Ayuda: ${typeof children === 'string' ? children : 'acción'}`}
      className="mining-help" onClick={() => setOpen(true)}>?</button>
    <dialog ref={dialog} aria-labelledby={id} onCancel={() => setOpen(false)} onClose={() => { setOpen(false); trigger.current?.focus(); }}
      className="w-[min(90vw,420px)] rounded-lg border border-slate-600 bg-slate-900 p-5 text-slate-100 backdrop:bg-black/60">
      <button data-mining-auxiliary type="button" aria-label="Cerrar ayuda" className="absolute right-3 top-2 text-xl" onClick={() => setOpen(false)}>×</button>
      <p id={id} className="pr-5 text-sm">{help}</p>
    </dialog>
  </span>;
}
