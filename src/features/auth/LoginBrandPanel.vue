<script setup>
// ── 登录页 · 左侧品牌面板（纯展示） ──
import ParticleField from '@/shared/components/ParticleField.vue'
</script>

<template>
  <section class="brand-panel">
    <ParticleField class="login-particles" variant="dark" :density="0.00012" />
    <div class="aurora" aria-hidden="true" />
    <span class="orb orb-a" aria-hidden="true" />
    <span class="orb orb-b" aria-hidden="true" />
    <span class="orb orb-c" aria-hidden="true" />
    <div class="grid-lines" aria-hidden="true" />

    <header class="brand-top">
      <span class="brand-mark">T</span>
      <div class="brand-word">
        <strong>毕设通</strong>
        <span>THESIS OS</span>
      </div>
    </header>

    <div class="brand-main">
      <p class="eyebrow light">GRADUATION PROJECT OPERATING SYSTEM</p>
      <h1 class="brand-title">
        毕业设计<br />
        <em>全流程</em>管理
      </h1>
      <p class="brand-desc">
        从课题申请到答辩归档，把学生、导师、教务放进同一条进度线上。
        用可解释的风险评分替代事后催办。
      </p>

      <ul class="feature-list">
        <li>
          <span class="feature-index">01</span>
          <div>
            <strong>阶段推进</strong>
            <span>选题 · 开题 · 中期 · 答辩 · 归档，逐级流转</span>
          </div>
        </li>
        <li>
          <span class="feature-index">02</span>
          <div>
            <strong>里程碑协作</strong>
            <span>材料提交、导师批阅、版本与通知闭环</span>
          </div>
        </li>
        <li>
          <span class="feature-index">03</span>
          <div>
            <strong>风险预警</strong>
            <span>四因子加权，输出可解释的进度风险</span>
          </div>
        </li>
      </ul>
    </div>

    <footer class="brand-foot">
      <span>4C · 2027</span>
      <span class="dot" />
      <span>本科毕业设计</span>
    </footer>
  </section>
</template>
