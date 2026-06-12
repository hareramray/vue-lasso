export const STYLE_ID = 'vue-lasso-styles'

const CSS = `
.lasso-area{position:relative;-webkit-touch-callout:none}
.lasso-active{cursor:var(--lasso-cursor,crosshair);-webkit-user-select:none;user-select:none}
.lasso-overlay{position:absolute;left:0;top:0;overflow:visible;pointer-events:none;z-index:var(--lasso-z-index,999)}
.lasso-path{fill:var(--lasso-fill,rgba(82,143,255,.12));stroke:var(--lasso-stroke,#528fff);stroke-width:var(--lasso-stroke-width,1.5);stroke-dasharray:var(--lasso-dash,5 4);stroke-linejoin:round;stroke-linecap:round;animation:lasso-ants var(--lasso-ants-speed,.5s) linear infinite}
@keyframes lasso-ants{to{stroke-dashoffset:-9}}
@media (prefers-reduced-motion:reduce){.lasso-path{animation:none}}
.lasso-image{position:relative;display:inline-block;line-height:0;-webkit-touch-callout:none}
.lasso-image>img{display:block;max-width:100%;-webkit-user-drag:none;-webkit-user-select:none;user-select:none}
.lasso-image .lasso-overlay{width:100%;height:100%}
`

/** Inject the (tiny) base stylesheet once per document. SSR-safe. */
export function injectStyles(): void {
  if (typeof document === 'undefined') return
  if (document.getElementById(STYLE_ID)) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = CSS
  document.head.appendChild(style)
}
