import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { prisma } from "@/lib/prisma";
import { getAuthSecret } from "@/lib/auth-secret";
import { canAccessTask, canManageTaskSubtasks, isMissingTableError } from "@/lib/task-access";

export const dynamic = "force-dynamic";

const MAX_SUBTASKS_PER_TASK = 50;

const SUBTASK_SELECT = {
  id: true,
  taskId: true,
  title: true,
  isDone: true,
  assigneeId: true,
  order: true,
  createdAt: true,
  updatedAt: true,
  assignee: {
    select: { id: true, name: true, username: true, avatar: true },
  },
} as const;

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const token = await getToken({ req, secret: getAuthSecret() });
    const userId = (token?.userId ?? token?.discordId) as string | undefined;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [user, task] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, prodi: true, kelas: true, roles: true },
      }),
      prisma.task.findUnique({
        where: { id: params.id },
        select: {
          id: true,
          scope: true,
          prodi: true,
          kelas: true,
          createdById: true,
          assignedTo: true,
          members: { select: { userId: true } },
        },
      }),
    ]);

    if (!user) {
      return NextResponse.json({ error: "User tidak ditemukan" }, { status: 404 });
    }
    if (!task) {
      return NextResponse.json({ error: "Tugas tidak ditemukan" }, { status: 404 });
    }

    if (!canAccessTask(task, user.id, user)) {
      return NextResponse.json({ error: "Akses ditolak" }, { status: 403 });
    }

    try {
      const subtasks = await prisma.taskSubtask.findMany({
        where: { taskId: params.id },
        select: SUBTASK_SELECT,
        orderBy: [{ order: "asc" }, { createdAt: "asc" }],
      });
      return NextResponse.json({ subtasks });
    } catch (err) {
      if (isMissingTableError(err)) {
        return NextResponse.json({ subtasks: [] });
      }
      throw err;
    }
  } catch (error) {
    console.error("[GET /api/tasks/:id/subtasks]", error);
    return NextResponse.json({ error: "Gagal memuat sub-tugas" }, { status: 500 });
  }
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const token = await getToken({ req, secret: getAuthSecret() });
    const userId = (token?.userId ?? token?.discordId) as string | undefined;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [user, task] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, prodi: true, kelas: true, roles: true },
      }),
      prisma.task.findUnique({
        where: { id: params.id },
        select: {
          id: true,
          scope: true,
          prodi: true,
          kelas: true,
          createdById: true,
          assignedTo: true,
          members: { select: { userId: true } },
        },
      }),
    ]);

    if (!user) {
      return NextResponse.json({ error: "User tidak ditemukan" }, { status: 404 });
    }
    if (!task) {
      return NextResponse.json({ error: "Tugas tidak ditemukan" }, { status: 404 });
    }

    if (!canManageTaskSubtasks(task, user.id, user)) {
      return NextResponse.json({ error: "Tidak memiliki izin menambah sub-tugas" }, { status: 403 });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Payload tidak valid" }, { status: 400 });
    }
    const rawItems: Array<{ title?: unknown; assigneeId?: unknown }> = Array.isArray(body.items)
      ? body.items
      : [{ title: body.title, assigneeId: body.assigneeId }];

    const validMemberIds = new Set<string>([
      task.createdById,
      ...(task.assignedTo ? [task.assignedTo] : []),
      ...task.members.map((m) => m.userId),
    ]);

    let allowedClassAssignees = new Set<string>();
    if (task.scope === "CLASS") {
      const requestedAssignees = Array.from(
        new Set(
          rawItems
            .map((i) => (typeof i?.assigneeId === "string" ? i.assigneeId.trim() : ""))
            .filter(Boolean),
        ),
      );
      if (requestedAssignees.length > 0) {
        const matchedAssignees = await prisma.user.findMany({
          where: {
            id: { in: requestedAssignees },
            ...(task.prodi ? { prodi: task.prodi } : {}),
            ...(task.kelas ? { kelas: task.kelas } : {}),
          },
          select: { id: true },
        });
        allowedClassAssignees = new Set(matchedAssignees.map((u) => u.id));
      }
    }

    const cleanItems = rawItems
      .filter((item): item is { title: string; assigneeId?: unknown } => typeof item?.title === "string" && item.title.trim().length > 0)
      .slice(0, MAX_SUBTASKS_PER_TASK)
      .map((item) => {
        const rawAssignee = typeof item.assigneeId === "string" && item.assigneeId.trim() ? item.assigneeId.trim() : null;
        const safeAssignee =
          rawAssignee && (task.scope === "CLASS" ? allowedClassAssignees.has(rawAssignee) : validMemberIds.has(rawAssignee))
            ? rawAssignee
            : null;
        return {
          title: item.title.trim().slice(0, 160),
          assigneeId: safeAssignee,
        };
      });

    if (cleanItems.length === 0) {
      return NextResponse.json({ error: "Judul sub-tugas wajib diisi" }, { status: 400 });
    }

    const txResult = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`subtasks:${params.id}`}))`;
      const existingCount = await tx.taskSubtask.count({ where: { taskId: params.id } });
      if (existingCount + cleanItems.length > MAX_SUBTASKS_PER_TASK) {
        return null;
      }

      const rows = [];
      for (let idx = 0; idx < cleanItems.length; idx++) {
        const item = cleanItems[idx];
        rows.push(
          await tx.taskSubtask.create({
            data: {
              taskId: params.id,
              title: item.title,
              assigneeId: item.assigneeId,
              order: existingCount + idx,
            },
            select: SUBTASK_SELECT,
          }),
        );
      }
      return rows;
    });

    if (!txResult) {
      return NextResponse.json(
        { error: `Maksimal ${MAX_SUBTASKS_PER_TASK} sub-tugas per tugas.` },
        { status: 400 },
      );
    }

    return NextResponse.json(
      txResult.length === 1 ? { subtask: txResult[0], subtasks: txResult } : { subtasks: txResult },
      { status: 201 },
    );
  } catch (error) {
    console.error("[POST /api/tasks/:id/subtasks]", error);
    return NextResponse.json({ error: "Gagal menambah sub-tugas" }, { status: 500 });
  }
}
