import { getLlmConfig } from "@/server/config/env";

export function GET() {
  let llm: { configured: boolean; model?: string };

  try {
    const config = getLlmConfig();
    llm = { configured: true, model: config.model };
  } catch {
    llm = { configured: false };
  }

  return Response.json({
    ok: true,
    service: "singapore-rental-agent",
    phase: "agent-orchestrator",
    llm,
  });
}
