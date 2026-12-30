import React, { useEffect, useRef } from 'react';

interface DialogProps {
  title: string;
  children: React.ReactNode;
  /** Called on Escape; omit when the dialog cannot be dismissed */
  onDismiss?: () => void;
  /** Room for two columns, where the screen has it */
  wide?: boolean;
}

/** Small blocking dialog built on the native element (focus trap and Escape included). */
export const Dialog: React.FC<DialogProps> = ({ title, children, onDismiss, wide = false }) => {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onDismiss?.();
      }}
      className={`m-auto rounded-2xl border border-slate-700 bg-slate-900 text-center text-slate-200 shadow-2xl backdrop:bg-slate-950/80 ${
        wide ? 'max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-2xl p-3 sm:p-5' : 'w-[calc(100%-2rem)] max-w-sm p-5'
      }`}
    >
      <h2 className="text-lg font-black text-white">{title}</h2>
      {children}
    </dialog>
  );
};
