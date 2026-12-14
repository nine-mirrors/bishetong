// ── 评阅与答辩成绩：查看 / 录入 / 发布 ──
import { Router } from 'express'
import { prisma } from '../../lib/prisma.js'
import { asyncHandler } from '../../middlewares/asyncHandler.js'
import { requireRole } from '../../middlewares/auth.js'
import { assertProjectAccess, loadProjectOrThrow } from '../../services/project/access.service.js'
import { saveProjectGrade, publishProjectGrade } from '../../services/project/grade.service.js'

const router = Router()

router.get(
  '/:id/grade',
  asyncHandler(async (req, res) => {
    const project = await loadProjectOrThrow(req.params.id)
    assertProjectAccess(req.user, project)
    const grade = await prisma.grade.findUnique({ where: { projectId: project.id } })
    // 学生只能看到已发布的成绩
    if (grade && req.user.role === 'STUDENT' && grade.status !== 'PUBLISHED') {
      return res.json(null)
    }
    return res.json(grade)
  }),
)

router.put(
  '/:id/grade',
  requireRole('ADVISOR', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const project = await loadProjectOrThrow(req.params.id)
    assertProjectAccess(req.user, project)
    const grade = await saveProjectGrade({
      project,
      user: req.user,
      payload: req.body || {},
    })
    res.json(grade)
  }),
)

router.post(
  '/:id/grade/publish',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const project = await loadProjectOrThrow(req.params.id)
    const updated = await publishProjectGrade({ project, user: req.user })
    res.json(updated)
  }),
)

export default router
