import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { prisma } from "@/lib/prisma";
import { fetchUserGuilds, isValidDiscordSnowflake, resolveDiscordTaskRoute, sendDiscordNotification } from "@/lib/discord";
import { resolveCourseId } from "@/lib/course-resolver";
import { formatWib, parseWibDateInput } from "@/lib/datetime";
import { getAuthSecret } from "@/lib/auth-secret";
import { canManageTargetScope, hasSuperManagerRole, isMissingTableError } from "@/lib/task-access";
import { formatCourseCode } from "@/lib/course-code";
import { notifyUsers } from "@/lib/notifications";
import { parseSemesterParam, resolveEffectiveSemester } from "@/lib/semester";
import { Kelas, Prodi, type Prisma } from "@prisma/client";
type TaskScope = "PERSONAL" | "CLASS" | "GROUP";
type TaskStatus = "TODO" | "WAITING" | "IN_PROGRESS" | "NEED_REVIEW" | "DONE";
const VALID_TASK_STATUSES: TaskStatus[] = ["TODO", "WAITING", "IN_PROGRESS", "NEED_REVIEW", "DONE"];
const VALID_PRODIS = new Set<string>(Object.values(Prodi));
const VALID_KELAS = new Set<string>(Object.values(Kelas));
const LEGACY_KNOWN_GUILDS = ["1547427568599302287", "1509522755928985622", "882584293409456139"];

export async function GET(req: NextRequest) {
  try {
    const token = await getToken({
      req,
      secret: getAuthSecret(),
    });

    const userId = (token?.userId ?? token?.discordId) as string | undefined;
    if (!userId) {
      return NextResponse.json({ error: "Belum masuk" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);

    const requestedGuildId = searchParams.get("guildId")?.trim() || null;
    const configuredGuildId = process.env.DISCORD_GUILD_ID?.trim() || "1547427568599302287";

    const user = await prisma.user.findUnique({
      where: {
        id: userId,
      },
      select: {
        id: true,
        prodi: true,
        kelas: true,
        semester: true,
        roles: true,
      },
    });

    if (!user) {
      return NextResponse.json({ error: "User tidak ditemukan" }, { status: 404 });
    }

    const allowedGuildIds = new Set([configuredGuildId, ...LEGACY_KNOWN_GUILDS]);
    const safeRequestedGuildId =
      requestedGuildId &&
      isValidDiscordSnowflake(requestedGuildId) &&
      (allowedGuildIds.has(requestedGuildId) || hasSuperManagerRole(user.roles))
        ? requestedGuildId
        : null;

    const canViewAllClassTasks = hasSuperManagerRole(user.roles);

    // Tugas kelas di-scope berdasarkan prodi & kelas milik user (atau super-manager).
    // Jika user belum mengisi profil prodi & kelas, hanya tugas umum (prodi: null, kelas: null) yang ditampilkan.
    const classTaskFilter: Prisma.TaskWhereInput = {
      scope: "CLASS",
    };

    if (!canViewAllClassTasks) {
      const filterConditions: Prisma.TaskWhereInput[] = [];

      if (user.prodi) {
        filterConditions.push({
          OR: [{ prodi: null }, { prodi: user.prodi }],
        });
      } else {
        filterConditions.push({ prodi: null });
      }

      if (user.kelas) {
        filterConditions.push({
          OR: [{ kelas: null }, { kelas: user.kelas }],
        });
      } else {
        filterConditions.push({ kelas: null });
      }

      classTaskFilter.AND = filterConditions;
    }

    const candidateGuildIds = Array.from(
      new Set(
        [
          safeRequestedGuildId,
          configuredGuildId,
          ...LEGACY_KNOWN_GUILDS,
        ].filter((id): id is string => Boolean(id)),
      ),
    );
    const guildCondition = { in: candidateGuildIds };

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
      userProgress: {
        where: { userId },
        select: { status: true },
      },
    });

    const semesterFilterParam = parseSemesterParam(searchParams.get("semester"));
    const semesterCondition: Prisma.TaskWhereInput | undefined =
      semesterFilterParam === null
        ? undefined
        : semesterFilterParam === 1
          ? { OR: [{ semester: 1 }, { semester: null }] }
          : { semester: semesterFilterParam };

    const queryWhere: Prisma.TaskWhereInput = {
      guildId: guildCondition,
      ...(semesterCondition ? { AND: [semesterCondition] } : {}),
      OR: [
        classTaskFilter,
        { scope: "PERSONAL", createdById: userId },
        { scope: "PERSONAL", assignedTo: userId },
        { scope: "GROUP", OR: [{ createdById: userId }, { members: { some: { userId } } }] },
      ],
    };

    let rawTasks;
    try {
      rawTasks = await prisma.task.findMany({
        where: queryWhere,
        include: buildTaskInclude(true),
        orderBy: { createdAt: "desc" },
      });
    } catch (err) {
      if (!isMissingTableError(err)) throw err;
      rawTasks = await prisma.task.findMany({
        where: queryWhere,
        include: buildTaskInclude(false),
        orderBy: { createdAt: "desc" },
      });
    }

    const tasks = rawTasks.map((t) => {
      const personalStatus = t.userProgress?.[0]?.status;
      const effectiveStatus = t.scope === "CLASS" ? (personalStatus ?? t.status) : t.status;
      const { userProgress: _unused, ...rest } = t;
      return {
        ...rest,
        subtasks: "subtasks" in rest && Array.isArray(rest.subtasks) ? rest.subtasks : [],
        status: effectiveStatus,
      };
    });

    return NextResponse.json({
      tasks,
    });
  } catch (error) {
    console.error("[GET /api/tasks]", error);

    return NextResponse.json({ error: "Gagal memuat tugas" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const token = await getToken({
      req,
      secret: getAuthSecret(),
    });

    const userId = (token?.userId ?? token?.discordId) as string | undefined;
    if (!userId) {
      return NextResponse.json({ error: "Belum masuk" }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Payload tidak valid" }, { status: 400 });
    }

    const { guildId, title, description, assignedTo, dueDate, status, scope, prodi, kelas, semester, courseId, memberIds, subtasks } = body;

    const configuredGuildId = process.env.DISCORD_GUILD_ID?.trim() || "1547427568599302287";
    const requestedGuildId = typeof guildId === "string" && guildId.trim() ? guildId.trim() : null;
    if (requestedGuildId && !isValidDiscordSnowflake(requestedGuildId)) {
      return NextResponse.json({ error: "ID server Discord tidak valid" }, { status: 400 });
    }
    const targetGuildId = requestedGuildId || configuredGuildId;

    if (typeof title !== "string" || !title.trim()) {
      return NextResponse.json({ error: "Judul tugas wajib diisi" }, { status: 400 });
    }
    if (title.trim().length > 200) {
      return NextResponse.json({ error: "Judul tugas maksimal 200 karakter" }, { status: 400 });
    }
    if (typeof description === "string" && description.trim().length > 4000) {
      return NextResponse.json({ error: "Deskripsi tugas maksimal 4000 karakter" }, { status: 400 });
    }

    const user = await prisma.user.findUnique({
      where: {
        id: userId,
      },
    });

    if (!user) {
      return NextResponse.json({ error: "User tidak ditemukan" }, { status: 404 });
    }

    const allowedGuildIds = new Set([configuredGuildId, ...LEGACY_KNOWN_GUILDS]);
    if (!allowedGuildIds.has(targetGuildId) && !hasSuperManagerRole(user.roles)) {
      const userGuilds = token?.accessToken
        ? await fetchUserGuilds(token.accessToken as string).catch(() => [])
        : [];
      if (!userGuilds.some((g) => g.id === targetGuildId)) {
        return NextResponse.json({ error: "Kamu bukan anggota server tersebut" }, { status: 403 });
      }
    }

    const taskScope: TaskScope = scope === "CLASS" ? "CLASS" : scope === "GROUP" ? "GROUP" : "PERSONAL";

    const taskStatus: TaskStatus = typeof status === "string" && VALID_TASK_STATUSES.includes(status as TaskStatus) ? (status as TaskStatus) : "TODO";

    const isGoogle = (user.provider === "google" || user.id.startsWith("google_")) && !user.discordId;
    const canCreateClassTask = !isGoogle && user.roles.some((r) => ["ADMIN", "OWNER", "KETUA_ANGKATAN", "PJ_KELAS", "PJ_MATKUL"].includes(r));

    if (taskScope === "CLASS" && !canCreateClassTask) {
      return NextResponse.json(
        {
          error: "Kamu tidak memiliki izin membuat tugas kelas",
        },
        { status: 403 },
      );
    }

    let resolvedProdi: Prodi | null = user.prodi ?? null;
    if (prodi !== undefined && prodi !== null && prodi !== "" && prodi !== "ALL") {
      if (typeof prodi !== "string" || !VALID_PRODIS.has(prodi)) {
        return NextResponse.json({ error: "Program studi tidak valid" }, { status: 400 });
      }
      resolvedProdi = prodi as Prodi;
    } else if (prodi === null || prodi === "" || prodi === "ALL") {
      resolvedProdi = taskScope === "CLASS" ? null : user.prodi ?? null;
    }

    let resolvedKelas: Kelas | null = user.kelas ?? null;
    if (kelas !== undefined && kelas !== null && kelas !== "" && kelas !== "ALL") {
      if (typeof kelas !== "string" || !VALID_KELAS.has(kelas)) {
        return NextResponse.json({ error: "Kelas tidak valid" }, { status: 400 });
      }
      resolvedKelas = kelas as Kelas;
    } else if (kelas === null || kelas === "" || kelas === "ALL") {
      resolvedKelas = taskScope === "CLASS" ? null : user.kelas ?? null;
    }

    const targetProdi = taskScope === "CLASS" ? resolvedProdi : (user.prodi ?? null);
    const targetKelas = taskScope === "CLASS" ? resolvedKelas : (user.kelas ?? null);

    if (taskScope === "CLASS" && !canManageTargetScope(user, targetProdi, targetKelas)) {
      return NextResponse.json(
        { error: "Kamu hanya dapat membuat tugas kelas untuk prodi dan kelasmu sendiri" },
        { status: 403 },
      );
    }

    const rawMemberIds = Array.isArray(memberIds)
      ? Array.from(new Set(memberIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0 && id !== user.id))).slice(0, 30)
      : [];

    let cleanMemberIds: string[] = [];
    if (taskScope === "GROUP" && rawMemberIds.length > 0) {
      const validMembers = await prisma.user.findMany({
        where: {
          id: { in: rawMemberIds },
          ...(!hasSuperManagerRole(user.roles) && user.prodi ? { prodi: user.prodi } : {}),
        },
        select: { id: true },
      });
      cleanMemberIds = validMembers.map((m) => m.id);
    }

    const validMemberIdSet = new Set([user.id, ...cleanMemberIds]);
    let safeAssignedTo: string | null = null;
    if (typeof assignedTo === "string" && assignedTo.trim()) {
      const candidateAssignee = assignedTo.trim();
      if (taskScope === "PERSONAL") {
        safeAssignedTo = candidateAssignee === user.id ? user.id : null;
      } else if (taskScope === "GROUP") {
        safeAssignedTo = validMemberIdSet.has(candidateAssignee) ? candidateAssignee : null;
      } else {
        const assigneeExists = await prisma.user.findUnique({ where: { id: candidateAssignee }, select: { id: true } });
        safeAssignedTo = assigneeExists ? assigneeExists.id : null;
      }
    }

    await prisma.guild.upsert({
      where: {
        id: targetGuildId,
      },
      create: {
        id: targetGuildId,
        name: "FTSDUAENAM UNS",
      },
      update: {},
    });

    // Safely resolve courseId (handles DB courses, schedule synthetic IDs, and prevents constraint conflicts)
    const validCourseId = await resolveCourseId(typeof courseId === "string" ? courseId : null, targetProdi ?? "INFORMATIKA", targetKelas ?? null);

    const cleanSubtasks = Array.isArray(subtasks)
      ? subtasks
          .filter(
            (s): s is { title: string; assigneeId?: unknown } =>
              Boolean(s && typeof s.title === "string" && s.title.trim().length > 0),
          )
          .slice(0, 50)
          .map((s, idx) => {
            const rawAssignee = typeof s.assigneeId === "string" && s.assigneeId.trim() ? s.assigneeId.trim() : null;
            return {
              title: s.title.trim().slice(0, 160),
              assigneeId: rawAssignee && validMemberIdSet.has(rawAssignee) ? rawAssignee : null,
              order: idx,
            };
          })
      : [];

    const taskSemester = await resolveEffectiveSemester(user.semester, parseSemesterParam(semester));

    const task = await prisma.task.create({
      data: {
        guildId: targetGuildId,
        title: title.trim(),
        description: typeof description === "string" && description.trim() ? description.trim() : null,
        assignedTo: safeAssignedTo,
        dueDate: parseWibDateInput(dueDate),
        status: taskScope === "CLASS" ? "TODO" : taskStatus,
        scope: taskScope,
        prodi: targetProdi,
        kelas: targetKelas,
        semester: taskSemester,
        courseId: validCourseId,
        createdById: user.id,
        members:
          taskScope === "GROUP"
            ? {
                create: [
                  { userId: user.id, role: "LEADER" },
                  ...cleanMemberIds.map((mId) => ({ userId: mId, role: "MEMBER" })),
                ],
              }
            : undefined,
        subtasks: cleanSubtasks.length > 0 ? { create: cleanSubtasks } : undefined,
      },

      include: {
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
          orderBy: { createdAt: "asc" },
        },
        ...(cleanSubtasks.length > 0
          ? {
              subtasks: {
                include: {
                  assignee: {
                    select: { id: true, name: true, username: true, avatar: true },
                  },
                },
                orderBy: [{ order: "asc" }, { createdAt: "asc" }],
              },
            }
          : {}),
        course: true,
      },
    });

    if (taskScope === "CLASS" && taskStatus !== "TODO") {
      try {
        await prisma.taskUserProgress.upsert({
          where: {
            taskId_userId: { taskId: task.id, userId: user.id },
          },
          create: {
            taskId: task.id,
            userId: user.id,
            status: taskStatus,
          },
          update: {
            status: taskStatus,
          },
        });
      } catch (progErr) {
        console.warn("[POST /api/tasks] Gagal menyimpan progres awal pembuat:", progErr);
      }
    }

    /*
     * Hanya kirim notifikasi Discord jika tugas bertipe CLASS.
     * Tugas bertipe PERSONAL bersifat privat dan TIDAK dikirim ke Discord.
     */
    if (task.scope === "CLASS") {
      const notifyProdi = task.prodi ?? user.prodi;
      const notifyKelas = task.kelas ?? user.kelas;
      const { roleIdToMention } = await resolveDiscordTaskRoute(targetGuildId, notifyProdi, notifyKelas);

      const dueDateFormatted = task.dueDate
        ? `${formatWib(task.dueDate, {
            day: "numeric",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })} WIB`
        : "Tidak ada deadline";

      const prodiNameFormatted = notifyProdi ? notifyProdi.replace(/_/g, " ") : "";

      const embedLines = [
        `### 📌 ${task.title}`,
        task.description ? `> ${task.description}\n` : "",
        `📚 **Mata Kuliah:** ${task.course ? `${formatCourseCode(task.course.code, task.course.name)} (${task.course.name})` : "Umum"}`,
        `⏰ **Deadline:** ${dueDateFormatted}`,
        `🏷️ **Tipe:** Tugas Kelas (${prodiNameFormatted} ${notifyKelas ?? "-"})`,
        `👤 **Dibuat oleh:** ${user.discordId ? `<@${user.discordId}>` : user.username}`,
      ].filter(Boolean);

      await sendDiscordNotification(targetGuildId, embedLines.join("\n"), {
        roleIdToMention,
        mentionText: `📢 Pengumuman tugas baru untuk ${prodiNameFormatted} Kelas ${notifyKelas ?? ""}!`,
        prodi: notifyProdi,
        kelas: notifyKelas,
      });

      // Notify classmates via in-app & native browser notification pipeline
      try {
        const classmates = await prisma.user.findMany({
          where: {
            id: { not: user.id },
            ...(notifyProdi ? { prodi: notifyProdi } : {}),
            ...(notifyKelas ? { kelas: notifyKelas } : {}),
          },
          select: { id: true },
          take: 200,
        });
        if (classmates.length > 0) {
          const courseLabel = task.course ? ` · ${formatCourseCode(task.course.code, task.course.name)}` : "";
          await notifyUsers({
            recipientIds: classmates.map((c) => c.id),
            actorId: user.id,
            type: "NEW_TASK",
            title: "📌 Tugas Kelas Baru",
            body: `${task.title}${courseLabel} (Deadline: ${dueDateFormatted})`,
            href: `/dashboard/tasks?taskId=${task.id}`,
          });
        }
      } catch (notifyErr) {
        console.warn("[POST /api/tasks] Gagal mengirim notifikasi ke teman sekelas:", notifyErr);
      }
    }

    // Log activity
    try {
      await prisma.taskActivity.create({
        data: {
          taskId: task.id,
          userId: user.id,
          action: 'CREATED',
          newValue: task.title,
        },
      });
    } catch (logErr) {
      console.warn('[TaskActivity] Failed to log creation:', logErr);
    }

    if (scope === "GROUP" && cleanMemberIds.length > 0) {
      const actorName = user.name || user.username || "Teman sekelas";
      await notifyUsers({
        recipientIds: cleanMemberIds,
        actorId: user.id,
        type: "GROUP_INVITE",
        title: "Tugas Kelompok Baru",
        body: `${actorName} menambahkanmu ke "${task.title}"`,
        href: `/dashboard/tasks?taskId=${task.id}`,
      });
    }

    return NextResponse.json({ task: { ...task, status: taskStatus } }, { status: 201 });
  } catch (error) {
    console.error("[POST /api/tasks]", error);

    return NextResponse.json({ error: "Gagal membuat tugas" }, { status: 500 });
  }
}
