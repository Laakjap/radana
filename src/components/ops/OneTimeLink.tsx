import type { Flash } from "@/lib/auth/flash";

/** Shows a just-created link once. It is not stored anywhere readable, so it can't be shown again. */
export default function OneTimeLink({ flash, clinicName }: { flash: Flash; clinicName: string }) {
  const wa = (flash.phone || "").replace(/\D/g, "").replace(/^0?(\d{10})$/, "91$1");
  const text = encodeURIComponent(
    `Hi, ${clinicName} is approved on Radana. Use this private link to set your Studio password (valid 7 days, works once, please don't share it): ${flash.url}`,
  );
  return (
    <div className="card flex flex-col gap-3 border-2 border-gold p-5">
      <h2 className="font-serif text-xl">{flash.kind === "setup" ? `Studio setup link for ${flash.email}` : "New private preview link"}</h2>
      <p className="text-sm text-body">
        {flash.kind === "setup"
          ? "Shown only now. It works once and expires in 7 days. Any earlier link for this login has stopped working."
          : "Shown only now. The old preview link has stopped working. Anyone with this link can see the draft."}
      </p>
      <input readOnly value={flash.url} aria-label="Link" className="field font-mono text-xs" />
      {flash.kind === "setup" && wa.length === 12 && (
        <a href={`https://wa.me/${wa}?text=${text}`} target="_blank" rel="noopener" className="btn-primary self-start">Send on WhatsApp</a>
      )}
    </div>
  );
}
