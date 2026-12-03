"use client";
import { createPortal } from "react-dom";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
let ask: ((text: string) => Promise<boolean>) | undefined;
const dirty = new Set<symbol>();
export const confirmAction = (text: string) =>
  ask?.(text) ?? Promise.resolve(false);
export const hasUnsaved = () => dirty.size > 0;
export function useUnsaved(value: boolean) {
  const id = useRef(Symbol());
  useEffect(() => {
    const key = id.current;
    if (value) dirty.add(key);
    else dirty.delete(key);
    return () => {
      dirty.delete(key);
    };
  }, [value]);
}
const GuardContext = createContext<(action: () => void) => Promise<void>>(
  async (action) => action(),
);
export const useGuard = () => useContext(GuardContext);
export function InteractionProvider({ children }: { children: ReactNode }) {
  const [question, setQuestion] = useState<{
    text: string;
    resolve: (v: boolean) => void;
  } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ask = (text) => new Promise((resolve) => setQuestion({ text, resolve }));
    const before = (e: BeforeUnloadEvent) => {
      if (dirty.size) e.preventDefault();
    };
    window.addEventListener("beforeunload", before);
    return () => {
      ask = undefined;
      window.removeEventListener("beforeunload", before);
    };
  }, []);
  useEffect(() => {
    if (question) dialog.current?.showModal();
  }, [question]);
  const settle = (value: boolean) => {
    question?.resolve(value);
    dialog.current?.close();
    setQuestion(null);
  };
  return (
    <GuardContext.Provider
      value={async (action) => {
        if (
          !hasUnsaved() ||
          (await confirmAction(
            "Discard unsaved changes and leave this screen?",
          ))
        )
          action();
      }}
    >
      {children}
      {question &&
        createPortal(
          <dialog
            ref={dialog}
            className="confirmation"
            aria-labelledby="confirmation-title"
            onCancel={(e) => {
              e.preventDefault();
              settle(false);
            }}
          >
            <h2 id="confirmation-title">Please confirm</h2>
            <p>{question.text}</p>
            <div className="actions">
              <button autoFocus className="quiet" onClick={() => settle(false)}>
                Keep working
              </button>
              <button onClick={() => settle(true)}>Confirm</button>
            </div>
          </dialog>,
          document.querySelector(".dashboard")!,
        )}
    </GuardContext.Provider>
  );
}
