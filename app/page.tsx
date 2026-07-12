"use client";

import {
  Activity, AlertTriangle, ArrowDownRight, ArrowRight, ArrowUpRight, BarChart3, Bell,
  BrainCircuit, Check, CheckCircle2, ChevronDown, ChevronRight, CircleHelp,
  Clock3, Copy, Download, ExternalLink, FileSearch, Filter, Gauge, Globe2,
  Lightbulb, Link2, Menu, MessageSquareText, MoreHorizontal, Network,
  PanelLeftClose, Play, Plus, Radar, RefreshCw, Settings2, ShieldCheck,
  ServerCog, Sparkles, Target, TrendingUp, Users, WandSparkles, X, XCircle, Zap,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createDemoResult, defaultProject } from "@/lib/demo-data";
import type { Metric, ProjectConfig, ProviderId, ScanResult } from "@/lib/types";
import type { SiteAuditResult } from "@/lib/site-audit";

type View = "overview" | "audit" | "prompts" | "models" | "competitors" | "citations" | "actions" | "history" | "method" | "settings";

const modelCatalog: { id: ProviderId; name: string; short: string; region: "United States" | "China"; search: "Native search" | "Shared retrieval" }[] = [
  { id: "openai", name: "ChatGPT", short: "GPT", region: "United States", search: "Native search" },
  { id: "anthropic", name: "Claude", short: "CL", region: "United States", search: "Native search" },
  { id: "perplexity", name: "Perplexity", short: "PX", region: "United States", search: "Native search" },
  { id: "gemini", name: "Gemini", short: "GM", region: "United States", search: "Native search" },
  { id: "deepseek", name: "DeepSeek", short: "DS", region: "China", search: "Shared retrieval" },
  { id: "qwen", name: "Qwen", short: "QW", region: "China", search: "Shared retrieval" },
  { id: "doubao", name: "Doubao", short: "DB", region: "China", search: "Shared retrieval" },
  { id: "glm", name: "Zhipu GLM", short: "GL", region: "China", search: "Shared retrieval" },
  { id: "kimi", name: "Kimi", short: "KM", region: "China", search: "Shared retrieval" },
];

const navGroups = [
  { label: "MONITOR", items: [
    { id: "overview" as View, label: "Overview", icon: BarChart3 },
    { id: "audit" as View, label: "Website GEO Audit", icon: Globe2, dot: true },
    { id: "prompts" as View, label: "Prompt Lab", icon: MessageSquareText },
    { id: "models" as View, label: "Model Radar", icon: Radar },
    { id: "history" as View, label: "Runs & Schedules", icon: Clock3 },
  ]},
  { label: "INSIGHTS", items: [
    { id: "competitors" as View, label: "Competitive Landscape", icon: Users },
    { id: "citations" as View, label: "Citation Intelligence", icon: Link2, dot: true },
    { id: "actions" as View, label: "GEO Actions", icon: WandSparkles },
  ]},
];

function BrandMark({ compact = false }: { compact?: boolean }) {
  return <div className="brand-mark">
    <span className="brand-icon"><span /></span>
    {!compact && <span>Signal<span>GEO</span></span>}
  </div>;
}

function Delta({ value, inverse = false }: { value: number; inverse?: boolean }) {
  const positive = inverse ? value < 0 : value > 0;
  return <span className={`delta ${positive ? "positive" : "negative"}`}>
    {positive ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
    {Math.abs(value).toFixed(1)}
  </span>;
}

function MetricCard({ metric }: { metric: Metric }) {
  return <div className={`metric-card tone-${metric.tone}`}>
    <div className="metric-top"><span>{metric.label}</span><CircleHelp size={14} /></div>
    <div className="metric-value-row"><strong>{metric.value}</strong><Delta value={metric.delta} inverse={metric.label === "Average Rank"} /></div>
    <p>{metric.detail}</p>
    <span className="metric-glow" />
  </div>;
}

function LineChart({ data }: { data: ScanResult["trend"] }) {
  const width = 720, height = 250, left = 26, top = 14, bottom = 28;
  const x = (i: number) => data.length === 1 ? width / 2 : left + i * ((width - left * 2) / (data.length - 1));
  const y = (v: number) => top + (100 - v) * ((height - top - bottom) / 100);
  const path = (key: "visibility" | "citations" | "competitors") => data.map((d, i) => `${i ? "L" : "M"}${x(i)},${y(d[key])}`).join(" ");
  const area = `${path("visibility")} L${x(data.length - 1)},${height - bottom} L${x(0)},${height - bottom} Z`;
  return <div className="chart-wrap">
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Eight-week visibility trend">
      <defs>
        <linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6c5ce7" stopOpacity=".24"/><stop offset="1" stopColor="#6c5ce7" stopOpacity="0"/></linearGradient>
      </defs>
      {[20, 40, 60, 80, 100].map((v) => <g key={v}><line className="grid-line" x1={left} x2={width-left} y1={y(v)} y2={y(v)}/><text className="axis-label" x="0" y={y(v)+4}>{v}</text></g>)}
      <path d={area} fill="url(#area)" />
      <path d={path("competitors")} className="chart-path competitor" />
      <path d={path("citations")} className="chart-path citation" />
      <path d={path("visibility")} className="chart-path visibility" />
      {data.map((d, i) => <g key={d.label}>
        <circle cx={x(i)} cy={y(d.visibility)} r="3.5" className="chart-dot" />
        <text className="axis-label x" x={x(i)} y={height-7}>{d.label}</text>
      </g>)}
    </svg>
  </div>;
}

function CardHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return <div className="card-header"><div><h3>{title}</h3>{subtitle && <p>{subtitle}</p>}</div>{action}</div>;
}

function ModelLogo({ id, size = "md" }: { id: ProviderId; size?: "sm" | "md" }) {
  const model = modelCatalog.find((x) => x.id === id);
  return <span className={`model-logo model-${id} ${size}`}>{model?.short || id.slice(0, 2).toUpperCase()}</span>;
}

function ModelPerformance({ result, onOpen }: { result: ScanResult; onOpen: ()=>void }) {
  return <div className="panel model-panel">
    <CardHeader title="Model Performance" subtitle="Cross-model differences on the same blinded prompt set" action={<button className="text-button" onClick={onOpen}>View radar <ChevronRight size={15}/></button>} />
    <div className="model-list">
      {result.modelPerformance.map((model) => <div className="model-row" key={model.id}>
        <ModelLogo id={model.id} />
        <div className="model-name"><strong>{model.name}</strong><span>{model.status === "unavailable" ? "No valid observations" : `${model.region === "US" ? "US model" : "China model"} · ${model.retrieval === "shared" ? "shared retrieval" : "native search"}`}</span></div>
        <div className="bar-cell"><div className="mini-bar"><span style={{width: `${model.visibility}%`}} /></div><b>{model.visibility}</b></div>
        <Delta value={model.change} />
      </div>)}
    </div>
  </div>;
}

function Rankings({ result, expanded = false }: { result: ScanResult; expanded?: boolean }) {
  const rows = expanded ? result.rankings : result.rankings.slice(0, 5);
  return <div className="panel ranking-panel">
    <CardHeader title="Category Ranking" subtitle={`${result.project.market} · ${result.project.category}`} action={<div className="legend-pill"><ShieldCheck size={14}/> {result.sampleSize} observations</div>} />
    <div className="table-scroll"><table>
      <thead><tr><th>Rank</th><th>Brand</th><th>Visibility</th><th>Share of Voice</th><th>Mentions</th><th>Avg. Rank</th><th>Official Citations</th><th>Change</th></tr></thead>
      <tbody>{rows.map((row) => <tr key={row.brand} className={row.isTarget ? "target-row" : ""}>
        <td><span className={`rank rank-${row.rank}`}>{row.rank}</span></td>
        <td><div className="brand-cell"><span className="brand-avatar">{row.brand.slice(0,1)}</span><div><strong>{row.brand}</strong><span>{row.domain}</span></div>{row.isTarget && <em>Your brand</em>}</div></td>
        <td><strong>{row.score.toFixed(1)}</strong></td><td>{row.share.toFixed(1)}%</td><td>{row.mentions}</td><td>#{row.avgRank.toFixed(1)}</td><td>{row.citationRate.toFixed(1)}%</td><td><Delta value={row.change}/></td>
      </tr>)}</tbody>
    </table></div>
  </div>;
}

function OpportunityBadge({ value }: { value: ScanResult["prompts"][number]["opportunity"] }) {
  return <span className={`opportunity ${value.toLowerCase().replace(/\s+/g,"-")}`}>{value}</span>;
}

function PromptTable({ result, full = false, onMethod }: { result: ScanResult; full?: boolean; onMethod?:()=>void }) {
  const [intent, setIntent] = useState("All intents");
  const [selected,setSelected]=useState<string|null>(null);
  const visible = result.prompts.filter((p) => intent === "All intents" || p.intent === intent).slice(0, full ? 99 : 5);
  return <div className="panel prompt-panel">
    <CardHeader title={full ? "Blinded Prompt Lab" : "Prompt Opportunities"} subtitle="The target brand is removed from model inputs to reduce direct prompting bias" action={<div className="segmented mini">{["All intents","Discovery","Comparison","Purchase","Validation"].map((x) => <button key={x} className={intent===x?"active":""} onClick={()=>setIntent(x)}>{x}</button>)}</div>} />
    {full && <div className="method-strip"><ShieldCheck size={18}/><div><strong>Blinded testing enabled</strong><span>Repetition count is deployment-configured. Brand aliases are used only for entity resolution, never in model prompts.</span></div><button onClick={onMethod}>View method</button></div>}
    <div className="prompt-list">
      {visible.map((prompt) => <div className="prompt-row" key={prompt.id}>
        <div className="prompt-intent">{prompt.intent}</div>
        <div className="prompt-query"><strong>{prompt.query}</strong><span>{prompt.cluster} · {prompt.models} models</span></div>
        <div className="prompt-visibility"><div><span style={{width:`${prompt.visibility}%`}}/></div><b>{prompt.visibility}%</b></div>
        <div className="prompt-rank">{prompt.rank ? `#${prompt.rank}` : "—"}<span>rank</span></div>
        <OpportunityBadge value={prompt.opportunity}/><button className="icon-button" aria-label={`Inspect prompt ${prompt.id}`} onClick={()=>setSelected(selected===prompt.id?null:prompt.id)}><ChevronRight size={17}/></button>
      </div>)}
    </div>
    {selected&&result.prompts.find(prompt=>prompt.id===selected)&&<div className="prompt-detail"><FileSearch/><div><strong>Prompt evidence summary</strong><span>{result.prompts.find(prompt=>prompt.id===selected)!.mentions} mentions across {result.prompts.find(prompt=>prompt.id===selected)!.models} valid providers · visibility {result.prompts.find(prompt=>prompt.id===selected)!.visibility}% · average rank {result.prompts.find(prompt=>prompt.id===selected)!.rank?`#${result.prompts.find(prompt=>prompt.id===selected)!.rank}`:"not ranked"}</span></div><button onClick={()=>setSelected(null)}><X/></button></div>}
  </div>;
}

function Sources({ result, full = false }: { result: ScanResult; full?: boolean }) {
  const [gapsOnly,setGapsOnly]=useState(false);
  const filtered=gapsOnly?result.sources.filter(source=>!source.targetCited):result.sources;
  const rows = full ? filtered : filtered.slice(0, 5);
  const totalCitations = result.sources.reduce((sum, source)=>sum+source.citations,0);
  const gaps = result.sources.filter((source)=>!source.targetCited).length;
  return <div className="panel sources-panel">
    <CardHeader title="Citation Source Intelligence" subtitle="Which domains models repeatedly trust, and whether your brand is present" action={<button className="filter-button" onClick={()=>setGapsOnly(!gapsOnly)}><Filter size={14}/> {gapsOnly?"Citation gaps":"All sources"} <ChevronDown size={14}/></button>} />
    {full && <div className="source-summary">
      <div><Link2/><strong>{totalCitations}</strong><span>Top-source citations</span></div><div><Network/><strong>{result.sources.length}</strong><span>Unique domains</span></div><div><Target/><strong>{gaps}</strong><span>Citation gaps</span></div><div><TrendingUp/><strong>{result.metrics.find((metric)=>metric.label==="Official Citation Rate")?.value||"—"}</strong><span>Official citation rate</span></div>
    </div>}
    <div className="source-list">{rows.map((source, i) => <div className="source-row" key={source.domain}>
      <span className="source-rank">{String(i+1).padStart(2,"0")}</span>
      <span className="site-icon">{source.domain.slice(0,1).toUpperCase()}</span>
      <div className="source-domain"><strong>{source.domain}</strong><span>{source.type}</span></div>
      <div className="source-number"><b>{source.citations}</b><span>citations</span></div>
      <div className="coverage-dots">{Array.from({length:6}).map((_,j)=><i key={j} className={j<source.modelCoverage?"on":""}/>)}</div>
      <div className={`presence ${source.targetCited?"yes":"no"}`}>{source.targetCited?<><Check size={13}/> Cited</>:"Citation gap"}</div>
      <div className="affinity"><b>{source.affinity}</b><span>affinity</span></div>
      <button className="icon-button" aria-label={`Open ${source.domain}`} onClick={()=>window.open(`https://${source.domain}`,"_blank","noopener,noreferrer")}><ExternalLink size={15}/></button>
    </div>)}</div>
  </div>;
}

function Actions({ result, compact = false, onUpdate, onBrief }: { result: ScanResult; compact?: boolean; onUpdate: (id:string,status:"To Do"|"In Progress"|"Done")=>void; onBrief: ()=>void }) {
  const update = (id: string, status: "To Do"|"In Progress"|"Done") => onUpdate(id, status === "To Do" ? "In Progress" : status === "In Progress" ? "Done" : "To Do");
  return <div className="panel actions-panel">
    <CardHeader title="Priority GEO Actions" subtitle="Every recommendation includes prompt evidence, impact, effort, and ownership" action={<button className="primary-soft" onClick={onBrief}><Sparkles size={15}/> Export content brief</button>} />
    <div className="action-list">{result.recommendations.slice(0, compact ? 3 : 99).map((item) => <div className="action-card" key={item.id}>
      <div className={`priority ${item.priority}`}>{item.priority}</div>
      <div className="action-main"><div className="action-title"><h4>{item.title}</h4><span className={`status ${item.status.toLowerCase().replace(/\s+/g,"-")}`}>{item.status}</span></div><p>{item.rationale}</p><div className="evidence"><FileSearch size={14}/>{item.evidence}</div></div>
      <div className="action-impact"><b>{item.impact}</b><span>estimated impact</span></div>
      <div className="action-meta"><span>Effort · {item.effort}</span><span>{item.owner}</span></div>
      <button className="action-button" onClick={()=>update(item.id,item.status)}>{item.status === "To Do" ? "Start" : item.status === "In Progress" ? "Complete" : "Reopen"}<ArrowRight size={14}/></button>
    </div>)}</div>
  </div>;
}

function Overview({ result, onNavigate, onAction, onBrief }: { result: ScanResult; onNavigate: (v: View)=>void; onAction:(id:string,status:"To Do"|"In Progress"|"Done")=>void; onBrief:()=>void }) {
  const latest = result.trend.at(-1), previous = result.trend.at(-2);
  const visibilityChange = latest&&previous ? Number((latest.visibility-previous.visibility).toFixed(1)) : null;
  const citationChange = latest&&previous ? Number((latest.citations-previous.citations).toFixed(1)) : null;
  return <>
    <div className="insight-banner"><span className="insight-icon"><Zap size={18}/></span><div><b>{visibilityChange===null?"Current measurement baseline":"Change since the previous valid run"}</b><span>{visibilityChange===null?`${result.project.brand} has ${result.sampleSize} valid observations in this report.`:<>{result.project.brand} visibility changed <strong>{visibilityChange>0?"+":""}{visibilityChange}</strong> points and official citation rate changed <strong>{citationChange!>0?"+":""}{citationChange}pt</strong>.</>}</span></div><button onClick={()=>onNavigate("actions")}>View actions <ArrowRight size={15}/></button></div>
    <div className="metric-grid">{result.metrics.map((metric)=><MetricCard metric={metric} key={metric.label}/>)}</div>
    <div className="overview-grid">
      <div className="panel trend-panel"><CardHeader title="Visibility Trend" subtitle={result.project.mode==="demo"?"Eight-week sample trend":`${result.trend.length} persisted runs · fixed measurement scope`} action={<div className="chart-legend"><span className="target">Target brand</span><span className="cite">Official citations</span><span className="comp">Category leader</span></div>}/><LineChart data={result.trend}/></div>
      <ModelPerformance result={result} onOpen={()=>onNavigate("models")}/>
    </div>
    <Rankings result={result}/>
    <div className="split-grid"><PromptTable result={result} onMethod={()=>onNavigate("method")}/><Sources result={result}/></div>
    <Actions result={result} compact onUpdate={onAction} onBrief={onBrief}/>
  </>;
}

function ModelsView({ result, onEdit }: { result: ScanResult; onEdit:()=>void }) {
  return <>
    <div className="section-intro"><div><span className="eyebrow">CROSS-MODEL INTELLIGENCE</span><h2>The same brand lives in a different world inside every model</h2><p>Separate mentions, rank, citations, and availability to identify model-preference issues versus execution failures.</p></div><button className="secondary-button" onClick={onEdit}><Plus size={16}/> Configure models</button></div>
    <div className="model-score-grid">{result.modelPerformance.map((m)=><div className="model-score-card" key={m.id}><div className="model-card-top"><ModelLogo id={m.id}/><div><strong>{m.name}</strong><span>{m.region === "US" ? "United States" : "China"} · {m.retrieval === "native" ? "native web evidence" : "shared retrieval"}</span></div><MoreHorizontal size={18}/></div><div className="radial" style={{"--score":m.visibility} as React.CSSProperties}><strong>{m.visibility}</strong><span>visibility</span></div><div className="model-stats"><div><b>{m.mentionRate}%</b><span>mentions</span></div><div><b>#{m.avgRank}</b><span>avg. rank</span></div><div><b>{m.citationRate}%</b><span>citations</span></div></div><div className="model-change"><Delta value={m.change}/> vs. previous scan</div></div>)}</div>
    <div className="panel matrix-panel"><CardHeader title="Model × Metric Matrix" subtitle="Only measured values from valid observations are shown"/><table><thead><tr><th>Model</th><th>Visibility</th><th>Mention Rate</th><th>Average Rank</th><th>Official Citations</th><th>Retrieval</th><th>Status</th></tr></thead><tbody>{result.modelPerformance.map((m)=><tr key={m.id}><td><ModelLogo id={m.id} size="sm"/><strong>{m.name}</strong></td><td><span className="heat" style={{"--alpha":Math.max(.08,m.visibility/120)} as React.CSSProperties}>{Math.round(m.visibility)}</span></td><td>{m.mentionRate}%</td><td>{m.avgRank?`#${m.avgRank}`:"—"}</td><td>{m.citationRate}%</td><td>{m.retrieval}</td><td>{m.status}</td></tr>)}</tbody></table></div>
  </>;
}

function WebsiteAuditView({ website }: { website: string }) {
  const [url, setUrl] = useState(website);
  const [audit, setAudit] = useState<SiteAuditResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selectedCheck,setSelectedCheck]=useState<string|null>(null);
  const runAudit = async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/site-audit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Audit failed");
      setAudit(data.result);
    } catch (err) { setError(err instanceof Error ? err.message : "Audit failed"); }
    finally { setLoading(false); }
  };
  const displayTitle = audit?.domain;
  const displayDescription = audit?.title && audit.description
    ? "The homepage returned readable title and description metadata. Structural checks and recommendations are shown in English below."
    : "The homepage is missing readable title or description metadata. Review the remediation checks below.";
  return <>
    <div className="audit-hero">
      <div><span className="eyebrow">INSTANT GEO READINESS AUDIT</span><h2>Make your website discoverable, understandable, and trustworthy to AI</h2><p>No model API key required. Audit crawlability, entities, structured data, evidence, and citation readiness in about 10 seconds.</p></div>
      <div className="audit-search"><Globe2 size={17}/><input aria-label="Brand website" value={url} onChange={(e)=>setUrl(e.target.value)} onKeyDown={(e)=>e.key==="Enter"&&runAudit()} placeholder="example.com"/><button onClick={runAudit} disabled={loading}>{loading?<RefreshCw className="spinning" size={16}/>:<Gauge size={16}/>} {loading?"Auditing":"Run audit"}</button></div>
      {error&&<div className="audit-error"><AlertTriangle size={15}/>{error}</div>}
    </div>
    {!audit ? <div className="audit-empty">
      <div className="audit-radar"><Globe2/><span/><i/></div><h3>An actionable technical and content readiness audit</h3><p>SignalGEO reads public pages only. It never submits forms, signs in, or modifies the website.</p>
      <div className="audit-pillars"><div><SearchIcon/><strong>Discovery</strong><span>Indexing, robots, sitemap</span></div><div><BrainCircuit/><strong>Understanding</strong><span>Positioning, schema, semantics</span></div><div><ShieldCheck/><strong>Trust</strong><span>Authors, dates, data, sources</span></div><div><Link2/><strong>Citation</strong><span>Answers, canonical URLs, llms.txt</span></div></div>
    </div> : <>
      <div className="audit-overview panel">
        <div className={`audit-score grade-${audit.grade}`} style={{"--audit-score":audit.score} as React.CSSProperties}><strong>{audit.score}</strong><span>/ 100</span><em>Grade {audit.grade}</em></div>
        <div className="audit-site"><span>GEO FOUNDATION READINESS</span><h2>{displayTitle}</h2><p>{displayDescription}</p><small>{audit.domain} · {audit.fetchMs}ms · {new Date(audit.auditedAt).toLocaleString("en-US")}</small></div>
        <div className="audit-stats"><div><b>{audit.stats.schemaBlocks}</b><span>Schema blocks</span></div><div><b>{audit.stats.headings}</b><span>Semantic headings</span></div><div><b>{audit.stats.internalLinks}</b><span>Internal links</span></div><div><b>{audit.stats.evidenceSignals}</b><span>Evidence signals</span></div></div>
      </div>
      <div className="audit-result-grid">
        <div className="panel audit-checks"><CardHeader title="11 GEO Foundation Checks" subtitle="Every check includes page evidence and a remediation action"/>
          <div>{audit.checks.map((item)=><div className="audit-check" key={item.id}><span className={`check-icon ${item.status}`}>{item.status==="pass"?<CheckCircle2/>:item.status==="warn"?<AlertTriangle/>:<XCircle/>}</span><div><div><strong>{item.label}</strong><em>{item.category}</em></div><p>{item.detail}</p><small>{item.evidence}</small>{selectedCheck===item.id&&<div className="check-remediation"><Lightbulb/> {item.action}</div>}</div><b>{item.score}/{item.maxScore}</b><button title={item.action} onClick={()=>setSelectedCheck(selectedCheck===item.id?null:item.id)}><ChevronRight/></button></div>)}</div>
        </div>
        <div className="panel audit-priorities"><CardHeader title="Priority Remediation Queue" subtitle="Ranked by lost points and business impact"/>
          <div>{audit.priorities.map((item,index)=><div className="audit-priority" key={item.title}><span>0{index+1}</span><div><strong>{item.title}</strong><p>{item.reason}</p><small>{item.impact} · {item.effort} effort</small></div></div>)}</div>
          <div className="audit-crawl"><h4><ServerCog size={16}/> Crawl status</h4>{Object.entries(audit.pages).map(([name,status])=><div key={name}><span>{name}</span><b className={status===200?"ok":"bad"}>{status||"Failed"}</b></div>)}</div>
        </div>
      </div>
    </>}
  </>;
}

function SearchIcon() { return <FileSearch/>; }

function ProviderHealth() {
  const [providers, setProviders] = useState<{id:ProviderId;name:string;configured:boolean;retrievalReady:boolean}[]>([]);
  const [loading, setLoading] = useState(false);
  const [testing, setTesting] = useState<ProviderId|null>(null);
  const [outcomes, setOutcomes] = useState<Partial<Record<ProviderId,string>>>({});
  const [copied, setCopied] = useState(false);
  const refresh = async () => { setLoading(true); try { const data = await fetch("/api/analyze").then((r)=>r.json()); setProviders(data.providers||[]); } finally { setLoading(false); } };
  const envExample = "OPENAI_API_KEY=...\nOPENAI_MODEL=gpt-5.6-luna\nSHARED_SEARCH_API_KEY=...";
  const copyExample = async () => { await navigator.clipboard.writeText(envExample); setCopied(true); window.setTimeout(()=>setCopied(false),1800); };
  const testProvider = async (id:ProviderId) => { setTesting(id); try { const response=await fetch("/api/providers/test",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({provider:id})}); const data=await response.json(); setOutcomes(old=>({...old,[id]:response.ok?`Verified · ${data.latencyMs}ms`:data.error||"Test failed"})); } finally { setTesting(null); } };
  return <>
    <div className="panel provider-health"><CardHeader title="Provider Configuration Status" subtitle="This checks server-side configuration; the first live run validates provider access, model availability, and quota" action={<button className="secondary-button" onClick={refresh}><RefreshCw className={loading?"spinning":""} size={14}/> Check configuration</button>}/>
      {!providers.length?<div className="health-empty"><ServerCog/><span>Check configuration to confirm which providers have the required server settings.</span></div>:<div className="health-grid">{providers.map((provider)=><div key={provider.id}><ModelLogo id={provider.id}/><span><strong>{provider.name}</strong><small>{outcomes[provider.id]||(!provider.configured?"Missing server credential":provider.retrievalReady?"Required settings present":"Credential set · retrieval missing")}</small></span><button disabled={!provider.configured||!provider.retrievalReady||testing===provider.id} onClick={()=>void testProvider(provider.id)}>{testing===provider.id?"Testing…":"Test API"}</button><i className={provider.configured&&provider.retrievalReady?"ready":"missing"}>{provider.configured&&provider.retrievalReady?<Check/>:<X/>}</i></div>)}</div>}
    </div>
    <div className="panel api-setup"><CardHeader title="Connect Real Model APIs" subtitle="A deployment administrator completes these steps once; workspace users never handle provider secrets" action={<button className="secondary-button" onClick={copyExample}><Copy size={14}/> {copied?"Copied":"Copy example"}</button>}/>
      <div className="api-setup-grid">
        <ol><li><b>Add provider keys to the server environment.</b><span>Copy <code>.env.example</code> to <code>.env</code>, add one or more API keys, and keep every secret outside the browser.</span></li><li><b>Add shared web retrieval for compatible providers.</b><span>DeepSeek, Qwen, Doubao, GLM, and Kimi require <code>SHARED_SEARCH_API_KEY</code> when retrieval enforcement is enabled.</span></li><li><b>Restart both runtime processes.</b><span>Run <code>docker compose up -d --force-recreate app worker</code>, then select <b>Check configuration</b> above and run a small live scan.</span></li></ol>
        <pre><code>{envExample}</code></pre>
      </div>
      <div className="api-note"><ShieldCheck size={15}/><span>For production, inject keys from the company secret manager and place SignalGEO behind corporate SSO. Full instructions are in <code>docs/API_INTEGRATION.md</code>.</span></div>
    </div>
  </>;
}

function SettingsView({ config, onEdit }: { config: ProjectConfig; onEdit: ()=>void }) {
  return <><div className="section-intro"><div><span className="eyebrow">PROJECT CONFIGURATION</span><h2>Project Scope and Sampling Method</h2><p>These settings define the market, demand set, models, and time boundary behind every ranking.</p></div><button className="primary-button" onClick={onEdit}><Settings2 size={16}/> Edit configuration</button></div>
    <div className="settings-grid"><div className="panel settings-card"><CardHeader title="Brand Scope"/><dl><div><dt>Brand</dt><dd>{config.brand}</dd></div><div><dt>Official domain</dt><dd>{config.website}</dd></div><div><dt>Category</dt><dd>{config.category}</dd></div><div><dt>Market</dt><dd>{config.market}</dd></div><div><dt>Audience</dt><dd>{config.audience}</dd></div></dl></div><div className="panel settings-card"><CardHeader title="Measurement Method"/><div className="method-list"><div><span><ShieldCheck/></span><div><strong>Blinded demand prompts</strong><p>Model inputs never contain the target brand, declared aliases, or official domain.</p></div></div><div><span><RefreshCw/></span><div><strong>Repeated sampling</strong><p>Each prompt and provider uses the server-configured repetition count and reports a 95% confidence interval.</p></div></div><div><span><BrainCircuit/></span><div><strong>Entity normalization</strong><p>Only exact normalized names, declared aliases, and verified hostnames are matched.</p></div></div><div><span><Link2/></span><div><strong>Attributed citation tracking</strong><p>Official citations must be returned evidence and attributed to the target brand.</p></div></div></div></div></div>
    <div className="panel"><CardHeader title="Enabled Models" subtitle={`${config.models.length} models · ${config.mode === "demo" ? "demo data" : "live APIs"}`}/><div className="enabled-models">{config.models.map((id)=><div key={id}><ModelLogo id={id}/><strong>{modelCatalog.find(x=>x.id===id)?.name}</strong><span>{modelCatalog.find(x=>x.id===id)?.search}</span><CheckCircle2 size={16}/></div>)}</div></div><ProviderHealth/></>;
}

function SetupModal({ config, onClose, onRun }: { config: ProjectConfig; onClose: ()=>void; onRun: (c: ProjectConfig)=>void }) {
  const [draft, setDraft] = useState(config);
  const [step, setStep] = useState(1);
  const set = (key: keyof ProjectConfig, value: ProjectConfig[keyof ProjectConfig]) => setDraft((old)=>({...old,[key]:value}));
  const toggleModel = (id: ProviderId) => set("models", draft.models.includes(id) ? draft.models.filter(x=>x!==id) : [...draft.models,id]);
  return <div className="modal-backdrop" onMouseDown={onClose}><div className="setup-modal" onMouseDown={(e)=>e.stopPropagation()}>
    <div className="setup-head"><div><BrandMark/><span>Create / edit monitoring project</span></div><button aria-label="Close setup" onClick={onClose}><X/></button></div>
    <div className="setup-progress">{["Brand scope","Demand prompts","Models and run"].map((x,i)=><button key={x} className={step===i+1?"active":step>i+1?"done":""} onClick={()=>setStep(i+1)}><span>{step>i+1?<Check size={14}/>:i+1}</span>{x}</button>)}</div>
    <div className="setup-body">
      {step===1 && <div className="form-step"><span className="eyebrow">STEP 01</span><h2>Define the market you want to measure</h2><p>More specific categories, markets, and audiences produce more decision-useful rankings.</p><div className="form-grid"><label>Brand name<input value={draft.brand} onChange={e=>set("brand",e.target.value)} /></label><label>Official website<input value={draft.website} onChange={e=>set("website",e.target.value)} /></label><label>Brand aliases<input value={(draft.aliases||[]).join(", ")} onChange={e=>set("aliases",e.target.value.split(",").map(x=>x.trim()).filter(Boolean))} placeholder="Legal name, abbreviation" /></label><label>Tracked competitors<input value={(draft.trackedCompetitors||[]).join(", ")} onChange={e=>set("trackedCompetitors",e.target.value.split(",").map(x=>x.trim()).filter(Boolean))} placeholder="Competitor A, Competitor B" /></label><label className="wide">Category / segment<input value={draft.category} onChange={e=>set("category",e.target.value)} /></label><label>Target market<input value={draft.market} onChange={e=>set("market",e.target.value)} /></label><label>Target audience<input value={draft.audience} onChange={e=>set("audience",e.target.value)} /></label></div><div className="form-note"><Lightbulb size={18}/><span><strong>Entity safety:</strong> Aliases are used only after responses return. They are removed from every blinded model prompt.</span></div></div>}
      {step===2 && <div className="form-step"><span className="eyebrow">STEP 02</span><h2>Define anonymous customer needs</h2><p>Enter one demand theme per line. SignalGEO expands them into discovery, comparison, purchase, and validation prompts.</p><label className="keyword-label">Demand themes (5–8)<textarea rows={9} value={draft.keywords.join("\n")} onChange={e=>set("keywords",e.target.value.split("\n"))}/><span>{draft.keywords.filter(Boolean).length} / 8 themes</span></label><div className="prompt-preview"><div><ShieldCheck size={18}/><strong>Blinded prompt preview</strong></div><p>In {draft.market}, for {draft.audience}, recommend {draft.category} related to “{draft.keywords[0]}”. List up to 10 brands and explain each choice.</p><small>The target brand “{draft.brand}” will not appear in the model prompt.</small></div></div>}
      {step===3 && <div className="form-step"><span className="eyebrow">STEP 03</span><h2>Select the AI ecosystems to observe</h2><p>Include both US and China-based models. Native-search and shared-retrieval results are reported separately.</p><div className="model-picker">{modelCatalog.map(m=><button key={m.id} className={draft.models.includes(m.id)?"selected":""} onClick={()=>toggleModel(m.id)}><ModelLogo id={m.id}/><div><strong>{m.name}</strong><span>{m.region} · {m.search}</span></div><i>{draft.models.includes(m.id)&&<Check size={13}/>}</i></button>)}</div><div className="mode-picker"><button className={draft.mode==="demo"?"active":""} onClick={()=>set("mode","demo")}><Play/><div><strong>Demo mode</strong><span>Complete sample report with no API key required</span></div></button><button className={draft.mode==="live"?"active":""} onClick={()=>set("mode","live")}><Activity/><div><strong>Live APIs</strong><span>Use credentials stored in server environment variables</span></div></button></div><div className="run-estimate"><Activity size={15}/><span><strong>{draft.keywords.filter(Boolean).slice(0,6).length * draft.models.length}</strong> base prompt-provider combinations; final observations use the server-configured repetition count</span></div></div>}
    </div>
    <div className="setup-foot"><button className="secondary-button" onClick={step===1?onClose:()=>setStep(step-1)}>{step===1?"Cancel":"Back"}</button>{step<3?<button className="primary-button" onClick={()=>setStep(step+1)}>Continue <ArrowRight size={15}/></button>:<button className="primary-button" disabled={!draft.models.length} onClick={()=>onRun(draft)}><Play size={15}/> Save and run scan</button>}</div>
  </div></div>;
}

function ScanOverlay({ brand }: { brand: string }) {
  return <div className="scan-overlay"><div className="scan-dialog"><div className="scanner"><Radar size={34}/><span/><i/><b/></div><span className="eyebrow">LIVE EXPERIMENT</span><h2>Scanning {brand} AI visibility</h2><p>Generate blinded prompts → call models → resolve brands and citations → calculate confidence</p><div className="scan-steps"><span className="done"><Check/> Prompt sample</span><span className="active"><RefreshCw/> Model responses</span><span><Network/> Entity resolution</span><span><BarChart3/> Aggregation</span></div><small>Demo scans finish quickly. Live run time depends on selected providers and rate limits.</small></div></div>;
}

type ProjectRecord = ProjectConfig & { createdAt?: string; updatedAt?: string };
type RunRecord = { id:string; status:string; progress:number; mode:string; config:ProjectConfig; result?:ScanResult; error?:string; created_at:string; completed_at?:string };
type ScheduleRecord = { id:string; project_id:string; cadence:"daily"|"weekly"|"monthly"; next_run_at:string; brand:string; category:string };

function HistoryView({ onOpen, onEdit, flash }: { onOpen:(project:ProjectConfig,result?:ScanResult)=>void; onEdit:(project:ProjectConfig)=>void; flash:(message:string)=>void }) {
  const [projects,setProjects]=useState<ProjectRecord[]>([]), [runs,setRuns]=useState<RunRecord[]>([]), [schedules,setSchedules]=useState<ScheduleRecord[]>([]), [loading,setLoading]=useState(true);
  const [cadence,setCadence]=useState<Record<string,"daily"|"weekly"|"monthly">>({});
  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [projectData,runData,scheduleData]=await Promise.all([fetch("/api/projects",{cache:"no-store"}).then(r=>r.json()),fetch("/api/runs?limit=100",{cache:"no-store"}).then(r=>r.json()),fetch("/api/schedules",{cache:"no-store"}).then(r=>r.json())]);
      setProjects(projectData.projects||[]); setRuns(runData.runs||[]); setSchedules(scheduleData.schedules||[]);
    } finally { setLoading(false); }
  },[]);
  useEffect(()=>{const timer=window.setTimeout(()=>void refresh(),0);return()=>window.clearTimeout(timer);},[refresh]);
  const createSchedule = async (projectId:string) => {
    const response=await fetch("/api/schedules",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({projectId,cadence:cadence[projectId]||"weekly"})});
    const data=await response.json(); if(!response.ok){flash(data.error||"Unable to create schedule");return;} flash("Schedule saved"); await refresh();
  };
  const removeSchedule = async (id:string) => { const response=await fetch(`/api/schedules?id=${encodeURIComponent(id)}`,{method:"DELETE"}); if(response.ok){flash("Schedule removed");await refresh();} };
  const removeProject = async (id:string) => { if(!window.confirm("Delete this project and its schedules? Historical runs will be retained."))return; const response=await fetch(`/api/projects/${encodeURIComponent(id)}`,{method:"DELETE"}); if(response.ok){flash("Project deleted");await refresh();} };
  return <>
    <div className="section-intro"><div><span className="eyebrow">DURABLE MONITORING</span><h2>Projects, historical runs, and recurring scans</h2><p>Open a prior report, maintain a fixed measurement scope, or schedule an automatic live scan.</p></div><button className="secondary-button" onClick={()=>void refresh()}><RefreshCw className={loading?"spinning":""} size={16}/> Refresh</button></div>
    <div className="panel operations-panel"><CardHeader title="Monitoring Projects" subtitle={`${projects.length} persisted projects`}/><div className="project-records">{projects.length?projects.map((project)=><div key={project.id}><span className="project-avatar">{project.brand.slice(0,1)}</span><div><strong>{project.brand}</strong><small>{project.category} · {project.market}</small></div><select value={cadence[project.id||""]||"weekly"} onChange={event=>setCadence(old=>({...old,[project.id||""]:event.target.value as "daily"|"weekly"|"monthly"}))}><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option></select><button onClick={()=>void createSchedule(project.id!)}><Clock3 size={13}/> Schedule</button><button onClick={()=>onOpen(project,runs.find(run=>run.config?.id===project.id&&run.result)?.result)}>Open</button><button onClick={()=>onEdit(project)}>Edit</button><button className="danger-link" onClick={()=>void removeProject(project.id!)}>Delete</button></div>):<div className="empty-records">Run a scan to persist the first project.</div>}</div></div>
    <div className="panel operations-panel"><CardHeader title="Active Schedules" subtitle="The worker claims due schedules transactionally, so multiple workers do not duplicate runs"/><div className="schedule-records">{schedules.length?schedules.map((item)=><div key={item.id}><Clock3/><div><strong>{item.brand} · {item.cadence}</strong><small>Next run {new Date(item.next_run_at).toLocaleString("en-US")}</small></div><button className="danger-link" onClick={()=>void removeSchedule(item.id)}>Remove</button></div>):<div className="empty-records">No recurring scans are active.</div>}</div></div>
    <div className="panel operations-panel"><CardHeader title="Run History" subtitle={`${runs.length} most recent persisted runs`}/><div className="table-scroll"><table><thead><tr><th>Run</th><th>Brand</th><th>Mode</th><th>Status</th><th>Observations</th><th>Visibility</th><th>Completed</th><th></th></tr></thead><tbody>{runs.map((run)=><tr key={run.id}><td>{run.id.slice(0,18)}…</td><td><strong>{run.config?.brand||"—"}</strong></td><td>{run.mode}</td><td><span className={`run-status ${run.status}`}>{run.status}</span></td><td>{run.result?.sampleSize??"—"}</td><td>{run.result?.metrics?.find(metric=>metric.label==="AI Visibility")?.value??"—"}</td><td>{run.completed_at?new Date(run.completed_at).toLocaleString("en-US"):"—"}</td><td><button disabled={!run.result} onClick={()=>run.result&&onOpen(run.config,run.result)}>Open report</button></td></tr>)}</tbody></table></div>{!runs.length&&<div className="empty-records">No persisted runs are available.</div>}</div>
  </>;
}

function MethodView() {
  return <><div className="section-intro"><div><span className="eyebrow">MEASUREMENT GOVERNANCE</span><h2>How SignalGEO turns model responses into bounded estimates</h2><p>Every score is reproducible from stored observations and explicitly separates provider failure from brand absence.</p></div></div><div className="method-doc-grid"><div className="panel"><CardHeader title="AI Visibility Formula"/><div className="method-document"><code>40% Position + 25% Valid-provider Coverage + 20% Attributed Official Citations + 15% Positive Recommendation</code><p>Rank is limited to the first ten returned brands. Failed and unavailable providers are excluded from the score denominator and shown separately.</p></div></div><div className="panel"><CardHeader title="Entity and Citation Rules"/><div className="method-document"><p>Brand names match exact normalized names, declared aliases, or the verified official hostname. Parent and sub-brand relationships require an explicit alias.</p><p>Official citations require an exact hostname or real subdomain and must be attributed to the target brand in the structured model output.</p></div></div><div className="panel"><CardHeader title="Uncertainty and Repeatability"/><div className="method-document"><p>The 95% interval uses deterministic cluster bootstrap sampling across prompt × provider groups, keeping repetitions inside their measurement cluster.</p><p>Prompt set, provider versions, retrieval mode, market, run date, successful observations, and failures remain attached to every report.</p></div></div><div className="panel"><CardHeader title="Interpretation Boundary"/><div className="method-document"><p>SignalGEO measures a fixed demand sample at a point in time. It does not claim a permanent universal rank. Material recommendations should be reviewed against raw evidence before publication.</p></div></div></div></>;
}

export default function Home() {
  const [view, setView] = useState<View>("overview");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [setupOpen, setSetupOpen] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [config, setConfig] = useState(defaultProject);
  const [result, setResult] = useState(() => createDemoResult(defaultProject));
  const [toast, setToast] = useState("");
  const [period, setPeriod] = useState<"Last 8 runs"|"Last 30 days">("Last 8 runs");
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      if (window.matchMedia("(max-width: 900px)").matches) setSidebarOpen(false);
      try {
        const saved = JSON.parse(window.localStorage.getItem("signalgeo:last-report:v2") || "null") as { config?: ProjectConfig; result?: ScanResult } | null;
        if (saved?.config && saved?.result) { setConfig(saved.config); setResult(saved.result); }
      } catch { /* Ignore corrupt browser-local pilot data. */ }
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);
  const title = useMemo(()=>({overview:"AI Visibility Overview",audit:"Website GEO Audit",prompts:"Blinded Prompt Lab",models:"Model Radar",competitors:"Competitive Landscape",citations:"Citation Intelligence",actions:"GEO Action Center",history:"Runs & Schedules",method:"Measurement Method",settings:"Project Settings"}[view]),[view]);
  const navigate = (next: View) => { setView(next); if (window.matchMedia("(max-width: 900px)").matches) setSidebarOpen(false); };

  const flash = (message: string) => { setToast(message); window.setTimeout(()=>setToast(""),2600); };
  const saveBrowserReport = (nextConfig:ProjectConfig,nextResult:ScanResult) => window.localStorage.setItem("signalgeo:last-report:v2", JSON.stringify({config:nextConfig,result:nextResult}));
  const hydrateTrend = async (current:ScanResult, selectedPeriod:"Last 8 runs"|"Last 30 days") => {
    try {
      const query=current.project.id?`&projectId=${encodeURIComponent(current.project.id)}`:"";
      const data=await fetch(`/api/runs?limit=100${query}`,{cache:"no-store"}).then(response=>response.json());
      const cutoff=Date.now()-30*24*60*60*1000;
      const historical=(data.runs||[]).filter((run:RunRecord)=>run.result&&run.status==="completed"&&(selectedPeriod==="Last 8 runs"||new Date(run.completed_at||run.created_at).getTime()>=cutoff)).slice(0,selectedPeriod==="Last 8 runs"?8:100).reverse();
      if(!historical.length)return;
      const trend=historical.map((run:RunRecord)=>({label:new Date(run.completed_at||run.created_at).toLocaleDateString("en-US",{month:"numeric",day:"numeric"}),visibility:run.result!.metrics.find(metric=>metric.label==="AI Visibility")?.numeric||0,citations:run.result!.metrics.find(metric=>metric.label==="Official Citation Rate")?.numeric||0,competitors:run.result!.rankings[0]?.score||0}));
      setResult(old=>old.runId===current.runId?{...old,trend}:old);
    } catch { /* Browser-only mode keeps the report's embedded trend. */ }
  };
  const waitForRun = async (id: string) => {
    for (let attempt = 0; attempt < 300; attempt += 1) {
      await new Promise((resolve) => window.setTimeout(resolve, 2000));
      const response = await fetch(`/api/runs/${encodeURIComponent(id)}`, { cache: "no-store" });
      const run = await response.json();
      if (!response.ok) throw new Error(run.error || "Unable to read run status");
      if (run.status === "completed") return run;
      if (["failed", "cancelled"].includes(run.status)) throw new Error(run.error || `Run ${run.status}`);
    }
    throw new Error("The scan exceeded the 10-minute browser wait limit. It may still be running in the background.");
  };
  const runScan = async (nextConfig = config) => {
    setSetupOpen(false); setScanning(true);
    try {
      const response = await fetch("/api/runs", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(nextConfig)});
      let data = await response.json();
      if (!response.ok) throw new Error(data.error || "Scan failed");
      if (!data.result && ["queued","running"].includes(data.status)) data = await waitForRun(data.id);
      const completedConfig=data.result.project||nextConfig; setConfig(completedConfig); setResult(data.result); saveBrowserReport(completedConfig,data.result); if(completedConfig.mode==="live")void hydrateTrend(data.result,period); setView("overview"); flash(data.mode === "live" ? "Live model scan completed" : "Demo scan completed");
    } catch (error) { flash(error instanceof Error ? error.message : "Scan failed"); }
    finally { setScanning(false); }
  };
  const exportJson = () => {
    const blob = new Blob([JSON.stringify(result,null,2)],{type:"application/json"});
    const url = URL.createObjectURL(blob); const a=document.createElement("a"); a.href=url; a.download=`${config.brand.toLowerCase().replace(/\s+/g,"-")}-geo-${result.runId}.json`; a.click(); URL.revokeObjectURL(url); flash("Complete JSON report exported");
  };
  const downloadText=(filename:string,content:string,type="text/markdown")=>{const blob=new Blob([content],{type});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=filename;a.click();URL.revokeObjectURL(url);};
  const exportBrief=()=>{downloadText(`${config.brand.toLowerCase().replace(/\s+/g,"-")}-geo-content-brief.md`,[`# ${config.brand} GEO Content Brief`,``,`Run: ${result.runId}`,`Market: ${config.market}`,`Category: ${config.category}`,``,...result.recommendations.flatMap((item,index)=>[`## ${index+1}. ${item.title}`,``,`Priority: ${item.priority} · Effort: ${item.effort} · Owner: ${item.owner}`,``,`${item.rationale}`,``,`Evidence: ${item.evidence}`,`Expected impact: ${item.impact}`,``])].join("\n"));flash("Content brief exported");};
  const exportRoadmap=()=>{downloadText(`${config.brand.toLowerCase().replace(/\s+/g,"-")}-geo-roadmap.csv`,["priority,status,title,owner,effort,impact,evidence",...result.recommendations.map(item=>[item.priority,item.status,item.title,item.owner,item.effort,item.impact,item.evidence].map(value=>`"${String(value).replace(/"/g,'""')}"`).join(","))].join("\n"),"text/csv");flash("Roadmap exported");};
  const updateAction=async(id:string,status:"To Do"|"In Progress"|"Done")=>{const next={...result,recommendations:result.recommendations.map(item=>item.id===id?{...item,status}:item)};setResult(next);saveBrowserReport(config,next);try{await fetch(`/api/runs/${encodeURIComponent(result.runId)}`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({recommendationId:id,status})});}catch{/* Browser-only state remains available. */}};
  const openStored=(project:ProjectConfig,stored?:ScanResult)=>{const opened=stored?project:{...project,mode:"demo" as const};setConfig(opened);setResult(stored||createDemoResult(opened));setView(stored?"overview":"settings");};
  const editStored=(project:ProjectConfig)=>{setConfig(project);setSetupOpen(true);};
  const changePeriod=(next:"Last 8 runs"|"Last 30 days")=>{setPeriod(next);if(config.mode==="live")void hydrateTrend(result,next);};

  return <div className={`app-shell ${sidebarOpen?"":"sidebar-collapsed"}`}>
    <aside className="sidebar">
      <div className="sidebar-top"><BrandMark compact={!sidebarOpen}/><button className="collapse" aria-label="Collapse sidebar" onClick={()=>setSidebarOpen(!sidebarOpen)}>{sidebarOpen?<PanelLeftClose/>:<Menu/>}</button></div>
      <button className="project-switcher" onClick={()=>navigate("history")}><span className="project-avatar">{config.brand.slice(0,1).toUpperCase()}</span>{sidebarOpen&&<><span><b>{config.brand}</b><small>{config.category.split(" ").slice(0,3).join(" ")}</small></span><ChevronDown size={15}/></>}</button>
      <nav>{navGroups.map(group=><div className="nav-group" key={group.label}>{sidebarOpen&&<label>{group.label}</label>}{group.items.map(item=><button key={item.id} className={view===item.id?"active":""} onClick={()=>navigate(item.id)} title={item.label}><item.icon size={19}/>{sidebarOpen&&<><span>{item.label}</span>{item.dot&&<i/>}</>}</button>)}</div>)}</nav>
      <div className="sidebar-bottom"><button className={view==="settings"?"active":""} onClick={()=>navigate("settings")}><Settings2 size={19}/>{sidebarOpen&&"Project Settings"}</button><button className={view==="method"?"active":""} onClick={()=>navigate("method")}><CircleHelp size={19}/>{sidebarOpen&&"Method & Help"}</button>{sidebarOpen&&<div className="plan-card"><span><Sparkles size={15}/> Current run usage</span><div><i style={{width:`${Math.min(100,(result.runStats?.successfulObservations||result.sampleSize)/Math.max(1,(result.runStats?.successfulObservations||result.sampleSize)+(result.runStats?.failedObservations||0))*100)}%`}}/></div><small>{result.runStats?.successfulObservations||result.sampleSize} valid · {result.runStats?.failedObservations||0} failed</small><button onClick={()=>navigate("history")}>View runs</button></div>}<div className="user-row"><span>SG</span>{sidebarOpen&&<div><b>SignalGEO User</b><small>Authenticated workspace</small></div>}</div></div>
    </aside>

    <main>
      <header className="topbar"><button className="mobile-menu" aria-label="Open navigation" onClick={()=>setSidebarOpen(!sidebarOpen)}><Menu/></button><div className="breadcrumb"><span>SignalGEO</span><ChevronRight size={14}/><b>{title}</b></div><div className="top-actions"><button className="icon-button notification" aria-label="Notifications" onClick={()=>flash((result.runStats?.failedObservations||0)>0?`${result.runStats!.failedObservations} observations failed in the current run`:"No unresolved run alerts")}><Bell size={18}/>{(result.runStats?.failedObservations||0)>0&&<i/>}</button><button className="secondary-button" onClick={exportJson}><Download size={16}/> Export</button><button className="primary-button" onClick={()=>runScan()}><RefreshCw size={16}/> Run scan</button></div></header>
      <div className="content">
        <div className="page-heading"><div><div className="heading-line"><h1>{title}</h1><span className={`live-chip ${config.mode}`}><i/> {config.mode === "demo" ? "DEMO DATA" : "LIVE DATA"}</span></div><p>{config.brand} · {config.category} · {config.mode === "demo" ? "Sample workspace" : `Run at ${new Date(result.generatedAt).toLocaleString("en-US")}`}</p></div><div className="heading-filters"><button onClick={()=>changePeriod(period==="Last 8 runs"?"Last 30 days":"Last 8 runs")}><Clock3 size={15}/>{period}<ChevronDown size={14}/></button><button onClick={()=>setSetupOpen(true)}><Settings2 size={15}/> Edit monitoring</button></div></div>
        {view==="overview"&&<Overview result={result} onNavigate={navigate} onAction={updateAction} onBrief={exportBrief}/>} 
        {view==="audit"&&<WebsiteAuditView website={config.website}/>} 
        {view==="prompts"&&<PromptTable result={result} full onMethod={()=>navigate("method")}/>} 
        {view==="models"&&<ModelsView result={result} onEdit={()=>setSetupOpen(true)}/>} 
        {view==="competitors"&&<><div className="section-intro"><div><span className="eyebrow">COMPETITIVE LANDSCAPE</span><h2>Your real competitors are the brands AI recommends</h2><p>The ranking combines position-weighted mentions, valid-provider coverage, attributed citations, and positive recommendation.</p></div><button className="secondary-button" onClick={()=>setSetupOpen(true)}><Plus size={16}/> Edit tracked competitors</button></div><Rankings result={result} expanded/><div className="panel score-method"><div><BrainCircuit/><h3>The score is more than a simple 10-to-1 weighting</h3><p><b>40%</b> position-weighted mentions + <b>25%</b> valid-provider coverage + <b>20%</b> attributed official citations + <b>15%</b> positive recommendation. Failed providers remain outside the score.</p></div><div className="formula"><span>Visibility</span><b>=</b><i>.40</i><span>Position</span><b>+</b><i>.25</i><span>Coverage</span><b>+</b><i>.20</i><span>Citation</span><b>+</b><i>.15</i><span>Recommendation</span></div></div></>}
        {view==="citations"&&<Sources result={result} full/>}
        {view==="actions"&&<><div className="section-intro"><div><span className="eyebrow">FROM SIGNAL TO ACTION</span><h2>Turn “why were we not recommended?” into an executable growth queue</h2><p>Recommendation status is persisted with the completed run when PostgreSQL is enabled.</p></div><button className="primary-button" onClick={exportRoadmap}><Download size={16}/> Export quarterly roadmap</button></div><Actions result={result} onUpdate={updateAction} onBrief={exportBrief}/></>}
        {view==="history"&&<HistoryView onOpen={openStored} onEdit={editStored} flash={flash}/>} 
        {view==="method"&&<MethodView/>}
        {view==="settings"&&<SettingsView config={config} onEdit={()=>setSetupOpen(true)}/>} 
        <footer><BrandMark/><span>Every metric is an estimate bounded by time, market, valid providers, and prompt sample—not a permanent universal ranking.</span><button onClick={()=>navigate("method")}>Measurement method v1.1 <ExternalLink size={13}/></button></footer>
      </div>
    </main>
    {setupOpen&&<SetupModal config={config} onClose={()=>setSetupOpen(false)} onRun={runScan}/>} 
    {scanning&&<ScanOverlay brand={config.brand}/>} 
    {toast&&<div className="toast"><CheckCircle2 size={18}/>{toast}</div>}
  </div>;
}
