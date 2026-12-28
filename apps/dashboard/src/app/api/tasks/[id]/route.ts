import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { Kelas, type Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sendDiscordNotification } from "@/lib/discord";
import { resolveCourseId } from "@/lib/course-resolver";
import { parseWibDateInput } from "@/lib/datetime";
import { getAuthSecret } from "@/lib/auth-secret";
import { canAccessTask, canManageTargetScope, hasSuperManagerRole, isMissingTableError } from "@/lib/task-access";
type TaskStatus = "TODO" | "WAITING" | "IN_PROGRESS" | "NEED_REVIEW" | "DONE";
const VALID_TASK_STATUSES: TaskStatus[] = ["TODO", "WAITING", "IN_PROGRESS", "NEED_REVIEW", "DONE"];
const VALID_KELAS = new Set<string>(Object.values(Kelas));

export async function PATCH(
  req: NextRequest,
  {
    params,
  }: {
    params: { id: string };
  },
) {
  try {
    const token = await getToken({
      req,
      secret: getAuthSecret(),
    });

    const userId = (token?.userId ?? token?.discordId) as string | undefined;
    if (!userId) {
      return NextResponse.json({ error: "Belum masuk" }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: {
        id: userId,
      },
    });

    if (!user) {
      return NextResponse.json({ error: "User tidak ditemukan" }, { status: 404 });
    }

    const existing = await prisma.task.findUnique({
      where: {
        id: params.id,
      },
      include: {
        members: true,
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "Tugas tidak ditemukan" }, { status: 404 });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Payload tidak valid" }, { status: 400 });
    }
    const { title, description, status, assignedTo, dueDate, courseId, scope, kelas, memberIds } = body;

    if (!canAccessTask(existing, user.id, user)) {
      return NextResponse.json({ error: "Tidak memiliki izin mengakses tugas ini" }, { status: 403 });
    }

    const isGoogle = (user.provider === "google" || user.id.startsWith("google_")) && !user.discordId;
    const isOwner = existing.createdById === user.id;
    const isAssignee = existing.assignedTo === user.id;
    const isClassTask = existing.scope === "CLASS";
    const canManageClass = !isGoogle && canManageTargetScope(user, existing.prodi, existing.kelas);
    const isGroupMember =
      existing.scope === "GROUP" &&
      (isOwner || (Array.isArray(existing.members) && existing.members.some((m: { userId: string }) => m.userId === user.id)));
    const isGroupLeader =
      existing.scope === "GROUP" &&
      (isOwner ||
        (Array.isArray(existing.members) &&
          existing.members.some((m: { userId: string; role?: string }) => m.userId === user.id && m.role === "LEADER")));
    const isManager = isOwner || isGroupMember || (isClassTask && canManageClass);

    // Untuk tugas PERSONAL atau GROUP: hanya owner, assignee, atau anggota kelompok yang boleh mengubah
    if (!isClassTask && !isManager && !isAssignee) {
      return NextResponse.json({ error: "Tidak memiliki izin untuk mengubah tugas ini" }, { status: 403 });
    }

    // Jika bukan manager (mahasiswa biasa di tugas kelas atau assignee di tugas personal), hanya boleh mengubah status
    if (!isManager && status === undefined) {
      return NextResponse.json({ error: "Kamu hanya memiliki izin untuk memperbarui status pengerjaan tugas" }, { status: 403 });
    }

    if (status !== undefined && (typeof status !== "string" || !VALID_TASK_STATUSES.includes(status as TaskStatus))) {
      return NextResponse.json({ error: "Status tidak valid" }, { status: 400 });
    }
    if (typeof title === "string" && title.trim().length > 200) {
      return NextResponse.json({ error: "Judul tugas maksimal 200 karakter" }, { status: 400 });
    }
    if (typeof description === "string" && description.trim().length > 4000) {
      return NextResponse.json({ error: "Deskripsi tugas maksimal 4000 karakter" }, { status: 400 });
    }

    let validCourseId: string | null | undefined = undefined;
    if (isManager && courseId !== undefined) {
      if (!courseId) {
        validCourseId = null;
      } else if (typeof courseId === "string") {
        validCourseId = await resolveCourseId(courseId, existing.prodi ?? user.prodi ?? "INFORMATIKA", existing.kelas ?? user.kelas ?? null);
      }
    }

    let parsedKelas: Kelas | null | undefined = undefined;
    if (isManager && kelas !== undefined) {
      if (kelas === "ALL" || kelas === "" || kelas === null) {
        parsedKelas = null;
      } else if (typeof kelas === "string" && VALID_KELAS.has(kelas)) {
        parsedKelas = kelas as Kelas;
      } else {
        return NextResponse.json({ error: "Kelas tidak valid" }, { status: 400 });
      }
    }

    const updateData: Prisma.TaskUncheckedUpdateInput = {};

    // Untuk tugas PERSONAL & GROUP, status disimpan langsung di tabel Task (linked).
    // Untuk tugas CLASS, status disimpan per-user di tabel TaskUserProgress agar tidak mengubah status mahasiswa lain!
    if (status !== undefined && !isClassTask) {
      updateData.status = status;
    }

    const canChangeScope = isOwner || (isClassTask && canManageClass);
    const candidateClassKelas = parsedKelas !== undefined ? parsedKelas : existing.kelas;
    const nextScope =
      canChangeScope && scope !== undefined
        ? scope === "CLASS" && !isGoogle && user.roles.some((r) => ["ADMIN", "OWNER", "KETUA_ANGKATAN", "PJ_KELAS", "PJ_MATKUL"].includes(r)) && canManageTargetScope(user, existing.prodi, candidateClassKelas)
          ? "CLASS"
          : scope === "GROUP"
            ? "GROUP"
            : "PERSONAL"
        : existing.scope;

    let targetKelas: Kelas | null | undefined = undefined;
    if (isManager && parsedKelas !== undefined && nextScope === "CLASS") {
      if (!canManageTargetScope(user, existing.prodi, parsedKelas)) {
        return NextResponse.json({ error: "Kamu hanya dapat memindahkan tugas ke kelasmu sendiri" }, { status: 403 });
      }
      targetKelas = parsedKelas;
    }

    let cleanGroupMembersToSync: string[] | null = null;
    if (isManager) {
      if (typeof title === "string" && title.trim()) {
        updateData.title = title.trim();
      }
      if (description !== undefined) {
        updateData.description = typeof description === "string" && description.trim() ? description.trim() : null;
      }
      if (dueDate !== undefined) {
        updateData.dueDate = parseWibDateInput(dueDate);
      }
      if (validCourseId !== undefined) {
        updateData.courseId = validCourseId;
      }
      if (canChangeScope && scope !== undefined) {
        updateData.scope = nextScope;
      }
      if (targetKelas !== undefined) {
        updateData.kelas = targetKelas;
      }

      if (nextScope === "GROUP" && Array.isArray(memberIds)) {
        const rawIds = Array.from(
          new Set(memberIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0 && id !== existing.createdById)),
        ).slice(0, 30);
        const existingMemberIds = existing.members
          .map((m) => m.userId)
          .filter((id) => id !== existing.createdById)
          .sort();
        const requestedSorted = [...rawIds].sort();
        const membersChanged =
          existing.scope !== "GROUP" ||
          existingMemberIds.length !== requestedSorted.length ||
          existingMemberIds.some((id, idx) => id !== requestedSorted[idx]);

        if (membersChanged) {
          if (!isGroupLeader && existing.scope === "GROUP") {
            return NextResponse.json({ error: "Hanya ketua kelompok yang dapat mengubah daftar anggota" }, { status: 403 });
          }
          const existingUsers =
            rawIds.length > 0
              ? await prisma.user.findMany({
                  where: {
                    id: { in: rawIds },
                    ...(!hasSuperManagerRole(user.roles) && user.prodi ? { prodi: user.prodi } : {}),
                  },
                  select: { id: true },
                })
              : [];
          cleanGroupMembersToSync = existingUsers.map((u) => u.id);
        }
      }

      if (assignedTo !== undefined) {
        if (!assignedTo || typeof assignedTo !== "string" || !assignedTo.trim()) {
          updateData.assignedTo = null;
        } else {
          const candidateId = assignedTo.trim();
          const groupMemberSet = new Set([
            existing.createdById,
            ...(cleanGroupMembersToSync ?? existing.members.map((m) => m.userId)),
          ]);
          if (nextScope === "PERSONAL") {
            updateData.assignedTo = candidateId === existing.createdById ? candidateId : null;
          } else if (nextScope === "GROUP") {
            updateData.assignedTo = groupMemberSet.has(candidateId) ? candidateId : null;
          } else {
            const exists = await prisma.user.findUnique({ where: { id: candidateId }, select: { id: true } });
            updateData.assignedTo = exists ? exists.id : null;
          }
        }
      }
    }

    if (cleanGroupMembersToSync !== null) {
      const syncedMemberIds = cleanGroupMembersToSync;
      const allTargetIds = [existing.createdById, ...syncedMemberIds];
      await prisma.$transaction(async (tx) => {
        await tx.taskMember.deleteMany({
          where: {
            taskId: params.id,
            userId: { notIn: allTargetIds },
          },
        });

        await tx.taskMember.upsert({
          where: {
            taskId_userId: { taskId: params.id, userId: existing.createdById },
          },
          create: {
            taskId: params.id,
            userId: existing.createdById,
            role: "LEADER",
          },
          update: {
            role: "LEADER",
          },
        });

        for (const mId of syncedMemberIds) {
          await tx.taskMember.upsert({
            where: {
              taskId_userId: { taskId: params.id, userId: mId },
            },
            create: {
              taskId: params.id,
              userId: mId,
              role: "MEMBER",
            },
            update: {},
          });
        }
      });
    }

    let previousUserStatus: TaskStatus = existing.status as TaskStatus;
    if (isClassTask) {
      const existingProgress = await prisma.taskUserProgress.findUnique({
        where: {
          taskId_userId: { taskId: params.id, userId: user.id },
        },
        select: { status: true },
      });
      if (existingProgress?.status) {
        previousUserStatus = existingProgress.status as TaskStatus;
      }

      if (status !== undefined) {
        await prisma.taskUserProgress.upsert({
          where: {
            taskId_userId: { taskId: params.id, userId: user.id },
          },
          create: {
            taskId: params.id,
            userId: user.id,
            status: status as TaskStatus,
          },
          update: {
            status: status as TaskStatus,
          },
        });
      }
    }

    const buildTaskInclude = (includeSubtasks: boolean) => ({
      createdBy: {
        select: {
          id: true,
          name: true,
          username: true,
          avatar: true,
        },
      },
      assignee: {
        select: {
          id: true,
          name: true,
          username: true,
          avatar: true,
        },
      },
      members: {
        include: {
          user: {
            select: {
              id: true,
              name: true,
              username: true,
              nim: true,
              avatar: true,
            },
          },
        },
        orderBy: { createdAt: "asc" as const },
      },
      ...(includeSubtasks
        ? {
            subtasks: {
              include: {
                assignee: {
                  select: { id: true, name: true, username: true, avatar: true },
                },
              },
              orderBy: [{ order: "asc" as const }, { createdAt: "asc" as const }],
            },
          }
        : {}),
      course: true,
    });

    const runUpdateOrFetch = async (includeSubtasks: boolean) =>
      Object.keys(updateData).length > 0
        ? prisma.task.update({
            where: { id: params.id },
            data: updateData,
            include: buildTaskInclude(includeSubtasks),
          })
        : prisma.task.findUniqueOrThrow({
            where: { id: params.id },
            include: buildTaskInclude(includeSubtasks),
          });

    let task;
    try {
      task = await runUpdateOrFetch(true);
    } catch (err) {
      if (!isMissingTableError(err)) throw err;
      task = await runUpdateOrFetch(false);
    }

    const effectiveStatus = isClassTask ? ((status as TaskStatus | undefined) ?? previousUserStatus) : (task.status as TaskStatus);

    // Log activity
    try {
      if (status && status !== previousUserStatus) {
        await prisma.taskActivity.create({
          data: {
            taskId: params.id,
            userId: user.id,
            action: 'STATUS_CHANGED',
            oldValue: previousUserStatus,
            newValue: status,
          },
        });
      }
      if (isManager && title && title !== existing.title) {
        await prisma.taskActivity.create({
          data: {
            taskId: params.id,
            userId: user.id,
            action: 'TITLE_CHANGED',
            oldValue: existing.title,
            newValue: title.trim(),
          },
        });
      }
    } catch (logErr) {
      console.warn('[TaskActivity] Failed to log:', logErr);
    }

    return NextResponse.json({
      task: {
        ...task,
        status: effectiveStatus,
      },
    });
  } catch (error) {
    console.error("[PATCH /api/tasks/:id]", error);

    return NextResponse.json({ error: "Gagal memperbarui tugas" }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  {
    params,
  }: {
    params: { id: string };
  },
) {
  try {
    const token = await getToken({
      req,
      secret: getAuthSecret(),
    });

    const userId = (token?.userId ?? token?.discordId) as string | undefined;
    if (!userId) {
      return NextResponse.json({ error: "Belum masuk" }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: {
        id: userId,
      },
    });

    if (!user) {
      return NextResponse.json({ error: "User tidak ditemukan" }, { status: 404 });
    }

    const task = await prisma.task.findUnique({
      where: {
        id: params.id,
      },
    });

    if (!task) {
      return NextResponse.json({ error: "Tugas tidak ditemukan" }, { status: 404 });
    }

    const isGoogle = (user.provider === "google" || user.id.startsWith("google_")) && !user.discordId;
    const canManageClass = !isGoogle && canManageTargetScope(user, task.prodi, task.kelas);
    const isOwner = task.createdById === user.id;

    if (!isOwner && !(task.scope === "CLASS" && canManageClass)) {
      return NextResponse.json({ error: "Tidak memiliki izin untuk menghapus tugas ini" }, { status: 403 });
    }

    await prisma.task.delete({
      where: {
        id: params.id,
      },
    });

    if (task.scope === "CLASS") {
      const authorMention = user.discordId ? `<@${user.discordId}>` : user.username;
      await sendDiscordNotification(task.guildId, `**${task.title}** dihapus oleh ${authorMention}`, {
        prodi: task.prodi,
        kelas: task.kelas,
      });
    }

    return NextResponse.json({
      success: true,
    });
  } catch (error) {
    console.error("[DELETE /api/tasks/:id]", error);

    return NextResponse.json({ error: "Gagal menghapus tugas" }, { status: 500 });
  }
}
