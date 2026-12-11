export type Role = "staff" | "client";
export type StaffRole = "adviser" | "associate" | null;

export interface User { id: number; name: string; email: string; role: Role; staff_role: StaffRole }
export interface Person { id: number; name: string; staff_role: StaffRole }

export interface Message {
  id: number; kind: "client" | "reply" | "note"; body: string;
  author: Person; needs_triage: boolean; created_at: string;
}
export interface Task {
  id: number; description: string; waiting_on: "us" | "client";
  status: "open" | "done" | "cancelled"; cancel_reason: string | null;
  assignee: Person | null; created_at: string;
}
export interface HistoryEvent {
  id: number; type: string; data: Record<string, string | number | boolean | null>;
  actor: Person; created_at: string;
}
export interface RequestLink { id: number; subject: string; status: "open" | "closed" }

export interface RequestSummary {
  triage_label: "pending" | "requires_attention" | "no_action_needed" | "needs_review" | "skipped" | "unavailable" | null;
  id: number; subject: string; status: "open" | "closed"; version: number;
  client: Person; owner: Person | null; due_at: string | null; acknowledged_at: string | null;
  created_at: string; last_activity_at: string; preview: string;
  needs_triage: boolean; awaiting_reply: boolean; overdue: boolean; unacknowledged: boolean;
  waiting_on_client: boolean; open_tasks: number; my_tasks: string[];
}
export interface RequestDetail extends RequestSummary {
  outcome: string | null; parent: RequestLink | null; follow_ups: RequestLink[];
  unsorted_messages: boolean;
}
export interface Counts { triage: number; mine: number; all: number }

export interface ClientMessage { id: number; body: string; from_harbour: boolean; author_name: string; created_at: string }
export interface ClientRequest {
  id: number; subject: string; status: "open" | "closed"; status_label: string;
  owner_name: string | null; due_at: string | null; created_at: string; last_activity_at: string;
}
export interface ClientRequestDetail extends ClientRequest { messages: ClientMessage[] }
