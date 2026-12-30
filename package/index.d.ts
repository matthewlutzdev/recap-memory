export interface Options { /** An access key. Without it: RECAP_KEY, then what `recap-memory login` saved. */ key?: string; site?: string; /** The name given with `--as`. */ profile?: string; /** Milliseconds. */ timeout?: number }
export type Kind = string;
/** 2026-12-28, 2026-12, today, yesterday, or 7d, 2w, 3m, 1y ago. */
export type Day = string;
export interface Memory { id: string; content: string; kind?: string; status?: string; date?: string; tags?: string[]; [more: string]: unknown }
export interface Where { project?: string; brain?: string }
export interface SearchOptions extends Where { kinds?: Kind[]; limit?: number; include_outdated?: boolean; as_of?: string; topic?: string; since?: Day; until?: Day; tags?: string[]; sort?: "relevance" | "newest" | "oldest" }
export interface ListOptions extends Where { sort?: "newest" | "oldest" | "recently_changed" | "most_used"; since?: Day; until?: Day; topic?: string; kinds?: Kind[]; tag?: string; include_outdated?: boolean; limit?: number; offset?: number }
export interface Fact { content: string; kind?: Kind; tags?: string[]; valid_from?: string; status?: "inferred" | "unverified" }
export interface RememberOptions extends Where { kind?: Kind; tags?: string[]; status?: "inferred" | "unverified"; confidence?: number; sensitivity?: "public" | "personal" | "confidential" | "restricted"; short_term?: boolean; session_id?: string; valid_from?: string }
export interface Message { role: "user" | "assistant" | "system" | "tool"; content: string }
export interface Tool { type: "function"; function: { name: string; description: string; parameters: Record<string, unknown> } }
export type ToolName = "search_memory" | "remember" | "list_memories" | "build_context" | "recall_chats" | "search_conversations" | "find_service_tools" | "read_from_service" | "change_in_service";
export interface ServiceTool { tool: string; service: string; does: string; only_reads: boolean; arguments: Record<string, unknown> }
export interface ToolCall { name: string; arguments?: string | Record<string, unknown> }
type Answer = Record<string, any>;

export class RecapError extends Error { /** The HTTP status, or 0 if there was no answer. */ status: number; /** Seconds. */ retryAfter: number }
export class RecapMemory {
  constructor(options?: Options);
  readonly site: string;
  whoami(): Promise<Answer>;
  search(query: string, options?: SearchOptions): Promise<{ memories: Memory[]; [more: string]: unknown }>;
  remember(content: string, options?: RememberOptions): Promise<Answer>;
  rememberMany(memories: (string | Fact)[], options?: Where): Promise<Answer>;
  list(options?: ListOptions): Promise<{ memories: Memory[]; [more: string]: unknown }>;
  overview(options?: Where): Promise<Answer>;
  get(id: string): Promise<Answer>;
  related(id: string): Promise<Answer>;
  /** Nothing changes until you approve it at recapmemory.com. */
  propose(id: string, change: { action: "update" | "outdated" | "forget"; reason: string; content?: string }): Promise<Answer>;
  context(query: string, options?: { project?: string; token_limit?: number }): Promise<Answer>;
  projects(): Promise<Answer>;
  project(name: string): Promise<Answer>;
  recall(question: string, options?: { project?: string; brain?: string; since?: Day; until?: Day; size?: number }): Promise<Answer>;
  searchConversations(query: string, options?: Where & { limit?: number; topic?: string; since?: Day; until?: Day; sort?: "" | "newest" | "oldest"; offset?: number }): Promise<Answer>;
  readConversation(id: string, options?: { start?: number; limit?: number }): Promise<Answer>;
  saveConversation(messages: Message[], options?: Where & { title?: string; summary?: string; conversation_id?: string }): Promise<Answer>;
  /** Tools of the services you connected at recapmemory.com, if this sign-in may use them. */
  services(query?: string, options?: { service?: string; limit?: number }): Promise<{ tools: ServiceTool[]; services: string[]; more: number }>;
  /** Uses one of them. `only_reads` refuses every tool that could change something. */
  useService(tool: string, args?: Record<string, unknown>, options?: { only_reads?: boolean }): Promise<{ content: { type: string; text?: string; [more: string]: unknown }[]; failed: boolean }>;
  /** For Ollama, LM Studio and every server that speaks OpenAI's format. Two tools unless you ask for more. */
  tools(names?: ToolName[]): Tool[];
  /** Does what the model asked for. Never throws: a problem comes back as text for the model. */
  run(call: ToolCall | { function: ToolCall }): Promise<string>;
  /** For models that cannot call tools: the question with what is known in front of it. */
  prompt(question: string, options?: SearchOptions): Promise<string>;
}
