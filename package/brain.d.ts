/** The .brain format: https://recapmemory.com/brain-format. Every date is ISO 8601. */
export interface Own { [field: `x_${string}`]: unknown }
export interface Agent extends Own { id: string; type: "person" | "assistant" | "agent" | "app" | "tool"; name?: string; provider?: string; model?: string; version?: string; /** The agent that started this one. */ parent?: string }
export interface Code { language?: string; path?: string; repository?: string; commit?: string; lines?: string }
export interface Place { name?: string; latitude?: number; longitude?: number }
export interface Memory extends Own {
  id?: string; content: string; kind?: "semantic" | "episodic" | "procedural" | "preference" | "goal" | "project" | "decision" | "code"; topic?: string; /** Which side of the person it tells. */ aspect?: Aspect; tags?: string[]; language?: string; brain?: string; project?: string;
  status?: "confirmed" | "inferred" | "unverified" | "outdated"; confidence?: number; importance?: number; sensitivity?: Sensitivity; pinned?: boolean; archived?: boolean; keep?: "long" | "short";
  date?: string; valid_to?: string; expires_at?: string; created_at?: string; updated_at?: string; /** The id of an agent. */ by?: string; model?: string;
  source?: { app?: string; type?: string; url?: string; [more: string]: unknown }; from?: { conversation?: string; message?: string; file?: string }; evidence?: Evidence[]; replaces?: string; links?: string[]; files?: string[]; things?: string[]; code?: Code; place?: Place;
  history?: { content: string; at?: string; by?: string; reason?: string }[];
}
export type Aspect = "identity" | "story" | "personality" | "strengths" | "weaknesses" | "culture" | "values" | "morals" | "beliefs" | "faith" | "politics" | "boundaries" | "permissions" | "privacy" | "sensitive" | "communication" | "decisions" | "learning" | "humor" | "people" | "work" | "routines" | "health" | "money" | "goals" | "dreams" | "motivation" | "fears" | (string & {});
export const ASPECTS: Aspect[];
export type Sensitivity = "public" | "personal" | "confidential" | "restricted";
export interface Message extends Own { id?: string; role: "user" | "assistant" | "system" | "tool"; text?: string; at?: string; by?: string; model?: string; reply_to?: string; files?: string[]; tool_calls?: { id?: string; name: string; input?: unknown; output?: unknown }[]; tokens?: { input?: number; output?: number } }
export interface Conversation extends Own { id?: string; title?: string; date?: string; ended_at?: string; brain?: string; project?: string; topic?: string; tags?: string[]; summary?: string; source?: string; url?: string; model?: string; language?: string; sensitivity?: Sensitivity; continues?: string; messages: Message[] }
export interface File extends Own { id: string; name?: string; type?: string; path?: string; /** Base64. */ data?: string; url?: string; sha256?: string; size?: number; /** What it shows, for an AI that cannot see it. */ alt?: string; text?: string; date?: string; by?: string; width?: number; height?: number; seconds?: number; code?: Code; place?: Place }
export interface Brain extends Own {
  $schema?: string; format: "recap.brain/2" | "recap.brain/1"; id?: string; name?: string; description?: string; language?: string; timezone?: string; made_by?: string | { name: string; version?: string; url?: string }; created_at?: string; exported_at?: string;
  agents?: Agent[]; brains?: { name: string; id?: string; description?: string }[]; projects?: { name: string; id?: string; description?: string; brain?: string; status?: string; created_at?: string }[];
  memories: (string | Memory)[]; conversations?: Conversation[]; files?: File[];
  things?: { name: string; id?: string; type?: string; also?: string[]; description?: string }[]; relations?: { subject: string; predicate: string; object: string; not?: boolean; memory?: string; since?: string; until?: string }[];
}
export const FORMAT: "recap.brain/2";
export const SCHEMA: string;
export function newBrain(now?: Date): Brain;
/** Throws an error in plain words if it is not a valid brain. */
export function readBrain(path: string): Brain;
/** `files` holds the bytes of pictures and files by their id. */
export function writeBrain(path: string, brain: Brain, files?: Record<string, Uint8Array> | Map<string, Uint8Array>): void;
/** What is wrong with it, in plain words. Empty if it is fine. */
export function problems(brain: unknown): string[];
/** The bytes, or null if it is only a link. */
export function fileOf(brain: Brain, id: string): Uint8Array | null;
/** One place that proves a memory. `start` and `end` are seconds in a recording. */
export interface Evidence extends Own { conversation?: string; message?: string; file?: string; url?: string; quote?: string; start?: number; end?: number }
export interface Original { quote?: string; /** The quoted words really are in the original. */ exact?: boolean; time?: string; start?: number; end?: number; url?: string; chat?: { title?: string; date?: string; app?: string; url?: string; summary?: string; messages?: { who: string; date?: string; text: string; this?: true }[] }; file?: { id: string; name?: string; type?: string; url?: string; about?: string; text?: string }; missing?: string }
/** The originals behind a memory, and what it said before it was corrected. */
export function sourceOf(brain: Brain, id: string, options?: { upTo?: Sensitivity; hidden?: boolean }): { id: string; text: string; date?: string; by?: string; outdated?: true; source?: Memory["source"]; sources?: Original[]; before?: { id: string; text: string; date?: string; until?: string }[] };
/** Saves one memory in a file and gives its id, or "" if it was there. */
export function addMemory(path: string, content: string, now?: Date, options?: { by?: { name: string }; model?: string; kind?: string; tags?: string[]; aspect?: string; sources?: Evidence[] }): string;
/** From open to most private. */
export const LEVELS: Sensitivity[];
export interface Found {
  /** Of a memory. */ id?: string; /** Who saved it. */ by?: string; text: string; date?: string; who?: string; chat?: string; file?: string; model?: string; outdated?: boolean;
  /** How much of the question is in it, from 0 to 1. Rare words count more. */ match: number; /** How close the meaning is, if a model helped. */ meaning?: number; /** It may be about something else. */ weak?: true;
  /** How many originals sourceOf can show. */ sources?: number; /** Of a message: the id of its chat. */ conversation?: string; source?: Memory["source"]; from?: Memory["from"]; status?: Memory["status"]; confidence?: number; sensitivity?: Sensitivity; expires_at?: string;
}
/** By words, on this computer. What has expired, was archived, or is more private than `upTo` ("confidential" if you say nothing) never comes out. */
export function searchBrain(brain: Brain, question: string, options?: { limit?: number; /** "only": no memories. */ chats?: boolean | "only"; outdated?: boolean; upTo?: Sensitivity; /** For the owner: also what has expired, was archived or is restricted. */ hidden?: boolean; /** Leaves out what matches less, from 0 to 1. */ minMatch?: number }): Found[];
/** Writes the files into a folder and gives their names. */
export function unpack(path: string, folder: string): string[];
