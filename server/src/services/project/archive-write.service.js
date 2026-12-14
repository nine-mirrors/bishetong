// ── 归档落库：归档件、项目状态、通知与日志同事务 ──
import { prisma } from '../../lib/prisma.js'
import { notify, writeLog } from '../notification.service.js'
import { ARCHIVED_PHASE } from '../../domain/project.js'

export function writeProjectArchive({ project, user, html, digest, stamp }) {
  return prisma.$transaction(async (tx) => {
    // 避免出现“已归档但项目未完成”的半成品
    const created = await tx.archive.create({
      data: {
        projectId: project.id,
        html,
        digest,
        timestampToken: stamp?.token || null,
        timestampDigest: stamp?.digest || null,
        timestampedAt: stamp?.timestampedAt || null,
        tsaUrl: stamp?.tsaUrl || null,
        archivedById: user.id,
      },
    })

    await tx.project.update({
      where: { id: project.id },
      data: { currentPhase: ARCHIVED_PHASE, status: 'COMPLETED' },
    })

    await notify(tx, {
      userId: project.studentId,
      type: 'SYSTEM',
      title: '毕业设计已归档',
      content: `《${project.title}》已完成签章归档，可在“签章归档”中下载归档文件。`,
    })
    await notify(tx, {
      userId: project.advisorId,
      type: 'SYSTEM',
      title: '毕业设计已归档',
      content: `《${project.title}》已完成签章归档。`,
    })
    await writeLog(tx, {
      userId: user.id,
      action: 'ARCHIVE_PROJECT',
      targetType: 'PROJECT',
      targetId: project.id,
    })

    return created
  })
}
