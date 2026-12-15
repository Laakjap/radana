import { clinicAbilityPage } from "@/lib/clinic/page";
import { hasClinicAi } from "@/lib/clinic/assistant";
import Shell from "@/components/clinic/Shell";
import AssistantChat from "@/components/AssistantChat";
import StudioMessage from "@/components/studio/Message";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, title: "Radana AI · Radana Clinic" };

export default async function ClinicAi({ searchParams }: { searchParams: { q?: string } }) {
  const { ctx, error, canSwitch } = await clinicAbilityPage("desk");
  if (!ctx) return <StudioMessage title="Not available">{error}</StudioMessage>;
  const on = hasClinicAi(ctx.tenant.plan);
  const owner = ctx.membership.role === "owner";
  return (
    <Shell ctx={ctx} active="ai" canSwitch={canSwitch}>
      <div className="flex flex-col gap-4">
        <div>
          <h1 className="font-serif text-3xl">Ask Radana AI</h1>
          <p className="text-sm text-body">Ask about today, bookings and money, or tell it what to book or move. It shows each change as a card; nothing happens until you press Confirm.</p>
        </div>
        {on ? (
          <>
            <AssistantChat
              initial={(searchParams.q || "").slice(0, 500)}
              endpoint="/api/studio/clinic/assistant"
              confirmEndpoint="/api/studio/clinic/assistant/confirm"
              storageKey={`radana-clinic-ai-${ctx.tenant.id}`}
              title="What do you need?"
              starters={owner
                ? ["How did we do this week?", "Who hasn't paid yet?", "Any website requests waiting?", "Free slots tomorrow for 45 minutes?"]
                : ["Who's waiting right now?", "Any website requests waiting?", "Free slots tomorrow morning?", "What did we collect today?"]}
              hint={'Try: "Book P-0012 tomorrow 11 am with Dr Arjun", "Mark the 10:30 patient arrived", "Move Asha\'s appointment to Friday 5 pm".'}
            />
            <p className="text-xs text-muted">Patient names and phone numbers never go to the AI: it works with patient codes, and the names you see are filled in on Radana&apos;s server. New patients are added at the Reception desk.</p>
          </>
        ) : (
          <div className="card p-6">
            <p className="font-semibold text-ink">Radana AI comes with the Advanced plan.</p>
            <p className="mt-1 text-sm text-body">Ask &quot;who&apos;s waiting?&quot;, &quot;book P-0012 tomorrow at 11&quot;, &quot;what did we collect this week?&quot; and it does the clicking for you, with AI visit notes and the AI receptionist. {owner ? "Ask Radana to move you to Advanced (₹9,999 a month)." : "Ask the clinic owner about Advanced."}</p>
          </div>
        )}
      </div>
    </Shell>
  );
}
