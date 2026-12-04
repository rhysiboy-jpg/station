// What a contract command answers: the station after it, or why it was refused.
// Shared by the modules that take contract commands (running contracts,
// experiments, complications).
import type { Station } from "./station";

export type ContractRejection = "sandbox" | "at-limit" | "not-yet" | "no-such-reward" | "no-complication" | "no-such-offer" | "no-such-contract" | "no-experiment" | "not-a-rack" | "not-in-lab" | "rack-busy" | "breakthrough-busy" | "long-run";
export type ContractResult = { ok: true; station: Station } | { ok: false; reason: ContractRejection; message: string };
export const refuse = (reason: ContractRejection, message: string): ContractResult => ({ ok: false, reason, message });
