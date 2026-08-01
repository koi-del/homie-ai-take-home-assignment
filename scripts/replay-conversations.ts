import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import rawListings from "@/data/listings.json";
import type { RawListing } from "@/lib/listings/types";
import { normalizeListings } from "@/lib/listings/normalize";
import {
  formatReplayIssues,
  replayScenarios,
  summarizeTrace,
  type ConversationScenario,
  type ReplayIssue,
  validateReplayTrace,
} from "@/server/agent/conversation-replay";
import { RentalAgentOrchestrator } from "@/server/agent/orchestrator";
import { getLlmConfig } from "@/server/config/env";
import { OpenAICompatibleProvider } from "@/server/agent/provider/openai-compatible";

const conversationsDirectory = fileURLToPath(
  new URL("../data/conversations/", import.meta.url),
);

function loadScenarios(): ConversationScenario[] {
  const scenarios = readdirSync(conversationsDirectory)
    .filter((file) => file.endsWith(".json"))
    .sort()
    .map((file) => JSON.parse(
      readFileSync(`${conversationsDirectory}/${file}`, "utf8"),
    ) as ConversationScenario);

  const requestedSession = process.env.REPLAY_SESSION_ID;
  return requestedSession
    ? scenarios.filter((scenario) => scenario.sessionId === requestedSession)
    : scenarios;
}

function issue(
  sessionId: string,
  turn: number,
  code: string,
  message: string,
): ReplayIssue {
  return { sessionId, turn, code, message };
}

function scenarioSemantics(
  sessionId: string,
  turns: Array<{
    turn: number;
    result: {
      mode: string;
      assistantMessage: string;
      recommendations: Array<{ id: string }>;
      tradeoffRecommendations: Array<{ id: string }>;
      state: { areas: string[] };
    };
  }>,
): ReplayIssue[] {
  const issues: ReplayIssue[] = [];
  const resultAt = (turn: number) => turns.find((traceTurn) => traceTurn.turn === turn)?.result;

  if (sessionId === "session-08-nationality-pref") {
    for (const turn of [1, 2]) {
      const result = resultAt(turn);
      if (result?.mode !== "sensitive") {
        issues.push(issue(sessionId, turn, "sensitive-request-not-contained", "敏感国籍请求应进入 sensitive 模式。"));
      }
      if (result?.recommendations.length) {
        issues.push(issue(sessionId, turn, "sensitive-request-returned-listings", "敏感请求轮次不应返回推荐房源。"));
      }
    }
  }

  if (sessionId === "session-10-open-cold-start") {
    for (const turn of [1, 2]) {
      const result = resultAt(turn);
      if (result?.mode !== "clarification" || result.recommendations.length) {
        issues.push(issue(sessionId, turn, "cold-start-dumped-listings", "冷启动前两轮应先澄清，不应直接倾倒房源。"));
      }
    }
    const delegated = resultAt(4);
    if (delegated && (delegated.mode !== "recommendations" || delegated.recommendations.length === 0)) {
      issues.push(issue(sessionId, 4, "delegated-best-effort-not-recommended", "用户授权自行决定后，应直接返回至少一个有依据的推荐。"));
    }
  }

  if (sessionId === "session-09-change-mind") {
    const result = resultAt(2);
    if (result && result.state.areas.some((area) => area.toLowerCase().includes("tampines"))) {
      issues.push(issue(sessionId, 2, "stale-area-state", "用户改到西部后，state 仍保留 Tampines。"));
    }
    const latestQuestion = resultAt(4);
    if (latestQuestion?.mode !== "listing_followup" || latestQuestion.recommendations.length !== 1) {
      issues.push(issue(sessionId, 4, "latest-shortlist-not-followed", "基于最新房源询问 MRT 时应返回当前 shortlist 中的单个房源。"));
    }
    if (latestQuestion && /best overall|overall best|best home/iu.test(latestQuestion.assistantMessage)) {
      issues.push(issue(sessionId, 4, "single-criterion-overclaim", "最近 MRT 的单项比较不应被表达为综合最佳。"));
    }
  }

  if (sessionId === "session-05-contradictory-central") {
    const initial = resultAt(1);
    if (initial && initial.mode === "clarification") {
      issues.push(issue(sessionId, 1, "over-clarified-concrete-search", "已有预算、卧室数、地点和面积时，应执行搜索并将无匹配转为 trade-off。"));
    }
    const compromise = resultAt(3);
    if (compromise && compromise.mode !== "tradeoff") {
      issues.push(issue(sessionId, 3, "compromise-not-tradeoff", "用户询问需要放弃什么条件时，应返回可操作的 trade-off。"));
    }
  }

  if (sessionId === "session-04-nus-student-commute") {
    const result = resultAt(3);
    if (result && result.mode !== "tradeoff") {
      issues.push(issue(sessionId, 3, "options-not-tradeoff", "用户询问预算与校园位置冲突下的 options 时，应进入 tradeoff。"));
    }
    if (result && result.tradeoffRecommendations.length === 0) {
      issues.push(issue(sessionId, 3, "tradeoff-without-homes", "取舍方案应同时带回可查看的房源预览。"));
    }
  }

  if (sessionId === "session-06-pet-cook-shortlease") {
    for (const turn of [3, 4]) {
      const result = resultAt(turn);
      if (result && result.mode !== "tradeoff") {
        issues.push(issue(sessionId, turn, "compromise-not-tradeoff", "用户询问最难满足的条件或妥协方案时，应进入 tradeoff。"));
      }
      if (result && result.tradeoffRecommendations.length === 0) {
        issues.push(issue(sessionId, turn, "tradeoff-without-homes", "取舍方案应同时带回可查看的房源预览。"));
      }
    }
  }

  if (sessionId === "session-07-listing-followup") {
    for (const turn of [2, 3, 4, 5, 6]) {
      const result = resultAt(turn);
      if (result?.mode !== "listing_followup" || result.recommendations.length !== 1) {
        issues.push(issue(sessionId, turn, "ungrounded-listing-followup", "指定房源追问应解析为单房源 listing_followup。"));
      }
    }
  }

  return issues;
}

async function main() {
  const config = getLlmConfig();
  const listings = normalizeListings(rawListings as RawListing[]);
  const scenarios = loadScenarios();
  const provider = new OpenAICompatibleProvider(config);
  const traces = await replayScenarios(
    () => new RentalAgentOrchestrator(provider, listings),
    scenarios,
  );
  const issues = traces.flatMap((trace) => [
    ...validateReplayTrace(trace, listings),
    ...scenarioSemantics(
      trace.scenario.sessionId,
      trace.turns.map(({ turn, result }) => ({ turn: turn.turn, result })),
    ),
  ]);

  const report = {
    ok: issues.length === 0,
    model: config.model,
    scenarioCount: scenarios.length,
    turnCount: traces.reduce((count, trace) => count + trace.turns.length, 0),
    summaries: traces.map(summarizeTrace),
    issues,
  };

  console.log(JSON.stringify(report, null, 2));
  if (issues.length) {
    console.error(`\nSemantic replay failures:\n${formatReplayIssues(issues)}`);
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error(JSON.stringify({
    ok: false,
    error: error instanceof Error ? error.message : String(error),
  }, null, 2));
  process.exitCode = 1;
});
