import { resolveSite } from "@/lib/resolve";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: { key: string } }) {
  const r = await resolveSite(params.key);
  if (!r || r.isDemo) return new Response("User-agent: *\nDisallow: /\n", { headers: { "Content-Type": "text/plain" } });
  return new Response(`User-agent: *\nAllow: /\nSitemap: ${r.canonicalBase}/sitemap.xml\n`, { headers: { "Content-Type": "text/plain" } });
}
