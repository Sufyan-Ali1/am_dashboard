"use client";
import { useId, useRef } from "react";
import { useUnsaved, useGuard } from "./interactions";
import { useEffect, useState } from "react";

import { title, message } from "./common";
export function ResultsTable({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="table-wrap"
      role="region"
      aria-label="Results table"
      tabIndex={0}
    >
      {children}
    </div>
  );
}

export function State({
  query,
}: {
  query: {
    isPending: boolean;
    isError: boolean;
    error: unknown;
    refetch: () => unknown;
  };
}) {
  return query.isPending ? (
    <p aria-busy="true">Loading…</p>
  ) : query.isError ? (
    <div role="alert">
      <p>{message(query.error)}</p>
      <button onClick={() => void query.refetch()}>Retry</button>
    </div>
  ) : null;
}

export function Pagination({
  page,
  total,
  set,
}: {
  page: number;
  total: number;
  set: (p: number) => void;
}) {
  return (
    <div className="pagination">
      <span>
        {total} records · Page {page}
      </span>
      <button
        className="quiet"
        disabled={page === 1}
        onClick={() => set(page - 1)}
      >
        Previous
      </button>
      <button
        className="quiet"
        disabled={page * 20 >= total}
        onClick={() => set(page + 1)}
      >
        Next
      </button>
    </div>
  );
}

export function Badge({ value }: { value: string }) {
  return (
    <span
      className={`badge ${["pending_confirmation", "submitted", "quoted"].includes(value) ? "attention" : ""}`}
    >
      {title(value)}
    </span>
  );
}

export function Modal({
  title: heading,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const [dirty, setDirty] = useState(false);
  useUnsaved(dirty);
  const guard = useGuard();
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.showModal();
    return () => before?.focus();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={headingId}
      onChangeCapture={(e) => {
        const target = e.target as HTMLElement;
        if (
          target.closest("form") &&
          target.closest("dialog") === e.currentTarget
        )
          setDirty(true);
      }}
      onCancel={(e) => {
        e.preventDefault();
        if (dirty) void guard(close);
        else close();
      }}
    >
      <div className="dialog-heading">
        <h2 id={headingId}>{heading}</h2>
        <button
          type="button"
          className="quiet"
          onClick={() => {
            if (dirty) void guard(close);
            else close();
          }}
          aria-label="Close dialog"
        >
          ×
        </button>
      </div>
      {children}
    </dialog>
  );
}
