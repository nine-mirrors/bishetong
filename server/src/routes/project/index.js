// ── 项目路由装配：按业务域拆分子路由 ──
import { Router } from 'express'
import { authenticate } from '../../middlewares/auth.js'
import coreRoutes from './core.routes.js'
import documentRoutes from './document.routes.js'
import taskbookRoutes from './taskbook.routes.js'
import guidanceRoutes from './guidance.routes.js'
import gradeRoutes from './grade.routes.js'
import signatureRoutes from './signature.routes.js'
import archiveRoutes from './archive.routes.js'

const router = Router()

router.use(authenticate)

router.use(coreRoutes)
router.use(documentRoutes)
router.use(taskbookRoutes)
router.use(guidanceRoutes)
router.use(gradeRoutes)
router.use(signatureRoutes)
router.use(archiveRoutes)

export default router
