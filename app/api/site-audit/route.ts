import { lookup } from "node:dns/promises";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { isIP } from "node:net";
import { NextResponse } from "next/server";
import type { AuditCheck, SiteAuditResult } from "@/lib/site-audit";
import { saveSiteAudit } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { requestContext } from "@/lib/request-context";
import { isPrivateAddress, normalizeUrlHostname } from "@/lib/network-safety";

export const maxDuration = 30;

type ResolvedTarget = { url:URL; address:string; family:4|6 };

async function validateUrl(value: string) {
  const withProtocol = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  const url = new URL(withProtocol);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error("Only public HTTP and HTTPS websites are supported.");
  const host = normalizeUrlHostname(url.hostname);
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) throw new Error("Local and internal network addresses cannot be audited.");
  const addresses = isIP(host) ? [{ address: host, family: isIP(host) as 4|6 }] : await lookup(host, { all: true });
  if (!addresses.length || addresses.some((entry) => isPrivateAddress(entry.address))) throw new Error("The target domain resolves to a private network address.");
  return { url, address: addresses[0].address, family: addresses[0].family as 4|6 };
}

async function fetchText(target: ResolvedTarget, timeoutMs = 9000, redirects = 0): Promise<{ status: number; text: string; url: URL }> {
  const { url, address, family } = target;
  return new Promise((resolve,reject)=>{
    const transport=url.protocol==="https:"?httpsRequest:httpRequest;
    const pinnedLookup = (_hostname:string, options:unknown, callback:(error:Error|null,address:string|{address:string;family:number}[],family?:number)=>void) => {
      if (typeof options === "object" && options !== null && "all" in options && options.all) callback(null,[{address,family}]);
      else callback(null,address,family);
    };
    const request=transport(url,{method:"GET",headers:{"User-Agent":"SignalGEO-Audit/1.1",Accept:"text/html,text/plain,application/xml;q=0.9,*/*;q=0.1"},lookup:pinnedLookup as never},response=>{
      const location=response.headers.location;
      if(response.statusCode&&response.statusCode>=300&&response.statusCode<400&&location){response.resume();if(redirects>=2){reject(new Error("The website exceeded the redirect limit."));return;}void validateUrl(new URL(location,url).toString()).then(next=>fetchText(next,timeoutMs,redirects+1)).then(resolve,reject);return;}
      const declared=Number(response.headers["content-length"]||0);if(declared>2_000_000){response.destroy();reject(new Error("The page exceeds the 2 MB audit limit."));return;}
      const chunks:Buffer[]=[];let size=0;
      response.on("data",(chunk:Buffer)=>{size+=chunk.length;if(size>1_500_000){response.destroy(new Error("The page exceeds the 1.5 MB streaming audit limit."));return;}chunks.push(chunk);});
      response.on("end",()=>resolve({status:response.statusCode||0,text:Buffer.concat(chunks,size).toString("utf8"),url}));
      response.on("error",reject);
    });
    request.setTimeout(timeoutMs,()=>request.destroy(new Error("The website response timed out.")));
    request.on("error",reject);request.end();
  });
}

const match = (html: string, regex: RegExp) => html.match(regex)?.[1]?.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() || "";
const count = (html: string, regex: RegExp) => (html.match(regex) || []).length;
const check = (value: Omit<AuditCheck, "score" | "status"> & { level: "pass" | "warn" | "fail" }): AuditCheck => ({ ...value, status: value.level, score: value.level === "pass" ? value.maxScore : value.level === "warn" ? Math.round(value.maxScore * .5) : 0 });

export async function POST(request: Request) {
  const started = Date.now();
  try {
    const limited=await rateLimit(request,"site-audit",20,60);if(!limited.ok)return NextResponse.json({error:"Website audit rate limit exceeded."},{status:429,headers:{"Retry-After":String(limited.retryAfter)}});
    const body = await request.json() as { url?: string };
    if (!body.url?.trim()) return NextResponse.json({ error: "Enter a brand website." }, { status: 400 });
    const requested = await validateUrl(body.url.trim());
    const home = await fetchText(requested);
    if (home.status >= 400) return NextResponse.json({ error: `The website returned HTTP ${home.status}.` }, { status: 422 });
    const origin = home.url.origin;
    const [robots, sitemap, llms] = await Promise.allSettled([
      fetchText(await validateUrl(`${origin}/robots.txt`), 6000),
      fetchText(await validateUrl(`${origin}/sitemap.xml`), 6000),
      fetchText(await validateUrl(`${origin}/llms.txt`), 6000),
    ]);
    const html = home.text;
    const contentHtml = html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ");
    const visibleText = contentHtml.replace(/<[^>]+>/g, " ").replace(/&[a-z0-9#]+;/gi, " ").replace(/\s+/g, " ");
    const robotsResult = robots.status === "fulfilled" ? robots.value : { status: 0, text: "" };
    const sitemapResult = sitemap.status === "fulfilled" ? sitemap.value : { status: 0, text: "" };
    const llmsResult = llms.status === "fulfilled" ? llms.value : { status: 0, text: "" };
    const title = match(html, /<title[^>]*>([\s\S]*?)<\/title>/i);
    const description = match(html, /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)/i) || match(html, /<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i);
    const schemaBlocks = count(html, /<script[^>]+type=["']application\/ld\+json["']/gi);
    const hasOrgSchema = /"@type"\s*:\s*"(Organization|Corporation|LocalBusiness|Brand)"/i.test(html);
    const hasContentSchema = /"@type"\s*:\s*"(Article|Product|FAQPage|HowTo|Review|WebPage)"/i.test(html);
    const internalLinks = count(html, new RegExp(`href=["'](?:${origin.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}|/|#)`, "gi"));
    const headings = count(html, /<h[1-3][^>]*>/gi);
    const canonical = /<link[^>]+rel=["']canonical["']/i.test(html);
    const noindex = /<meta[^>]+name=["']robots["'][^>]+content=["'][^"']*noindex/i.test(html);
    const hasAuthor = /(?:"author"\s*:|rel=["']author["']|class=["'][^"']*author)/i.test(html);
    const hasModified = /(?:dateModified|article:modified_time|last updated|updated on)/i.test(html);
    const hasCitations = /(?:references|sources|bibliography|data source|cite>|<blockquote)/i.test(contentHtml);
    const hasFaq = /(?:FAQ|Frequently Asked Questions|<details)/i.test(contentHtml);
    const evidenceSignals = count(visibleText, /(?:\b\d+(?:\.\d+)?%|research shows|data shows|according to|certified|tested)/gi);
    const words = visibleText.split(/\s+/).filter(Boolean).length;
    const robotsBlocksAI = /user-agent:\s*(?:gptbot|claudebot|perplexitybot|google-extended)[\s\S]{0,200}?disallow:\s*\//i.test(robotsResult.text);

    const checks: AuditCheck[] = [
      check({ id: "index", label: "Crawlability and indexability", category: "Discovery", level: noindex ? "fail" : "pass", maxScore: 12, detail: noindex ? "The homepage declares noindex" : "The homepage allows indexing", evidence: noindex ? "meta robots: noindex" : `HTTP ${home.status}`, action: "Remove unintended noindex directives and confirm production returns HTTP 200." }),
      check({ id: "robots", label: "AI crawler policy", category: "Discovery", level: robotsResult.status === 200 ? (robotsBlocksAI ? "warn" : "pass") : "warn", maxScore: 8, detail: robotsBlocksAI ? "Some AI crawlers may be blocked" : robotsResult.status === 200 ? "robots.txt is available" : "robots.txt was not found", evidence: robotsResult.status ? `HTTP ${robotsResult.status}` : "No response", action: "Set explicit policies for GPTBot, ClaudeBot, PerplexityBot, and Google-Extended." }),
      check({ id: "sitemap", label: "XML sitemap", category: "Discovery", level: sitemapResult.status === 200 && /<urlset|<sitemapindex/i.test(sitemapResult.text) ? "pass" : "fail", maxScore: 8, detail: sitemapResult.status === 200 ? "sitemap.xml is readable" : "A standard sitemap was not found", evidence: `HTTP ${sitemapResult.status || "—"}`, action: "Publish sitemap.xml and include lastmod for important content." }),
      check({ id: "metadata", label: "Clear page positioning", category: "Understanding", level: title && description ? "pass" : title ? "warn" : "fail", maxScore: 10, detail: title && description ? "Title and description are present" : "Title or description is missing", evidence: `${title.length} title characters · ${description.length} description characters`, action: "Use one verifiable sentence to explain who the brand is, who it serves, and what it solves." }),
      check({ id: "headings", label: "Semantic content structure", category: "Understanding", level: headings >= 4 ? "pass" : headings >= 2 ? "warn" : "fail", maxScore: 8, detail: `${headings} H1–H3 headings`, evidence: `${internalLinks} internal links · approximately ${words} words`, action: "Use one H1 and organize questions, answers, evidence, and fit scenarios with H2 and H3 headings." }),
      check({ id: "schema", label: "Structured entity data", category: "Understanding", level: hasOrgSchema && hasContentSchema ? "pass" : schemaBlocks ? "warn" : "fail", maxScore: 12, detail: hasOrgSchema && hasContentSchema ? "Brand and content schema are present" : `${schemaBlocks} JSON-LD blocks`, evidence: `Organization: ${hasOrgSchema ? "yes" : "no"} · content type: ${hasContentSchema ? "yes" : "no"}`, action: "Add Organization or Brand schema plus Product, Article, or FAQPage schema where appropriate." }),
      check({ id: "identity", label: "Authorship and freshness", category: "Trust", level: hasAuthor && hasModified ? "pass" : hasAuthor || hasModified ? "warn" : "fail", maxScore: 10, detail: `${hasAuthor ? "Author found" : "No author found"} · ${hasModified ? "Update date found" : "No update date found"}`, evidence: canonical ? "Canonical is set" : "Canonical was not found", action: "Show the author or reviewer, relevant credentials, original publish date, and last updated date." }),
      check({ id: "evidence", label: "Facts and source evidence", category: "Trust", level: evidenceSignals >= 5 && hasCitations ? "pass" : evidenceSignals >= 2 ? "warn" : "fail", maxScore: 12, detail: `${evidenceSignals} data or validation signals`, evidence: hasCitations ? "A sources or references section was found" : "No clear sources section was found", action: "Add definitions, external sources, test methods, and dates to material claims." }),
      check({ id: "faq", label: "Direct-answer blocks", category: "Citation", level: hasFaq ? "pass" : "warn", maxScore: 8, detail: hasFaq ? "FAQ or question-and-answer structure found" : "No explicit question-and-answer section found", evidence: `${headings} semantic headings`, action: "Add real customer questions and lead each answer with a concise 40–80 word response." }),
      check({ id: "llms", label: "LLM navigation file", category: "Citation", level: llmsResult.status === 200 && llmsResult.text.trim().length > 40 ? "pass" : "warn", maxScore: 5, detail: llmsResult.status === 200 ? "llms.txt is available" : "llms.txt was not found (optional)", evidence: `HTTP ${llmsResult.status || "—"}`, action: "Optionally use llms.txt to summarize official entities, core pages, and licensing. It does not replace site content." }),
      check({ id: "canonical", label: "Canonical URL and sharing metadata", category: "Citation", level: canonical && /property=["']og:/i.test(html) ? "pass" : canonical ? "warn" : "fail", maxScore: 7, detail: canonical ? "Canonical is set" : "Canonical is missing", evidence: /property=["']og:/i.test(html) ? "Open Graph is configured" : "Open Graph is incomplete", action: "Standardize canonical URLs and provide stable titles, descriptions, images, and shareable URLs." }),
    ];
    const score = checks.reduce((sum, item) => sum + item.score, 0);
    const failures = checks.filter((item) => item.status !== "pass").sort((a, b) => (b.maxScore - b.score) - (a.maxScore - a.score));
    const priorities = failures.slice(0, 4).map((item, index) => ({ title: item.action, impact: `Up to ${item.maxScore - item.score} readiness points`, effort: (["Low", "Medium", "Medium", "High"] as const)[index], reason: `${item.label}: ${item.detail}` }));
    const result: SiteAuditResult = {
      url: home.url.toString(), domain: home.url.hostname, title, description, score, grade: score >= 85 ? "A" : score >= 70 ? "B" : score >= 50 ? "C" : "D", auditedAt: new Date().toISOString(), fetchMs: Date.now() - started,
      pages: { homepage: home.status, robots: robotsResult.status, sitemap: sitemapResult.status, llms: llmsResult.status },
      stats: { schemaBlocks, internalLinks, headings, words, evidenceSignals }, checks, priorities,
    };
    const context=requestContext(request);
    const auditId = await saveSiteAudit(result,context.workspace,context.actor);
    return NextResponse.json({ result, auditId, persistence: auditId ? "postgres" : "browser-only" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Website audit failed.";
    return NextResponse.json({ error: message.includes("abort") ? "The website response timed out." : message }, { status: 422 });
  }
}
