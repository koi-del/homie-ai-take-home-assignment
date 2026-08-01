import { ZodError } from "zod";
import { chatRequestSchema } from "@/lib/agent/schemas";
import type { AgentStreamEvent } from "@/lib/agent/stream";
import { getRentalAgentOrchestrator } from "@/server/agent";
import { toPublicProviderError } from "@/server/agent/provider/errors";

export const runtime = "nodejs";
export const maxDuration = 60;

const encoder = new TextEncoder();

function encodeEvent(event: AgentStreamEvent): Uint8Array {
  return encoder.encode(
    `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`,
  );
}

function isAborted(request: Request, error: unknown): boolean {
  return request.signal.aborted ||
    (error instanceof Error && error.name === "AbortError");
}

function streamingResponse(input: {
  request: Request;
  body: ReturnType<typeof chatRequestSchema.parse>;
}): Response {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const emit = (event: AgentStreamEvent) => {
        if (closed) return;
        try {
          controller.enqueue(encodeEvent(event));
        } catch {
          closed = true;
        }
      };

      void getRentalAgentOrchestrator()
        .runStreaming(input.body, emit, input.request.signal)
        .then((result) => {
          emit({ type: "complete", result });
          if (!closed) {
            closed = true;
            controller.close();
          }
        })
        .catch((error: unknown) => {
          if (isAborted(input.request, error)) {
            if (!closed) {
              closed = true;
              controller.close();
            }
            return;
          }

          const publicError = toPublicProviderError(error);
          emit({
            type: "error",
            error: {
              code: publicError.code,
              message: publicError.message,
              retryable: publicError.retryable,
            },
          });
          if (!closed) {
            closed = true;
            controller.close();
          }
        });
    },
    cancel() {
      // The browser abort signal is propagated to the model request by Next.js.
    },
  });

  return new Response(stream, {
    headers: {
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "Content-Type": "text/event-stream; charset=utf-8",
      "X-Accel-Buffering": "no",
    },
  });
}

export async function POST(request: Request) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json(
      {
        error: {
          code: "INVALID_JSON",
          message: "请求正文必须是有效的 JSON。",
          retryable: false,
        },
      },
      { status: 400 },
    );
  }

  try {
    const input = chatRequestSchema.parse(body);
    if (request.headers.get("accept")?.includes("text/event-stream")) {
      return streamingResponse({ request, body: input });
    }

    const result = await getRentalAgentOrchestrator().run(input);
    return Response.json(result);
  } catch (error) {
    if (error instanceof ZodError) {
      return Response.json(
        {
          error: {
            code: "INVALID_REQUEST",
            message: "聊天请求格式不正确。",
            retryable: false,
            issues: error.issues.slice(0, 8).map((issue) => ({
              path: issue.path.join("."),
              message: issue.message,
            })),
          },
        },
        { status: 400 },
      );
    }

    const publicError = toPublicProviderError(error);
    const status = publicError.code === "LLM_AUTH_FAILED"
      ? 502
      : publicError.retryable
        ? 503
        : 500;

    return Response.json({ error: publicError }, { status });
  }
}
