// ── 任务书：查看 / 下达 / 学生确认 ──
import { Router } from 'express'
import { prisma } from '../../lib/prisma.js'
import { asyncHandler } from '../../middlewares/asyncHandler.js'
import { requireRole } from '../../middlewares/auth.js'
import { HttpError } from '../../utils/httpError.js'
import { notify, writeLog } from '../../services/notification.service.js'
import { assertProjectAccess, loadProjectOrThrow } from '../../services/project/access.service.js'

const router = Router()

router.get(
  '/:id/taskbook',
  asyncHandler(async (req, res) => {
    const project = await loadProjectOrThrow(req.params.id)
    assertProjectAccess(req.user, project)
    const taskBook = await prisma.taskBook.findUnique({ where: { projectId: project.id } })
    res.json(taskBook)
  }),
)

router.put(
  '/:id/taskbook',
  requireRole('ADVISOR', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const { content, requirements = '' } = req.body || {}
    if (!content || String(content).trim().length < 20) {
      throw new HttpError(400, '任务书内容至少 20 个字')
    }

    const project = await loadProjectOrThrow(req.params.id)
    assertProjectAccess(req.user, project)

    const taskBook = await prisma.taskBook.upsert({
      where: { projectId: project.id },
      create: {
        projectId: project.id,
        content: String(content).trim(),
        requirements: String(requirements).trim() || null,
        status: 'ISSUED',
        issuedAt: new Date(),
      },
      update: {
        content: String(content).trim(),
        requirements: String(requirements).trim() || null,
        status: 'ISSUED',
        issuedAt: new Date(),
        confirmedAt: null,
      },
    })

    await notify(prisma, {
      userId: project.studentId,
      type: 'SYSTEM',
      title: '导师已下达任务书',
      content: `《${project.title}》的任务书已下达，请查看并确认。`,
    })
    await writeLog(prisma, {
      userId: req.user.id,
      action: 'ISSUE_TASKBOOK',
      targetType: 'PROJECT',
      targetId: project.id,
    })

    res.json(taskBook)
  }),
)

router.post(
  '/:id/taskbook/confirm',
  requireRole('STUDENT'),
  asyncHandler(async (req, res) => {
    const project = await loadProjectOrThrow(req.params.id)
    if (project.studentId !== req.user.id) throw new HttpError(403, '只能确认自己的任务书')

    const taskBook = await prisma.taskBook.findUnique({ where: { projectId: project.id } })
    if (!taskBook || taskBook.status !== 'ISSUED') {
      throw new HttpError(409, '任务书尚未下达或已确认')
    }

    const updated = await prisma.taskBook.update({
      where: { projectId: project.id },
      data: { status: 'CONFIRMED', confirmedAt: new Date() },
    })

    await notify(prisma, {
      userId: project.advisorId,
      type: 'SYSTEM',
      title: '学生已确认任务书',
      content: `《${project.title}》的任务书已由学生确认。`,
    })
    await writeLog(prisma, {
      userId: req.user.id,
      action: 'CONFIRM_TASKBOOK',
      targetType: 'PROJECT',
      targetId: project.id,
    })

    res.json(updated)
  }),
)

export default router
