import { cookies } from "next/headers";
import { ZodError } from "zod";
import { workspaceSaveSchema } from "@/lib/workspace/schemas";
import { getOrCreateUser, getWorkspaceSnapshot, saveWorkspaceSession } from "@/server/workspace/database";
import type { ListingRecommendation } from "@/lib/agent/contracts";
import type { WorkspaceLocale, WorkspaceMessage } from "@/lib/workspace/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const USER_COOKIE = "homie-user-id";

async function getUserContext(locale: WorkspaceLocale = "en") {
  const cookieStore = await cookies();
  let userId = cookieStore.get(USER_COOKIE)?.value;
  let shouldSetCookie = false;

  if (!userId) {
    userId = crypto.randomUUID();
    shouldSetCookie = true;
  }

  const user = getOrCreateUser(userId, locale);
  return { userId, user, shouldSetCookie };
}

function attachUserCookie(response: Response, userId: string, shouldSetCookie: boolean) {
  if (shouldSetCookie) {
    response.headers.append(
      "Set-Cookie",
      `${USER_COOKIE}=${encodeURIComponent(userId)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${process.env.NODE_ENV === "production" ? "; Secure" : ""}`,
    );
  }
  return response;
}

export async function GET() {
  try {
    const context = await getUserContext();
    return attachUserCookie(Response.json(getWorkspaceSnapshot(context.userId)), context.userId, context.shouldSetCookie);
  } catch {
    return Response.json({ error: { code: "WORKSPACE_STORAGE_ERROR", message: "无法读取工作区记录。" } }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = workspaceSaveSchema.parse(await request.json());
    const context = await getUserContext(body.locale);
    const snapshot = saveWorkspaceSession({
      ...body,
      userId: context.userId,
      messages: body.messages as WorkspaceMessage[],
      shortlist: body.shortlist as ListingRecommendation[],
      locale: body.locale,
    });
    return attachUserCookie(Response.json(snapshot), context.userId, context.shouldSetCookie);
  } catch (error) {
    if (error instanceof ZodError) {
      return Response.json({ error: { code: "INVALID_WORKSPACE_REQUEST", message: "工作区记录格式不正确。" } }, { status: 400 });
    }
    return Response.json({ error: { code: "WORKSPACE_STORAGE_ERROR", message: "无法保存工作区记录。" } }, { status: 500 });
  }
}
