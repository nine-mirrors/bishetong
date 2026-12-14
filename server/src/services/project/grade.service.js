// ── 成绩录入与发布 ──
import { prisma } from '../../lib/prisma.js'
import { HttpError } from '../../utils/httpError.js'
import { computeFinalScore, gradeLevel } from '../../domain/grading.js'
import { notify, writeLog } from '../notification.service.js'

function parseScore(value, label) {
  if (value === undefined || value === null || value === '') return null
  const number = Number(value)
  if (Number.isNaN(number) || number < 0 || number > 100) {
    throw new HttpError(400, `${label}需在 0—100 之间`)
  }
  return Number(number.toFixed(1))
}

export async function saveProjectGrade({ project, user, payload = {} }) {
  const existing = await prisma.grade.findUnique({ where: { projectId: project.id } })
  if (existing?.status === 'PUBLISHED') {
    throw new HttpError(409, '成绩已发布，不能修改')
  }

  const advisorScore = parseScore(payload.advisorScore, '导师评分')
  const reviewerScore = parseScore(payload.reviewerScore, '评阅评分')
  const defenseScore = parseScore(payload.defenseScore, '答辩评分')
  const plagiarismRate = parseScore(payload.plagiarismRate, '查重率')
  if (plagiarismRate !== null && plagiarismRate > 100) {
    throw new HttpError(400, '查重率需在 0—100 之间')
  }

  const finalScore = computeFinalScore({ advisorScore, reviewerScore, defenseScore })
  const data = {
    advisorScore,
    reviewerScore,
    defenseScore,
    plagiarismRate,
    finalScore,
    level: gradeLevel(finalScore),
    defenseGroup: payload.defenseGroup?.trim() || null,
    defenseLocation: payload.defenseLocation?.trim() || null,
    defenseAt: payload.defenseAt ? new Date(payload.defenseAt) : null,
  }

  const grade = await prisma.grade.upsert({
    where: { projectId: project.id },
    create: { projectId: project.id, ...data },
    update: data,
  })

  await writeLog(prisma, {
    userId: user.id,
    action: 'SAVE_GRADE',
    targetType: 'PROJECT',
    targetId: project.id,
  })

  return grade
}

export async function publishProjectGrade({ project, user }) {
  const grade = await prisma.grade.findUnique({ where: { projectId: project.id } })
  if (!grade) throw new HttpError(404, '尚未录入成绩')
  if (grade.finalScore === null) throw new HttpError(409, '三项评分未齐全，不能发布')
  if (grade.status === 'PUBLISHED') throw new HttpError(409, '成绩已发布')

  const updated = await prisma.grade.update({
    where: { projectId: project.id },
    data: { status: 'PUBLISHED', publishedAt: new Date() },
  })

  await notify(prisma, {
    userId: project.studentId,
    type: 'SYSTEM',
    title: '毕业设计成绩已发布',
    content: `《${project.title}》总评 ${updated.finalScore} 分（${updated.level}），请查看。`,
  })
  await writeLog(prisma, {
    userId: user.id,
    action: 'PUBLISH_GRADE',
    targetType: 'PROJECT',
    targetId: project.id,
  })

  return updated
}
