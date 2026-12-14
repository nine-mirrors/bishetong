// ── 项目文档：上传 / 列表 / 下载 / 正文 / 重新解析 ──
import { Router } from 'express'
import multer from 'multer'
import path from 'node:path'
import { prisma } from '../../lib/prisma.js'
import { asyncHandler } from '../../middlewares/asyncHandler.js'
import { HttpError } from '../../utils/httpError.js'
import { getOptionalPagination } from '../../utils/pagination.js'
import { saveUpload, sendUpload } from '../../services/storage.service.js'
import { parseDocument } from '../../services/document.service.js'
import {
  ALLOWED_EXTENSIONS,
  MAX_FILE_SIZE,
  assertFileSignature,
  normalizeFileName,
} from '../../config/upload.js'
import { assertProjectAccess, loadProjectOrThrow } from '../../services/project/access.service.js'

const router = Router()

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase()
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return cb(new HttpError(400, `不支持的文件类型：${ext || '未知'}`))
    }
    return cb(null, true)
  },
})

// 上传文档（学生/导师/教务均可，自动累加版本号）
router.post(
  '/:id/documents',
  upload.single('file'),
  asyncHandler(async (req, res) => {
    const project = await prisma.project.findUnique({ where: { id: req.params.id } })
    if (!project) throw new HttpError(404, '项目不存在')
    assertProjectAccess(req.user, project)
    if (!req.file) throw new HttpError(400, '请选择要上传的文件')

    const { milestoneId = '' } = req.body || {}
    if (milestoneId) {
      const milestone = await prisma.milestone.findUnique({ where: { id: milestoneId } })
      if (!milestone || milestone.projectId !== project.id) {
        throw new HttpError(400, '里程碑不属于该项目')
      }
    }

    const fileName = normalizeFileName(req.file.originalname)
    assertFileSignature(req.file.buffer, fileName)

    const stored = await saveUpload({ ...req.file, originalname: fileName })

    // 同名文件并发上传时，版本号可能同时算出同一个值；
    // 唯一约束兜底，冲突后重新读取最新版本再试。
    let document = null
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const latest = await prisma.document.aggregate({
        where: { projectId: project.id, fileName },
        _max: { version: true },
      })
      try {
        document = await prisma.document.create({
          data: {
            projectId: project.id,
            milestoneId: milestoneId || null,
            fileName,
            filePath: stored.filePath,
            version: (latest._max.version || 0) + 1,
            uploadedById: req.user.id,
          },
        })
        break
      } catch (error) {
        if (error?.code === 'P2002' && attempt < 2) continue
        throw error
      }
    }

    const parsed = await parseDocument(document)
    // 只返回前端需要的字段，避免把服务端存储路径与全文回传给客户端
    res.status(201).json({
      id: parsed.id,
      fileName: parsed.fileName,
      version: parsed.version,
      parseStatus: parsed.parseStatus,
      wordCount: parsed.wordCount,
      parsedAt: parsed.parsedAt,
      createdAt: parsed.createdAt,
    })
  }),
)

router.get(
  '/:id/documents',
  asyncHandler(async (req, res) => {
    const project = await prisma.project.findUnique({ where: { id: req.params.id } })
    if (!project) throw new HttpError(404, '项目不存在')
    assertProjectAccess(req.user, project)

    const paging = getOptionalPagination(req.query)
    const where = { projectId: project.id }

    const [list, total] = await Promise.all([
      prisma.document.findMany({
        where,
        ...(paging ? { skip: paging.skip, take: paging.take } : {}),
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          projectId: true,
          milestoneId: true,
          fileName: true,
          version: true,
          uploadedById: true,
          parseStatus: true,
          wordCount: true,
          parsedAt: true,
          createdAt: true,
          uploadedBy: { select: { id: true, name: true } },
        },
      }),
      paging ? prisma.document.count({ where }) : null,
    ])
    if (paging) {
      res.json({ list, total, page: paging.page, pageSize: paging.pageSize })
      return
    }
    res.json(list)
  }),
)

// 下载文档：必须登录且属于该项目相关人，服务端读取后以附件转发
router.get(
  '/:id/documents/:docId/download',
  asyncHandler(async (req, res) => {
    const project = await loadProjectOrThrow(req.params.id)
    assertProjectAccess(req.user, project)

    const document = await prisma.document.findFirst({
      where: { id: req.params.docId, projectId: project.id },
      select: { filePath: true, fileName: true },
    })
    if (!document) throw new HttpError(404, '文档不存在')

    await sendUpload(res, document)
  }),
)

router.get(
  '/:id/documents/:docId/content',
  asyncHandler(async (req, res) => {
    const project = await prisma.project.findUnique({ where: { id: req.params.id } })
    if (!project) throw new HttpError(404, '项目不存在')
    assertProjectAccess(req.user, project)

    const document = await prisma.document.findFirst({
      where: { id: req.params.docId, projectId: project.id },
      select: {
        id: true,
        fileName: true,
        wordCount: true,
        parseStatus: true,
        parsedAt: true,
        textContent: true,
      },
    })
    if (!document) throw new HttpError(404, '文档不存在')
    res.json({ ...document, text: document.textContent, textContent: undefined })
  }),
)

router.post(
  '/:id/documents/:docId/parse',
  asyncHandler(async (req, res) => {
    const project = await prisma.project.findUnique({ where: { id: req.params.id } })
    if (!project) throw new HttpError(404, '项目不存在')
    assertProjectAccess(req.user, project)

    const document = await prisma.document.findFirst({
      where: { id: req.params.docId, projectId: project.id },
    })
    if (!document) throw new HttpError(404, '文档不存在')

    const parsed = await parseDocument(document)
    res.json({
      id: parsed.id,
      fileName: parsed.fileName,
      wordCount: parsed.wordCount,
      parseStatus: parsed.parseStatus,
      parsedAt: parsed.parsedAt,
    })
  }),
)

export default router
