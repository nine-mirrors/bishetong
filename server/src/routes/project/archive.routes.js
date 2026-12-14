// ── 签章归档：查看 / 校验 / 生成 / 时间戳 / 下载 ──
import { Router } from 'express'
import { createHash } from 'node:crypto'
import { prisma } from '../../lib/prisma.js'
import { asyncHandler } from '../../middlewares/asyncHandler.js'
import { requireRole } from '../../middlewares/auth.js'
import { HttpError } from '../../utils/httpError.js'
import { buildArchiveHtml } from '../../services/archive.service.js'
import { createTimestamp, inspectTimestamp } from '../../services/timestamp.service.js'
import { writeProjectArchive } from '../../services/project/archive-write.service.js'
import { assertProjectAccess, loadProjectOrThrow } from '../../services/project/access.service.js'
import { ARCHIVE_SOURCE_PHASE } from '../../domain/project.js'

const router = Router()

function sha256(text) {
  return createHash('sha256').update(String(text), 'utf8').digest('hex')
}

router.get(
  '/:id/archive',
  asyncHandler(async (req, res) => {
    const project = await loadProjectOrThrow(req.params.id)
    assertProjectAccess(req.user, project)

    const archive = await prisma.archive.findUnique({ where: { projectId: project.id } })
    if (!archive) {
      res.json(null)
      return
    }
    res.json({
      id: archive.id,
      archivedAt: archive.archivedAt,
      archivedById: archive.archivedById,
      digest: archive.digest,
      algorithm: archive.digest ? 'SHA-256' : null,
      hasTimestamp: Boolean(archive.timestampToken),
      timestampedAt: archive.timestampedAt,
      tsaUrl: archive.tsaUrl,
      timestampDigest: archive.timestampDigest,
    })
  }),
)

// 校验归档件完整性：重新计算摘要并与归档时记录的值比对
router.get(
  '/:id/archive/verify',
  asyncHandler(async (req, res) => {
    const project = await loadProjectOrThrow(req.params.id)
    assertProjectAccess(req.user, project)

    const archive = await prisma.archive.findUnique({ where: { projectId: project.id } })
    if (!archive) throw new HttpError(404, '项目尚未归档')
    if (!archive.digest) {
      res.json({
        verifiable: false,
        valid: null,
        message: '该归档件生成于摘要功能上线前，无法校验',
      })
      return
    }

    const computed = sha256(archive.html)
    let timestamp = { verifiable: false, valid: null }
    if (archive.timestampToken) {
      try {
        const result = inspectTimestamp(archive.timestampToken, archive.html)
        timestamp = {
          verifiable: true,
          valid: result.valid,
          timestampedAt: result.timestampedAt,
          tsaUrl: result.tsaUrl,
          digest: result.digest,
        }
      } catch (error) {
        timestamp = { verifiable: true, valid: false, message: error.message }
      }
    }
    res.json({
      verifiable: true,
      valid: computed === archive.digest,
      algorithm: 'SHA-256',
      digest: archive.digest,
      computed,
      archivedAt: archive.archivedAt,
      timestamp,
    })
  }),
)

router.post(
  '/:id/archive',
  requireRole('ADMIN'),
  asyncHandler(async (req, res) => {
    const project = await prisma.project.findUnique({
      where: { id: req.params.id },
      include: {
        student: { select: { id: true, name: true, studentNo: true, email: true } },
        advisor: { select: { id: true, name: true, email: true } },
        topic: true,
        taskBook: true,
        milestones: { orderBy: { dueDate: 'asc' } },
        guidanceRecords: { orderBy: { weekNo: 'asc' } },
        documents: { orderBy: { createdAt: 'asc' } },
        grade: true,
        signatures: {
          orderBy: { signedAt: 'asc' },
          include: { user: { select: { name: true, role: true } } },
        },
        archive: true,
      },
    })
    if (!project) throw new HttpError(404, '项目不存在')
    if (project.archive) throw new HttpError(409, '项目已归档')
    // ARCHIVED 是阶段链末端，只允许从上一阶段（答辩）归档，避免跨阶段直写
    if (project.currentPhase !== ARCHIVE_SOURCE_PHASE) {
      throw new HttpError(
        409,
        `项目当前阶段为 ${project.currentPhase}，需完成 ${ARCHIVE_SOURCE_PHASE} 阶段后才能归档`,
      )
    }

    if (!project.grade || project.grade.status !== 'PUBLISHED') {
      throw new HttpError(409, '成绩尚未发布，不能归档')
    }
    const roles = new Set(project.signatures.map((item) => item.role))
    if (!['STUDENT', 'ADVISOR', 'ADMIN'].every((role) => roles.has(role))) {
      throw new HttpError(409, '需学生、导师与教务完成电子签名后才能归档')
    }

    const html = buildArchiveHtml(project)
    const digest = sha256(html)
    let stamp = null
    try {
      stamp = await createTimestamp(html)
    } catch (error) {
      console.warn('[archive] 时间戳申请失败：', error.message)
    }

    const archive = await writeProjectArchive({
      project,
      user: req.user,
      html,
      digest,
      stamp,
    })

    res.status(201).json({
      id: archive.id,
      archivedAt: archive.archivedAt,
      timestamped: Boolean(stamp),
      timestampedAt: archive.timestampedAt,
      tsaUrl: archive.tsaUrl,
    })
  }),
)

router.get(
  '/:id/archive/timestamp',
  asyncHandler(async (req, res) => {
    const project = await loadProjectOrThrow(req.params.id)
    assertProjectAccess(req.user, project)

    const archive = await prisma.archive.findUnique({ where: { projectId: project.id } })
    if (!archive?.timestampToken) throw new HttpError(404, '该项目尚未生成可信时间戳')

    res.setHeader('Content-Type', 'application/timestamp-reply')
    res.setHeader(
      'Content-Disposition',
      `attachment; filename*=UTF-8''${encodeURIComponent(`时间戳-${project.title}.tsr`)}`,
    )
    res.send(Buffer.from(archive.timestampToken, 'base64'))
  }),
)

router.get(
  '/:id/archive/download',
  asyncHandler(async (req, res) => {
    const project = await loadProjectOrThrow(req.params.id)
    assertProjectAccess(req.user, project)

    const archive = await prisma.archive.findUnique({ where: { projectId: project.id } })
    if (!archive) throw new HttpError(404, '项目尚未归档')

    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.setHeader(
      'Content-Disposition',
      `attachment; filename*=UTF-8''${encodeURIComponent(`归档-${project.title}.html`)}`,
    )
    res.send(archive.html)
  }),
)

export default router
