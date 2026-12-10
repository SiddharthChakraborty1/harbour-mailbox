import type { RequestSummary } from "../types";

export type Tone = "red" | "amber" | "blue" | "grey" | "green";
export interface NextStep { tone: Tone; title: string; detail: string }

/** The one thing that needs doing on a request, most urgent first. */
export function nextStep(r: RequestSummary, meId: number): NextStep {
  const owner = r.owner?.name.split(" ")[0];
  const client = r.client.name.split(" ")[0];

  if (r.status === "closed") {
    return r.needs_triage
      ? { tone: "blue", title: `New message from ${client} on a closed request`,
          detail: "Review the message below to leave this request closed, reopen it, or start a new request." }
      : { tone: "grey", title: "Closed", detail: "Nothing to do." };
  }
  if (!r.owner) {
    return { tone: "blue", title: "New request: no owner yet",
             detail: "Read the conversation, then take the request or assign an owner." };
  }
  if (r.needs_triage) {
    return { tone: "blue", title: `New message from ${client} to sort`,
             detail: "Review the message below and choose Keep on this request." };
  }
  if (r.my_tasks.length > 0 && r.owner.id !== meId) {
    return { tone: "amber", title: `Task for you: ${r.my_tasks.join(", ")}`,
             detail: `${owner} owns this request and needs this from you. Open Tasks to mark it done when you finish.` };
  }
  if (r.overdue) {
    return { tone: "red", title: "Overdue: the promised date has passed",
             detail: "Reply to the client, or agree a new date and update it." };
  }
  if (r.unacknowledged) {
    return r.owner.id === meId
      ? { tone: "amber", title: "Assigned to you: confirm you've got it",
          detail: "Click \"Got it\" so colleagues know someone is on it." }
      : { tone: "amber", title: `Waiting for ${owner} to confirm`,
          detail: `${owner} hasn't confirmed this yet. If they're away, reassign it.` };
  }
  if (r.awaiting_reply) {
    return { tone: "amber", title: `${client} is waiting for a reply`, detail: "Reply below." };
  }
  if (r.waiting_on_client) {
    return { tone: "grey", title: `Waiting on ${client}`,
             detail: "Nothing to do unless it runs past the due date." };
  }
  if (r.open_tasks > 0) {
    return { tone: "blue", title: `${r.open_tasks} task${r.open_tasks > 1 ? "s" : ""} left for Harbour`,
             detail: "See Tasks in the request details." };
  }
  return { tone: "green", title: "Ready to close?",
           detail: "If the client's need is met, say what was achieved and close it." };
}
