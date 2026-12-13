import { getSettings } from "../server.js";
import { runProviderDiagnostics } from "../lib/multi-ai.js";

const diagnostics = await runProviderDiagnostics({ settings: getSettings() });

console.log("J.A.R.V.I.S. API DIAGNOSTICS\n");
for (const result of diagnostics.providers) {
  const status = result.connected ? "CONNECTED" : "ERROR";
  const detail = result.message ? ` — ${result.message}` : "";
  console.log(`${result.provider.padEnd(8)}: ${status}${detail}`);
}
console.log(`\nMULTI-AI ENGINE: ${diagnostics.engineReady ? "READY" : "INCOMPLETE"}`);
