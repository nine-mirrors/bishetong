// ── 项目访问控制与公共查询 ──
import { prisma } from '../../lib/prisma.js'
import { HttpError } from '../../utils/httpError.js'

/** 当前用户是否可访问该项目 */
export function assertProjectAccess(user, project) {
  const allowed =
    user.role === 'ADMIN' || project.studentId === user.id || project.advisorId === user.id
  if (!allowed) throw new HttpError(403, '无权访问该项目')
}

export async function loadProjectOrThrow(id) {
  const project = await prisma.project.findUnique({ where: { id } })
  if (!project) throw new HttpError(404, '项目不存在')
  return project
}

export const projectInclude = {
  topic: { select: { id: true, title: true, description: true } },
  student: { select: { id: true, name: true, studentNo: true, department: true } },
  advisor: { select: { id: true, name: true, department: true } },
  milestones: { orderBy: { dueDate: 'asc' } },
  documents: {
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      fileName: true,
      version: true,
      createdAt: true,
      parseStatus: true,
      wordCount: true,
      parsedAt: true,
    },
  },
}
