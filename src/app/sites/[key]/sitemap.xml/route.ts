import { resolveSite } from "@/lib/resolve";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: { key: string } }) {
  const r = await resolveSite(params.key);
  if (!r || r.isDemo) return new Response("Not found", { status: 404 });
  const lastmod = r.tenant?.site.versions[0]?.publishedAt ?? new Date().toISOString();
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${r.canonicalBase}/</loc><lastmod>${lastmod}</lastmod><changefreq>weekly</changefreq><priority>1.0</priority></url>
</urlset>`;
  return new Response(xml, { headers: { "Content-Type": "application/xml" } });
}
