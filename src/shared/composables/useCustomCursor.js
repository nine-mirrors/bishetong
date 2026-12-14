// ── 项目专属鼠标指针行为：跟随、状态识别、涟漪与标签 ──
import { onBeforeUnmount, onMounted, ref } from 'vue'

export function useCustomCursor() {
  // ── 项目专属鼠标指针：原生箭头造型 + 玉石配色 + 状态反馈 + 跟随柔光 ──

  const enabled = ref(false)
  const layer = ref(null)
  const aura = ref(null)
  const ring = ref(null)
  const labelEl = ref(null)
  const label = ref('')

  let raf = 0
  let busyTimer = 0
  let leftTimer = 0
  let started = false
  let visible = false
  let lastHoverTarget = null

  const target = { x: 0, y: 0 }
  const ringPos = { x: 0, y: 0 }
  const dotPos = { x: 0, y: 0 }
  const auraPos = { x: 0, y: 0 }

  const flags = {
    pointer: false,
    text: false,
    disabled: false,
    drag: false,
    loading: false,
    left: false,
    right: false,
    middle: false,
  }

  function applyPosition(element, x, y) {
    element.style.transform = `translate3d(${x}px, ${y}px, 0)`
  }

  function render() {
    raf = 0
    ringPos.x += (target.x - ringPos.x) * 0.28
    ringPos.y += (target.y - ringPos.y) * 0.28
    dotPos.x += (target.x - dotPos.x) * 0.62
    dotPos.y += (target.y - dotPos.y) * 0.62
    auraPos.x += (target.x - auraPos.x) * 0.1
    auraPos.y += (target.y - auraPos.y) * 0.1

    if (ring.value) applyPosition(ring.value, ringPos.x, ringPos.y)
    if (aura.value) applyPosition(aura.value, auraPos.x, auraPos.y)

    if (labelEl.value) {
      const lx = Math.min(window.innerWidth - 96, dotPos.x + 18)
      const ly = Math.min(window.innerHeight - 30, dotPos.y + 18)
      applyPosition(labelEl.value, lx, ly)
    }

    // 指针静止后（位置已收敛）暂停逐帧渲染，避免空闲时持续占用主线程
    const settled =
      Math.abs(target.x - ringPos.x) < 0.1 &&
      Math.abs(target.y - ringPos.y) < 0.1 &&
      Math.abs(target.x - auraPos.x) < 0.1 &&
      Math.abs(target.y - auraPos.y) < 0.1
    if (visible && !settled) raf = requestAnimationFrame(render)
  }

  function startRender() {
    if (!raf && visible) raf = requestAnimationFrame(render)
  }

  function syncPositions() {
    ringPos.x = dotPos.x = auraPos.x = target.x
    ringPos.y = dotPos.y = auraPos.y = target.y
  }

  function paintInstant() {
    if (ring.value) applyPosition(ring.value, ringPos.x, ringPos.y)
    if (aura.value) applyPosition(aura.value, auraPos.x, auraPos.y)
    if (labelEl.value) {
      applyPosition(
        labelEl.value,
        Math.min(window.innerWidth - 96, target.x + 18),
        Math.min(window.innerHeight - 30, target.y + 18),
      )
    }
  }

  function show() {
    if (!layer.value || visible) return
    visible = true
    layer.value.style.opacity = '1'
    startRender()
  }

  function hide() {
    if (!layer.value) return
    visible = false
    layer.value.style.opacity = '0'
  }

  function resolveLabel() {
    if (flags.right) return 'R-CLICK'
    if (flags.middle) return 'M-CLICK'
    if (flags.left) return 'CLICK'
    if (flags.loading) return 'LOADING'
    if (flags.disabled && !flags.text) return 'LOCKED'
    if (flags.drag) return 'DRAG'
    if (flags.pointer && !flags.text) return 'OPEN'
    return ''
  }

  function applyState() {
    const element = layer.value
    if (!element) return
    const isText = flags.text
    const isDisabled = flags.disabled && !isText
    const isPointer = flags.pointer && !isText && !isDisabled

    element.classList.toggle(
      'is-pointer',
      isPointer && !flags.loading && !flags.right && !flags.middle,
    )
    element.classList.toggle('is-text', isText)
    element.classList.toggle('is-loading', flags.loading)
    element.classList.toggle('is-right', flags.right)
    element.classList.toggle('is-middle', flags.middle)
    element.classList.toggle('is-disabled', isDisabled)
    element.classList.toggle('is-drag', flags.drag && !isText)

    const next = resolveLabel()
    label.value = next
    element.classList.toggle('has-label', Boolean(next))
  }

  function updateHover(element) {
    if (!(element instanceof Element)) return
    flags.text = Boolean(
      element.closest(
        'textarea, [contenteditable="true"], input:not([type]), input[type="text"], input[type="email"], input[type="password"], input[type="search"], input[type="number"], input[type="url"], input[type="tel"]',
      ),
    )
    flags.disabled = Boolean(
      element.closest('button:disabled, [aria-disabled="true"], .is-disabled'),
    )
    flags.drag = Boolean(
      element.closest('[draggable="true"], .el-slider__button, .el-slider__runway'),
    )
    flags.pointer = Boolean(
      element.closest(
        'a, button, label, select, [role="button"], [role="tab"], .nav-item, .quick-chip, .result-row, .search-trigger, .icon-btn, .el-select__wrapper, .el-switch, .el-tabs__item',
      ),
    )
    applyState()
  }

  function detectBusy() {
    if (!visible || !layer.value) return
    const maskBusy = [...document.querySelectorAll('.el-loading-mask')].some(
      (item) => item.offsetParent !== null && getComputedStyle(item).display !== 'none',
    )
    flags.loading = Boolean(
      maskBusy ||
      document.querySelector('.route-progress.active, .el-button.is-loading, [aria-busy="true"]'),
    )
    applyState()
  }

  function onMouseMove(event) {
    if (!enabled.value) return
    document.documentElement.classList.add('has-custom-cursor')
    target.x = event.clientX
    target.y = event.clientY

    // 仅在命中的元素变化时重新计算状态，避免每次移动都做 6 次 closest 遍历
    if (event.target !== lastHoverTarget) {
      lastHoverTarget = event.target
      updateHover(event.target)
    }

    if (!started) {
      started = true
      syncPositions()
    }

    if (!visible) {
      syncPositions()
      paintInstant()
    }

    show()
    startRender()
  }

  function spawnRipple(event, button) {
    if (!layer.value) return
    const ripple = document.createElement('span')
    ripple.className = 'cursor-ripple'
    if (button === 2) ripple.classList.add('ripple-right')
    if (button === 1) ripple.classList.add('ripple-middle')
    ripple.style.left = `${event.clientX}px`
    ripple.style.top = `${event.clientY}px`
    layer.value.appendChild(ripple)
    setTimeout(() => ripple.remove(), 620)
  }

  function onMouseDown(event) {
    if (!enabled.value) return
    if (event.button === 0) {
      flags.left = true
      clearTimeout(leftTimer)
      leftTimer = window.setTimeout(() => {
        flags.left = false
        applyState()
      }, 420)
    }
    if (event.button === 2) flags.right = true
    if (event.button === 1) flags.middle = true
    layer.value?.classList.add('is-pressed')
    applyState()
    spawnRipple(event, event.button)
  }

  function onMouseUp() {
    clearTimeout(leftTimer)
    flags.left = false
    flags.right = false
    flags.middle = false
    layer.value?.classList.remove('is-pressed')
    applyState()
  }

  function onContextMenu() {
    // 右键菜单打开后收起右键状态，避免指针标签长时间停留
    setTimeout(() => {
      flags.right = false
      applyState()
    }, 260)
  }

  function onMouseOut(event) {
    if (!event.relatedTarget) hide()
  }

  function onWindowBlur() {
    flags.left = false
    flags.right = false
    flags.middle = false
    layer.value?.classList.remove('is-pressed')
    applyState()
    hide()
    document.documentElement.classList.remove('has-custom-cursor')
  }

  onMounted(() => {
    if (!window.matchMedia('(pointer: fine)').matches) return
    // 用户偏好减少动态效果时，保留系统原生指针
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    enabled.value = true

    window.addEventListener('mousemove', onMouseMove, { passive: true })
    window.addEventListener('mousedown', onMouseDown, { passive: true })
    window.addEventListener('mouseup', onMouseUp, { passive: true })
    window.addEventListener('contextmenu', onContextMenu, { passive: true })
    window.addEventListener('mouseout', onMouseOut, { passive: true })
    window.addEventListener('blur', onWindowBlur)

    busyTimer = window.setInterval(detectBusy, 350)
  })

  onBeforeUnmount(() => {
    cancelAnimationFrame(raf)
    clearInterval(busyTimer)
    clearTimeout(leftTimer)
    document.documentElement.classList.remove('has-custom-cursor')
    window.removeEventListener('mousemove', onMouseMove)
    window.removeEventListener('mousedown', onMouseDown)
    window.removeEventListener('mouseup', onMouseUp)
    window.removeEventListener('contextmenu', onContextMenu)
    window.removeEventListener('mouseout', onMouseOut)
    window.removeEventListener('blur', onWindowBlur)
  })

  return { enabled, layer, aura, ring, labelEl, label }
}
