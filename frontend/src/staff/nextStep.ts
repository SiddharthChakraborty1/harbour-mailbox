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
          detail: "Read it below and decide: no action, reopen this request, or start a new one." }
      : { tone: "grey", title: "Closed", detail: "Nothing to do." };
  }
  if (!r.owner) {
    return { tone: "blue", title: "New request: nobody owns it yet",
             detail: "Read it, then take it yourself or assign it to a colleague." };
  }
  if (r.needs_triage) {
    return { tone: "blue", title: `New message from ${client} to sort`,
             detail: "Decide below whether it's part of this request or something new." };
  }
  if (r.my_tasks.length > 0 && r.owner.id !== meId) {
    return { tone: "amber", title: `Task for you: ${r.my_tasks.join(", ")}`,
             detail: `${owner} owns this request and needs this from you. Mark it done on the right when it's finished.` };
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
             detail: "See the task list on the right." };
  }
  return { tone: "green", title: "Ready to close?",
           detail: "If the client's need is met, close it with an outcome on the right." };
}
