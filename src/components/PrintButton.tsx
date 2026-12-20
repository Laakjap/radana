"use client";
/** A Print button that hides itself on paper. */
export default function PrintButton({ label = "Print" }: { label?: string }) {
  return <button onClick={() => window.print()} className="btn-primary print:hidden">{label}</button>;
}
