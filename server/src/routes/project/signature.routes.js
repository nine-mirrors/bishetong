// ── 电子签章：查看 / 手写签名 ──
import { Router } from 'express'
import { prisma } from '../../lib/prisma.js'
import { asyncHandler } from '../../middlewares/asyncHandler.js'
import { HttpError } from '../../utils/httpError.js'
import { getOptionalPagination } from '../../utils/pagination.js'
import { notify, writeLog } from '../../services/notification.service.js'
import { assertProjectAccess, loadProjectOrThrow } from '../../services/project/access.service.js'
import { ARCHIVED_PHASE } from '../../domain/project.js'

const router = Router()

router.get(
  '/:id/signatures',
  asyncHandler(async (req, res) => {
    const project = await loadProjectOrThrow(req.params.id)
    assertProjectAccess(req.user, project)

    const paging = getOptionalPagination(req.query)
    const where = { projectId: project.id }

    const [list, total] = await Promise.all([
      prisma.signature.findMany({
        where,
        ...(paging ? { skip: paging.skip, take: paging.take } : {}),
        orderBy: { signedAt: 'asc' },
        include: { user: { select: { id: true, name: true, role: true } } },
      }),
      paging ? prisma.signature.count({ where }) : null,
    ])
    if (paging) {
      res.json({ list, total, page: paging.page, pageSize: paging.pageSize })
      return
    }
    res.json(list)
  }),
)

router.post(
  '/:id/signatures',
  asyncHandler(async (req, res) => {
    const { imageData } = req.body || {}
    if (!imageData || !String(imageData).startsWith('data:image/png;base64,')) {
      throw new HttpError(400, '签名图片格式不正确')
    }
    if (String(imageData).length > 400000) {
      throw new HttpError(400, '签名图片过大，请重新签署')
    }

    const project = await loadProjectOrThrow(req.params.id)
    assertProjectAccess(req.user, project)
    if (project.currentPhase === ARCHIVED_PHASE) {
      throw new HttpError(409, '项目已归档，不能再修改签名')
    }

    const signature = await prisma.signature.upsert({
      where: { projectId_userId: { projectId: project.id, userId: req.user.id } },
      create: {
        projectId: project.id,
        userId: req.user.id,
        role: req.user.role,
        imageData: String(imageData),
      },
      update: {
        imageData: String(imageData),
        role: req.user.role,
        signedAt: new Date(),
      },
    })

    const counterpart = req.user.role === 'STUDENT' ? project.advisorId : project.studentId
    await notify(prisma, {
      userId: counterpart,
      type: 'SYSTEM',
      title: '项目新增电子签名',
      content: `《${project.title}》已完成一次电子签名，可在“签章归档”中查看。`,
    })
    await writeLog(prisma, {
      userId: req.user.id,
      action: 'SIGN_PROJECT',
      targetType: 'PROJECT',
      targetId: project.id,
    })

    res.json(signature)
  }),
)

export default router
