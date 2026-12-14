// ── 指导记录：查看 / 学生提交 / 导师反馈 ──
import { Router } from 'express'
import { prisma } from '../../lib/prisma.js'
import { asyncHandler } from '../../middlewares/asyncHandler.js'
import { requireRole } from '../../middlewares/auth.js'
import { HttpError } from '../../utils/httpError.js'
import { getOptionalPagination } from '../../utils/pagination.js'
import { notify, writeLog } from '../../services/notification.service.js'
import { assertProjectAccess, loadProjectOrThrow } from '../../services/project/access.service.js'

const router = Router()

router.get(
  '/:id/guidance',
  asyncHandler(async (req, res) => {
    const project = await loadProjectOrThrow(req.params.id)
    assertProjectAccess(req.user, project)

    const paging = getOptionalPagination(req.query)
    const where = { projectId: project.id }

    const [list, total] = await Promise.all([
      prisma.guidanceRecord.findMany({
        where,
        ...(paging ? { skip: paging.skip, take: paging.take } : {}),
        orderBy: { weekNo: 'desc' },
        include: { student: { select: { id: true, name: true } } },
      }),
      paging ? prisma.guidanceRecord.count({ where }) : null,
    ])
    if (paging) {
      res.json({ list, total, page: paging.page, pageSize: paging.pageSize })
      return
    }
    res.json(list)
  }),
)

router.post(
  '/:id/guidance',
  requireRole('STUDENT'),
  asyncHandler(async (req, res) => {
    const { weekNo, content } = req.body || {}
    const week = Number(weekNo)
    if (!Number.isInteger(week) || week < 1 || week > 30) {
      throw new HttpError(400, '周次需在 1—30 之间')
    }
    if (!content || String(content).trim().length < 10) {
      throw new HttpError(400, '指导记录内容至少 10 个字')
    }

    const project = await loadProjectOrThrow(req.params.id)
    if (project.studentId !== req.user.id) throw new HttpError(403, '只能提交自己的指导记录')

    const exists = await prisma.guidanceRecord.findUnique({
      where: { projectId_weekNo: { projectId: project.id, weekNo: week } },
    })
    if (exists) throw new HttpError(409, `第 ${week} 周已有指导记录`)

    const record = await prisma.guidanceRecord.create({
      data: {
        projectId: project.id,
        studentId: req.user.id,
        weekNo: week,
        content: String(content).trim(),
      },
    })

    await notify(prisma, {
      userId: project.advisorId,
      type: 'SYSTEM',
      title: '学生提交了指导记录',
      content: `《${project.title}》第 ${week} 周指导记录已提交，请查看并回复。`,
    })
    await writeLog(prisma, {
      userId: req.user.id,
      action: 'SUBMIT_GUIDANCE',
      targetType: 'PROJECT',
      targetId: project.id,
    })

    res.status(201).json(record)
  }),
)

router.put(
  '/:id/guidance/:recordId/feedback',
  requireRole('ADVISOR', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const { feedback } = req.body || {}
    if (!feedback || String(feedback).trim().length < 5) {
      throw new HttpError(400, '指导反馈至少 5 个字')
    }

    const project = await loadProjectOrThrow(req.params.id)
    assertProjectAccess(req.user, project)

    const record = await prisma.guidanceRecord.findUnique({ where: { id: req.params.recordId } })
    if (!record || record.projectId !== project.id) throw new HttpError(404, '指导记录不存在')

    const updated = await prisma.guidanceRecord.update({
      where: { id: record.id },
      data: { feedback: String(feedback).trim(), feedbackAt: new Date() },
    })

    await notify(prisma, {
      userId: project.studentId,
      type: 'SYSTEM',
      title: '导师回复了指导记录',
      content: `《${project.title}》第 ${record.weekNo} 周指导记录已收到导师反馈。`,
    })
    await writeLog(prisma, {
      userId: req.user.id,
      action: 'REVIEW_GUIDANCE',
      targetType: 'GUIDANCE',
      targetId: record.id,
    })

    res.json(updated)
  }),
)

export default router
