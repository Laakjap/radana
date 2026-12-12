// Renders a custom design (Build with AI). The HTML was cleaned when it was built (no scripts,
// frames, forms or event handlers); the clinic's real booking form goes where the design marks it.
import BookingForm from "./BookingForm";
import { BOOKING_MARK } from "@/lib/custom-sites";
import type { SiteContent } from "@/lib/types";

export default function CustomSite({ html, content: c, siteKey, preview }: { html: string; content: SiteContent; siteKey: string; preview: boolean }) {
  const [before, after = ""] = html.split(BOOKING_MARK);
  return (
    <div className="custom-site">
      {/* The app's CSS reset flattens headings and lists; give designs sensible defaults they can override. */}
      <style>{`:where(.custom-site) h1{font-size:2.25rem;font-weight:700;line-height:1.15} :where(.custom-site) h2{font-size:1.6rem;font-weight:700;line-height:1.2;margin:0 0 .75rem} :where(.custom-site) h3{font-size:1.15rem;font-weight:600;margin:0 0 .4rem} :where(.custom-site) p{margin:0 0 .75rem;line-height:1.6} :where(.custom-site) ul{list-style:disc;padding-left:1.25rem} :where(.custom-site) a{color:inherit}`}</style>
      <div dangerouslySetInnerHTML={{ __html: before }} />
      <div className="mx-auto max-w-xl px-4 py-6">
        <BookingForm siteKey={siteKey} mode={c.bookingMode} phone={c.phone} whatsapp={c.whatsapp} clinicName={c.displayName} services={c.services} accent={c.brandColor || "#33507A"} preview={preview} />
      </div>
      <div dangerouslySetInnerHTML={{ __html: after }} />
    </div>
  );
}
