// ── 项目：列表 / 详情 / 动态 / 阶段推进 / 催办 / 合规 ──
import { Router } from 'express'
import { prisma } from '../../lib/prisma.js'
import { asyncHandler } from '../../middlewares/asyncHandler.js'
import { requireRole } from '../../middlewares/auth.js'
import { HttpError } from '../../utils/httpError.js'
import { getPagination } from '../../utils/pagination.js'
import { PHASE_ORDER, ARCHIVED_PHASE } from '../../domain/project.js'
import { projectScope } from '../../domain/scope.js'
import { computeRisk } from '../../services/risk.service.js'
import { computeCompliance } from '../../services/compliance.service.js'
import { notify, writeLog } from '../../services/notification.service.js'
import {
  assertProjectAccess,
  loadProjectOrThrow,
  projectInclude,
} from '../../services/project/access.service.js'

const router = Router()

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { phase = '', status = '', keyword = '' } = req.query
    const { page, pageSize, skip, take } = getPagination(req.query)

    const keywordFilter = keyword
      ? {
          OR: [{ title: { contains: keyword } }, { student: { name: { contains: keyword } } }],
        }
      : {}

    const where = {
      ...projectScope(req.user),
      ...keywordFilter,
      ...(phase ? { currentPhase: phase } : {}),
      ...(status ? { status } : {}),
    }

    const [rows, total] = await Promise.all([
      prisma.project.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: projectInclude,
      }),
      prisma.project.count({ where }),
    ])

    const list = rows.map((project) => ({ ...project, risk: computeRisk(project) }))
    res.json({ list, total, page, pageSize })
  }),
)

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const project = await prisma.project.findUnique({
      where: { id: req.params.id },
      include: projectInclude,
    })
    if (!project) throw new HttpError(404, '项目不存在')
    assertProjectAccess(req.user, project)

    res.json({ ...project, risk: computeRisk(project) })
  }),
)

// 项目动态：聚合项目本体、里程碑、文档、指导、成绩与归档的审计留痕
router.get(
  '/:id/activity',
  asyncHandler(async (req, res) => {
    const project = await loadProjectOrThrow(req.params.id)
    assertProjectAccess(req.user, project)

    const [milestones, documents, guidance, taskBook, grade, archive] = await Promise.all([
      prisma.milestone.findMany({ where: { projectId: project.id }, select: { id: true } }),
      prisma.document.findMany({ where: { projectId: project.id }, select: { id: true } }),
      prisma.guidanceRecord.findMany({ where: { projectId: project.id }, select: { id: true } }),
      prisma.taskBook.findUnique({ where: { projectId: project.id }, select: { id: true } }),
      prisma.grade.findUnique({ where: { projectId: project.id }, select: { id: true } }),
      prisma.archive.findUnique({ where: { projectId: project.id }, select: { id: true } }),
    ])

    const targetIds = [
      project.id,
      ...milestones.map((item) => item.id),
      ...documents.map((item) => item.id),
      ...guidance.map((item) => item.id),
      ...(taskBook ? [taskBook.id] : []),
      ...(grade ? [grade.id] : []),
      ...(archive ? [archive.id] : []),
    ]

    const list = await prisma.activityLog.findMany({
      where: { targetId: { in: targetIds } },
      orderBy: { createdAt: 'desc' },
      take: 80,
      include: { user: { select: { id: true, name: true, role: true } } },
    })

    res.json({ list })
  }),
)

// 导师 / 教务推进项目阶段（只能逐级推进，不能跳跃）
router.patch(
  '/:id/phase',
  requireRole('ADVISOR', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const { phase } = req.body || {}
    if (!PHASE_ORDER.includes(phase)) throw new HttpError(400, '非法的项目阶段')
    // 归档必须由归档接口生成归档件后写入，阶段推进不能直接把项目置为已归档
    if (phase === ARCHIVED_PHASE) {
      throw new HttpError(409, '归档需通过归档接口完成，阶段推进不能直接归档')
    }

    const project = await loadProjectOrThrow(req.params.id)
    assertProjectAccess(req.user, project)

    const currentIndex = PHASE_ORDER.indexOf(project.currentPhase)
    const nextIndex = PHASE_ORDER.indexOf(phase)
    if (nextIndex !== currentIndex + 1) {
      throw new HttpError(409, `阶段只能依次推进，当前为 ${project.currentPhase}`)
    }

    const updated = await prisma.project.update({
      where: { id: project.id },
      data: { currentPhase: phase },
    })

    res.json(updated)
  }),
)

// 批量催办：向选中项目的学生发送提醒通知
router.post(
  '/remind',
  requireRole('ADVISOR', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const { projectIds } = req.body || {}
    if (!Array.isArray(projectIds) || projectIds.length === 0) {
      throw new HttpError(400, '请选择需要催办的项目')
    }
    if (projectIds.length > 50) throw new HttpError(400, '单次最多催办 50 个项目')

    const scope = req.user.role === 'ADVISOR' ? { advisorId: req.user.id } : {}
    const projects = await prisma.project.findMany({
      where: { id: { in: projectIds }, ...scope },
      select: { id: true, title: true, studentId: true },
    })
    if (projects.length === 0) throw new HttpError(404, '未找到可催办的项目')

    for (const project of projects) {
      await notify(prisma, {
        userId: project.studentId,
        type: 'REMINDER',
        title: '进度催办提醒',
        content: `导师提醒你关注《${project.title}》的里程碑进度，请及时提交材料或更新状态。`,
      })
      await writeLog(prisma, {
        userId: req.user.id,
        action: 'REMIND_PROJECT',
        targetType: 'PROJECT',
        targetId: project.id,
      })
    }

    res.json({ sent: projects.length })
  }),
)

// ── 合规检查 ──
router.get(
  '/:id/compliance',
  asyncHandler(async (req, res) => {
    const project = await prisma.project.findUnique({
      where: { id: req.params.id },
      include: {
        taskBook: true,
        guidanceRecords: true,
        milestones: true,
        documents: true,
        grade: true,
      },
    })
    if (!project) throw new HttpError(404, '项目不存在')
    assertProjectAccess(req.user, project)

    res.json(computeCompliance(project))
  }),
)

export default router
