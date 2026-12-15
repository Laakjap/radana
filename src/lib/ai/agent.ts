// The shared AI engine for Radana's assistants (clinic AI in Studio; Ops has its own copy
// in lib/ops/assistant.ts). Claude answers with tools; read tools run at once, change
// tools come back as signed proposals that a person must confirm.
import { createHmac, timingSafeEqual } from "crypto";
import { HttpError } from "../auth/errors";

export type TextBlock = { type: "text"; text: string };
export type ToolUse = { type: "tool_use"; id: string; name: string; input: Record<string, unknown> };
export type ToolResult = { type: "tool_result"; tool_use_id: string; content: string; is_error?: boolean };
export type Msg = { role: "user" | "assistant"; content: string | (TextBlock | ToolUse | ToolResult)[] };
export interface ToolDef { name: string; description: string; input_schema: Record<string, unknown> }
export type ModelFn = (req: { system: string; messages: Msg[]; tools: ToolDef[]; maxTokens?: number }) => Promise<{ content: (TextBlock | ToolUse)[]; stop_reason: string }>;

let override: ModelFn | null = null;
/** Tests swap in a scripted model so nothing is sent to Anthropic. */
export function setAgentModel(m: ModelFn | null) { override = m; }

export const anthropicModel = (envModel: string, fallback: string, offMessage: string): ModelFn => async ({ system, messages, tools, maxTokens }) => {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  if (!key) throw new HttpError(503, offMessage);
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: process.env[envModel]?.trim() || fallback, max_tokens: maxTokens ?? 1200, system, messages, ...(tools.length ? { tools } : {}) }),
  });
  if (!res.ok) {
    console.error("Anthropic API error", envModel, res.status, (await res.text().catch(() => "")).slice(0, 300));
    throw new HttpError(502, "The AI is busy. Try again in a minute.");
  }
  return (await res.json()) as { content: (TextBlock | ToolUse)[]; stop_reason: string };
};
export const modelOr = (m: ModelFn) => override ?? m;

export type ChatIn = { role: "user" | "assistant"; text: string };
/** Cleans chat turns from the browser into alternating Anthropic messages ending with the user. */
export function toMessages(turnsIn: unknown, maxTurns = 20, maxChars = 4000): Msg[] {
  const turns = (Array.isArray(turnsIn) ? turnsIn : []).slice(-maxTurns)
    .map((t) => ({ role: (t as ChatIn)?.role === "assistant" ? "assistant" : "user", text: String((t as ChatIn)?.text ?? "").replace(/<[^>]*>/g, "").trim().slice(0, maxChars) }) as ChatIn)
    .filter((t) => t.text);
  const out: Msg[] = [];
  for (const t of turns) {
    const last = out.at(-1);
    if (last && last.role === t.role) last.content = `${last.content}\n\n${t.text}`;
    else if (out.length || t.role === "user") out.push({ role: t.role, content: t.text });
  }
  if (!out.length || out.at(-1)!.role !== "user") throw new HttpError(422, "Ask something.");
  return out;
}

export class ToolError extends Error {}
export const toolFail = (m: string): never => { throw new ToolError(m); };

export interface Proposal { id: string; tool: string; summary: string; token: string }

/** Runs the tool loop. readTool returns data for Claude; describeWrite turns a change into a one-line summary. */
export async function runAgent(opts: {
  model: ModelFn;
  system: string;
  messages: Msg[];
  tools: ToolDef[];
  writeTools: string[];
  readTool: (name: string, input: Record<string, unknown>) => Promise<unknown>;
  describeWrite: (name: string, input: Record<string, unknown>) => Promise<string>;
  sign: (tool: string, input: Record<string, unknown>, n: string) => string;
  maxRounds?: number;
  now?: Date;
}): Promise<{ reply: string; proposals: Proposal[]; looked: string[] }> {
  const { model, system, messages, tools, writeTools, readTool, describeWrite, sign } = opts;
  const now = opts.now ?? new Date();
  const proposals: Proposal[] = [];
  const looked: string[] = [];
  for (let round = 0; round < (opts.maxRounds ?? 8); round++) {
    const r = await model({ system, messages, tools });
    const uses = r.content.filter((b): b is ToolUse => b.type === "tool_use");
    const text = r.content.filter((b): b is TextBlock => b.type === "text").map((b) => b.text).join("\n").trim();
    if (!uses.length) return { reply: text || (proposals.length ? "Confirm the change below." : "Done."), proposals, looked };
    messages.push({ role: "assistant", content: r.content });
    const results: ToolResult[] = [];
    for (const u of uses) {
      const input = (u.input && typeof u.input === "object" ? u.input : {}) as Record<string, unknown>;
      try {
        if (writeTools.includes(u.name)) {
          const summary = await describeWrite(u.name, input);
          const n = `${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
          proposals.push({ id: n, tool: u.name, summary, token: sign(u.name, input, n) });
          results.push({ type: "tool_result", tool_use_id: u.id, content: `Proposed, not done yet: "${summary}". The user must click Confirm.` });
        } else if (tools.some((t) => t.name === u.name)) {
          looked.push(u.name.replace(/_/g, " "));
          results.push({ type: "tool_result", tool_use_id: u.id, content: JSON.stringify(await readTool(u.name, input)).slice(0, 60_000) });
        } else {
          results.push({ type: "tool_result", tool_use_id: u.id, content: `Unknown tool ${u.name}.`, is_error: true });
        }
      } catch (e) {
        const msg = e instanceof ToolError || e instanceof HttpError ? e.message : "That didn't work.";
        if (!(e instanceof ToolError) && !(e instanceof HttpError)) console.error("AI tool", u.name, e);
        results.push({ type: "tool_result", tool_use_id: u.id, content: msg, is_error: true });
      }
    }
    messages.push({ role: "user", content: results });
  }
  return { reply: "That took too many steps. Try asking in smaller pieces.", proposals, looked };
}

// ---------- Signed proposals ----------

function secret() {
  const k = process.env.SESSION_SECRET?.trim();
  if (!k) throw new HttpError(503, "SESSION_SECRET is not set.");
  return k;
}
export function signPayload(purpose: string, payload: object) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${createHmac("sha256", secret()).update(`${purpose}.${body}`).digest("base64url")}`;
}
export function readPayload<T>(purpose: string, token: string): T {
  const [body, mac] = String(token ?? "").split(".");
  if (!body || !mac) throw new HttpError(400, "That change can't be confirmed.");
  const want = createHmac("sha256", secret()).update(`${purpose}.${body}`).digest();
  const got = Buffer.from(mac, "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) throw new HttpError(400, "That change can't be confirmed.");
  return JSON.parse(Buffer.from(body, "base64url").toString()) as T;
}
