/**
 * perry-vue — Vue 3 + Pinia compatible API for Perry native desktop apps.
 *
 * This package acts as a drop-in replacement for `vue`, `pinia`, and
 * `vue-demi` when used with Perry's `packageAliases` mechanism:
 *
 *   "perry": {
 *     "packageAliases": {
 *       "vue":      "perry-vue",
 *       "pinia":    "perry-vue",
 *       "vue-demi": "perry-vue"
 *     }
 *   }
 *
 * Phase 1: synchronous reconciler, no Concurrent Mode, no Suspense.
 */

import {
  App,
  VStack, HStack, ZStack,
  Text, Button, TextField, SecureField,
  Toggle, Slider, Spacer, Divider,
  Image, ImageFile,
  Picker, Form, LazyVStack,
  State,
  widgetAddChild, widgetClearChildren, widgetSetHidden,
  textSetColor, textSetFontSize, textSetFontFamily,
  buttonSetBordered,
  widgetSetBackgroundColor, widgetSetCornerRadius,
  widgetSetEdgeInsets, widgetSetWidth, widgetSetHeight,
} from "perry/ui"

// ─── CSS className Support ──────────────────────────────────────────────────

let _cssVars: Record<string, string> = {}
let _classStyles: Record<string, any> = {}

export function loadStylesheet(cssText: string): void {
  _parseCss(cssText)
}

function _parseColorValue(colorStr: string): number[] {
  if (colorStr === "transparent") return [0, 0, 0, 0]
  if (colorStr === "white") return [1, 1, 1, 1]
  if (colorStr === "black") return [0, 0, 0, 1]
  if (colorStr === "inherit" || colorStr === "currentColor") return [0, 0, 0, 1]
  if (colorStr.startsWith("#") && colorStr.length === 4) {
    const r = parseInt(colorStr.substring(1, 2) + colorStr.substring(1, 2), 16) / 255
    const g = parseInt(colorStr.substring(2, 3) + colorStr.substring(2, 3), 16) / 255
    const b = parseInt(colorStr.substring(3, 4) + colorStr.substring(3, 4), 16) / 255
    return [r, g, b, 1.0]
  }
  if (colorStr.startsWith("#") && colorStr.length === 7) {
    const r = parseInt(colorStr.substring(1, 3), 16) / 255
    const g = parseInt(colorStr.substring(3, 5), 16) / 255
    const b = parseInt(colorStr.substring(5, 7), 16) / 255
    return [r, g, b, 1.0]
  }
  if (colorStr.startsWith("#") && colorStr.length === 9) {
    const r = parseInt(colorStr.substring(1, 3), 16) / 255
    const g = parseInt(colorStr.substring(3, 5), 16) / 255
    const b = parseInt(colorStr.substring(5, 7), 16) / 255
    const a = parseInt(colorStr.substring(7, 9), 16) / 255
    return [r, g, b, a]
  }
  if (colorStr.startsWith("rgba(") && colorStr.endsWith(")")) {
    const inner = colorStr.substring(5, colorStr.length - 1)
    const parts = inner.split(",")
    if (parts.length >= 4) {
      return [
        parseFloat(parts[0].trim()) / 255,
        parseFloat(parts[1].trim()) / 255,
        parseFloat(parts[2].trim()) / 255,
        parseFloat(parts[3].trim())
      ]
    }
  }
  if (colorStr.startsWith("rgb(") && colorStr.endsWith(")")) {
    const inner = colorStr.substring(4, colorStr.length - 1)
    const parts = inner.split(",")
    if (parts.length >= 3) {
      return [
        parseFloat(parts[0].trim()) / 255,
        parseFloat(parts[1].trim()) / 255,
        parseFloat(parts[2].trim()) / 255,
        1.0
      ]
    }
  }
  return [0, 0, 0, 1]
}

function _parseSize(val: string): number {
  const trimmed = val.trim()
  if (trimmed.endsWith("rem")) return parseFloat(trimmed) * 16
  if (trimmed.endsWith("em")) return parseFloat(trimmed) * 16
  if (trimmed.endsWith("px")) return parseFloat(trimmed)
  if (trimmed.endsWith("%")) return parseFloat(trimmed)
  if (trimmed.endsWith("vh") || trimmed.endsWith("vw")) return 0
  const n = parseFloat(trimmed)
  if (n === n) return n
  return 0
}

function _parseFontWeight(val: string): number {
  if (val === "bold" || val === "700" || val === "800" || val === "900") return 1.0
  if (val === "600") return 0.8
  if (val === "500") return 0.5
  return 0.0
}

function _resolveVars(value: string): string {
  let result = value
  let safety = 0
  while (result.indexOf("var(") !== -1 && safety < 10) {
    safety += 1
    const start = result.indexOf("var(")
    let depth = 0
    let end = start
    for (let i = start; i < result.length; i++) {
      if (result[i] === "(") depth += 1
      if (result[i] === ")") {
        depth -= 1
        if (depth === 0) { end = i; break }
      }
    }
    const varExpr = result.substring(start + 4, end)
    const commaIdx = varExpr.indexOf(",")
    let varName = varExpr.trim()
    let fallback = ""
    if (commaIdx !== -1) {
      varName = varExpr.substring(0, commaIdx).trim()
      fallback = varExpr.substring(commaIdx + 1).trim()
    }
    const resolved = _cssVars[varName] !== undefined ? _cssVars[varName] : fallback
    result = result.substring(0, start) + resolved + result.substring(end + 1)
  }
  return result
}

function _parseCss(cssText: string): void {
  let css = ""
  let inComment = false
  for (let i = 0; i < cssText.length; i++) {
    if (!inComment && i + 1 < cssText.length && cssText[i] === "/" && cssText[i + 1] === "*") {
      inComment = true; i += 1; continue
    }
    if (inComment && i + 1 < cssText.length && cssText[i] === "*" && cssText[i + 1] === "/") {
      inComment = false; i += 1; continue
    }
    if (!inComment) css = css + cssText[i]
  }
  let pos = 0
  while (pos < css.length) {
    while (pos < css.length && (css[pos] === " " || css[pos] === "\n" || css[pos] === "\r" || css[pos] === "\t")) pos++
    if (pos >= css.length) break
    if (css[pos] === "@") {
      const directive = css.substring(pos, pos + 7)
      if (directive.startsWith("@import") || directive.startsWith("@charse")) {
        while (pos < css.length && css[pos] !== ";" && css[pos] !== "\n") pos++
        if (pos < css.length) pos++
        continue
      }
      if (directive.startsWith("@media ") || directive.startsWith("@media(")) {
        let braceDepth = 0
        while (pos < css.length) {
          if (css[pos] === "{") braceDepth += 1
          if (css[pos] === "}") { braceDepth -= 1; if (braceDepth === 0) { pos++; break } }
          pos++
        }
        continue
      }
    }
    const braceStart = css.indexOf("{", pos)
    if (braceStart === -1) break
    const selector = css.substring(pos, braceStart).trim()
    let braceEnd = braceStart + 1
    let depth = 1
    while (braceEnd < css.length && depth > 0) {
      if (css[braceEnd] === "{") depth++
      if (css[braceEnd] === "}") depth--
      braceEnd++
    }
    const body = css.substring(braceStart + 1, braceEnd - 1).trim()
    pos = braceEnd
    if (selector === ":root") { _parseRootVars(body); continue }
    if (selector.indexOf(":") !== -1) continue
    if (selector.indexOf(".") === -1) continue
    const selectorParts = selector.split(",")
    for (let s = 0; s < selectorParts.length; s++) {
      let sel = selectorParts[s].trim()
      if (sel.indexOf(" ") !== -1) continue
      if (sel.indexOf(">") !== -1) continue
      const dotIdx = sel.indexOf(".")
      if (dotIdx === -1) continue
      const className = sel.substring(dotIdx + 1)
      if (className === "") continue
      _parseClassDeclarations(className, body)
    }
  }
}

function _parseRootVars(body: string): void {
  const decls = body.split(";")
  for (let i = 0; i < decls.length; i++) {
    const decl = decls[i].trim()
    if (decl === "") continue
    const colonIdx = decl.indexOf(":")
    if (colonIdx === -1) continue
    const prop = decl.substring(0, colonIdx).trim()
    const val = decl.substring(colonIdx + 1).trim()
    if (prop.startsWith("--")) { _cssVars[prop] = _resolveVars(val) }
  }
}

function _parseClassDeclarations(className: string, body: string): void {
  const existing = _classStyles[className] !== undefined ? _classStyles[className] : {}
  const decls = body.split(";")
  for (let i = 0; i < decls.length; i++) {
    const decl = decls[i].trim()
    if (decl === "") continue
    const colonIdx = decl.indexOf(":")
    if (colonIdx === -1) continue
    const prop = decl.substring(0, colonIdx).trim()
    let val = _resolveVars(decl.substring(colonIdx + 1).trim())
    if (prop === "background-color" || prop === "background") {
      if (val.indexOf("gradient") !== -1 || val.indexOf("url(") !== -1) continue
      existing.backgroundColor = _parseColorValue(val)
    } else if (prop === "color") { existing.color = _parseColorValue(val)
    } else if (prop === "font-size") { existing.fontSize = _parseSize(val)
    } else if (prop === "font-family") {
      const firstFont = val.split(",")[0].trim()
      existing.fontFamily = firstFont.replace(/^['"]|['"]$/g, "")
    } else if (prop === "font-weight") { existing.fontWeight = _parseFontWeight(val)
    } else if (prop === "border-radius") { existing.borderRadius = _parseSize(val)
    } else if (prop === "border-color") { existing.borderColor = _parseColorValue(val)
    } else if (prop === "border-width") { existing.borderWidth = _parseSize(val)
    } else if (prop === "border") {
      const borderParts = val.split(" ")
      if (borderParts.length >= 1) existing.borderWidth = _parseSize(borderParts[0])
      if (borderParts.length >= 3) existing.borderColor = _parseColorValue(borderParts[2])
    } else if (prop === "padding") {
      const pParts = val.split(" ").filter((p: string) => p !== "")
      if (pParts.length === 1) {
        const v = _parseSize(pParts[0])
        existing.paddingTop = v; existing.paddingRight = v; existing.paddingBottom = v; existing.paddingLeft = v
      } else if (pParts.length === 2) {
        existing.paddingTop = _parseSize(pParts[0]); existing.paddingBottom = _parseSize(pParts[0])
        existing.paddingRight = _parseSize(pParts[1]); existing.paddingLeft = _parseSize(pParts[1])
      } else if (pParts.length === 4) {
        existing.paddingTop = _parseSize(pParts[0]); existing.paddingRight = _parseSize(pParts[1])
        existing.paddingBottom = _parseSize(pParts[2]); existing.paddingLeft = _parseSize(pParts[3])
      }
    } else if (prop === "padding-top") { existing.paddingTop = _parseSize(val)
    } else if (prop === "padding-right") { existing.paddingRight = _parseSize(val)
    } else if (prop === "padding-bottom") { existing.paddingBottom = _parseSize(val)
    } else if (prop === "padding-left") { existing.paddingLeft = _parseSize(val)
    } else if (prop === "width") { existing.width = _parseSize(val)
    } else if (prop === "height") { existing.height = _parseSize(val)
    } else if (prop === "min-height") { existing.minHeight = _parseSize(val)
    } else if (prop === "opacity") { existing.opacity = parseFloat(val)
    } else if (prop === "gap") { existing.gap = _parseSize(val)
    } else if (prop === "display" && val === "none") { existing.hidden = true }
  }
  _classStyles[className] = existing
}

function _applyClassStyles(widget: any, className: string, isText: boolean): void {
  if (className === "" || className === undefined || className === null) return
  const classes = className.split(" ")
  for (let i = 0; i < classes.length; i++) {
    const cls = classes[i].trim()
    if (cls === "") continue
    const s = _classStyles[cls]
    if (s === undefined) continue
    if (s.backgroundColor !== undefined) {
      widgetSetBackgroundColor(widget, s.backgroundColor[0], s.backgroundColor[1], s.backgroundColor[2], s.backgroundColor[3])
    }
    if (s.borderRadius !== undefined) widgetSetCornerRadius(widget, s.borderRadius)
    if (s.paddingTop !== undefined || s.paddingRight !== undefined || s.paddingBottom !== undefined || s.paddingLeft !== undefined) {
      const t = s.paddingTop !== undefined ? s.paddingTop : 0
      const r = s.paddingRight !== undefined ? s.paddingRight : 0
      const b = s.paddingBottom !== undefined ? s.paddingBottom : 0
      const l = s.paddingLeft !== undefined ? s.paddingLeft : 0
      widgetSetEdgeInsets(widget, t, l, b, r)
    }
    if (s.width !== undefined) widgetSetWidth(widget, s.width)
    if (s.height !== undefined) widgetSetHeight(widget, s.height)
    if (s.hidden === true) widgetSetHidden(widget, 1)
    if (isText) {
      if (s.color !== undefined) textSetColor(widget, s.color[0], s.color[1], s.color[2], s.color[3])
      if (s.fontSize !== undefined) textSetFontSize(widget, s.fontSize)
      if (s.fontFamily !== undefined) textSetFontFamily(widget, s.fontFamily)
    }
  }
}

function _getClassGap(className: string): number {
  if (className === "" || className === undefined || className === null) return -1
  const classes = className.split(" ")
  for (let i = 0; i < classes.length; i++) {
    const cls = classes[i].trim()
    if (cls === "") continue
    const s = _classStyles[cls]
    if (s !== undefined && s.gap !== undefined) return s.gap
  }
  return -1
}

// ─── VNode Descriptor ────────────────────────────────────────────────────────

export type VNode = {
  type: any
  props: any
  key: any
  children: any
}

// ─── Reactivity & State Storage ──────────────────────────────────────────────

const HOOK_LIMIT = 64

let _vals: any[] = []
let _sigs: any[] = []
let _initCount = 0
let _idx = 0

let _rootWidget: any = null
let _renderFn: any = null
let _isBuilding = false

// ─── Scheduler ───────────────────────────────────────────────────────────────

function _scheduleRerender(): void {
  if (_rootWidget === null || _renderFn === null) { return }
  if (_isBuilding) { return }
  _isBuilding = true
  widgetClearChildren(_rootWidget)
  _idx = 0
  const rootEl = _renderFn()
  const w = _buildWidget(rootEl)
  if (w !== null) { widgetAddChild(_rootWidget, w) }
  _isBuilding = false
}

// ─── VNode → Widget builder ──────────────────────────────────────────────────

function _buildWidget(vnode: any): any {
  if (vnode === null || vnode === undefined || vnode === false || vnode === true) return null
  if (typeof vnode === "string") return Text(vnode)
  if (typeof vnode === "number") {
    if (vnode === 0) return Text("0")
    return Text(vnode.toString())
  }
  if (Array.isArray(vnode)) {
    const box = VStack(0, [])
    _appendChildren(box, vnode)
    return box
  }

  const type = vnode.type
  const props = vnode.props !== null && vnode.props !== undefined ? vnode.props : {}
  const children = vnode.children !== undefined
    ? vnode.children
    : (props.default !== undefined ? props.default : null)

  // Fragment
  if (type === Symbol.for("v-fgt") || type === "__Fragment" || type === null) {
    const box = VStack(0, [])
    _appendChildren(box, children)
    return box
  }

  // Options API component object
  if (typeof type === "object" && type !== null) {
    return _buildComponent(type, props)
  }

  // Functional component / setup-only component
  if (typeof type === "function") {
    const childEl = type(props)
    return _buildWidget(childEl)
  }

  // HTML intrinsic element
  if (typeof type === "string") {
    return _buildIntrinsic(type, props, children)
  }

  return null
}

function _buildComponent(options: any, props: any): any {
  let vnode: any = null
  if (typeof options.setup === "function") {
    const setupResult = options.setup(props, { emit: (_event: string, ..._args: any[]) => {} })
    if (typeof setupResult === "function") {
      vnode = setupResult()
    } else if (typeof options.render === "function") {
      vnode = options.render.call(setupResult)
    }
  } else if (typeof options.render === "function") {
    vnode = options.render()
  }
  return _buildWidget(vnode)
}

function _appendChildren(parent: any, children: any): void {
  if (children === null || children === undefined) { return }
  if (typeof children === "string" || typeof children === "number") {
    const w = _buildWidget(children)
    if (w !== null) { widgetAddChild(parent, w) }
    return
  }
  if (typeof children === "function") {
    _appendChildren(parent, children())
    return
  }
  if (Array.isArray(children)) {
    for (let i = 0; i < children.length; i++) {
      _appendChildren(parent, children[i])
    }
    return
  }
  const w = _buildWidget(children)
  if (w !== null) { widgetAddChild(parent, w) }
}

function _childrenText(children: any): string {
  if (children === null || children === undefined) { return "" }
  if (typeof children === "string") { return children }
  if (typeof children === "number") { return children.toString() }
  if (typeof children === "function") { return _childrenText(children()) }
  if (Array.isArray(children)) {
    let out = ""
    for (let i = 0; i < children.length; i++) { out = out + _childrenText(children[i]) }
    return out
  }
  if (typeof children === "object" && children !== null && typeof children.type === "string") {
    return _childrenText(children.children)
  }
  return ""
}

function _buildIntrinsic(tag: string, props: any, children: any): any {
  const style = props.style !== null && props.style !== undefined ? props.style : {}
  // Vue uses `class` prop (not `className`)
  const className = props.class !== undefined && props.class !== null ? props.class : ""
  const isRowFlex = style.flexDirection === "row"
  const classGap = _getClassGap(className)

  if (tag === "div" || tag === "section" || tag === "main" || tag === "aside" ||
      tag === "nav" || tag === "header" || tag === "footer" || tag === "article") {
    const spacing = classGap >= 0 ? classGap : 8
    const container = isRowFlex ? HStack(spacing, []) : VStack(spacing, [])
    _applyClassStyles(container, className, false)
    _appendChildren(container, children)
    _applyContainerStyle(container, style)
    return container
  }
  if (tag === "span") {
    const container = HStack(0, [])
    _applyClassStyles(container, className, false)
    _appendChildren(container, children)
    return container
  }
  if (tag === "form") {
    const spacing = classGap >= 0 ? classGap : 8
    const container = VStack(spacing, [])
    _applyClassStyles(container, className, false)
    _appendChildren(container, children)
    return container
  }
  if (tag === "ul" || tag === "ol") {
    const spacing = classGap >= 0 ? classGap : 4
    const container = VStack(spacing, [])
    _applyClassStyles(container, className, false)
    _appendChildren(container, children)
    return container
  }
  if (tag === "li") {
    const text = _childrenText(children)
    if (text !== "") {
      const t = Text("• " + text)
      _applyClassStyles(t, className, true)
      return t
    }
    const container = HStack(4, [])
    _applyClassStyles(container, className, false)
    _appendChildren(container, children)
    return container
  }
  if (tag === "p" || tag === "h1" || tag === "h2" || tag === "h3" ||
      tag === "h4" || tag === "h5" || tag === "h6" || tag === "label" ||
      tag === "code" || tag === "pre" || tag === "dt" || tag === "dd" || tag === "dl") {
    const textContent = _childrenText(children)
    const t = Text(textContent)
    if (tag === "h1") textSetFontSize(t, 28)
    else if (tag === "h2") textSetFontSize(t, 22)
    else if (tag === "h3") textSetFontSize(t, 18)
    _applyClassStyles(t, className, true)
    _applyTextStyle(t, style)
    return t
  }
  if (tag === "button") {
    const label = _childrenText(children)
    const onClick = props.onClick !== undefined ? props.onClick : null
    const btn = onClick !== null ? Button(label, onClick) : Button(label, () => {})
    _applyClassStyles(btn, className, false)
    return btn
  }
  if (tag === "input") {
    const inputType = props.type !== undefined ? props.type : "text"
    if (inputType === "checkbox") {
      const onUpdate = props["onUpdate:modelValue"] !== undefined ? props["onUpdate:modelValue"] : null
      const onChange = onUpdate !== null ? onUpdate : (props.onChange !== undefined ? props.onChange : null)
      if (onChange !== null) {
        return Toggle(props.label !== undefined ? props.label : "", (v: boolean) => { onChange(v) })
      }
      return Toggle(props.label !== undefined ? props.label : "", (_v: boolean) => {})
    }
    if (inputType === "range") {
      const min = props.min !== undefined ? props.min : 0
      const max = props.max !== undefined ? props.max : 100
      const val = props.modelValue !== undefined ? props.modelValue : (props.value !== undefined ? props.value : 0)
      const onUpdate = props["onUpdate:modelValue"] !== undefined ? props["onUpdate:modelValue"] : (props.onChange !== undefined ? props.onChange : null)
      if (onUpdate !== null) {
        return Slider(min, max, val, (v: number) => { onUpdate(v) })
      }
      return Slider(min, max, val, (_v: number) => {})
    }
    if (inputType === "password") {
      const placeholder = props.placeholder !== undefined ? props.placeholder : ""
      const onUpdate = props["onUpdate:modelValue"] !== undefined ? props["onUpdate:modelValue"] : (props.onChange !== undefined ? props.onChange : null)
      if (onUpdate !== null) {
        return SecureField(placeholder, (v: string) => { onUpdate(v) })
      }
      return SecureField(placeholder, (_v: string) => {})
    }
    const placeholder = props.placeholder !== undefined ? props.placeholder : ""
    const onUpdate = props["onUpdate:modelValue"] !== undefined ? props["onUpdate:modelValue"] : (props.onChange !== undefined ? props.onChange : null)
    if (onUpdate !== null) {
      return TextField(placeholder, (v: string) => { onUpdate(v) })
    }
    return TextField(placeholder, (_v: string) => {})
  }
  if (tag === "select") {
    const onUpdate = props["onUpdate:modelValue"] !== undefined ? props["onUpdate:modelValue"] : (props.onChange !== undefined ? props.onChange : null)
    if (onUpdate !== null) {
      return Picker((v: number) => { onUpdate(v) })
    }
    return Picker((_v: number) => {})
  }
  if (tag === "textarea") {
    const placeholder = props.placeholder !== undefined ? props.placeholder : ""
    const onUpdate = props["onUpdate:modelValue"] !== undefined ? props["onUpdate:modelValue"] : (props.onChange !== undefined ? props.onChange : null)
    if (onUpdate !== null) {
      return TextField(placeholder, (v: string) => { onUpdate(v) })
    }
    return TextField(placeholder, (_v: string) => {})
  }
  if (tag === "img") {
    const src = props.src !== undefined ? props.src : ""
    const img = ImageFile(src)
    _applyClassStyles(img, className, false)
    return img
  }
  if (tag === "hr") return Divider()
  if (tag === "a") {
    const label = _childrenText(children)
    const onClick = props.onClick !== undefined ? props.onClick : null
    if (onClick !== null) {
      const btn = Button(label, onClick)
      _applyClassStyles(btn, className, false)
      return btn
    }
    const t = Text(label)
    _applyClassStyles(t, className, true)
    return t
  }
  if (tag === "video" || tag === "audio" || tag === "iframe" || tag === "canvas" || tag === "table") {
    return VStack(0, [])
  }
  const container = VStack(0, [])
  _applyClassStyles(container, className, false)
  _appendChildren(container, children)
  return container
}

function _applyContainerStyle(widget: any, style: any): void {
  if (style.display === "none") widgetSetHidden(widget, 1)
  if (style.backgroundColor !== undefined) {
    const c = _parseColor(style.backgroundColor)
    widgetSetBackgroundColor(widget, c[0], c[1], c[2], c[3])
  }
  if (style.background !== undefined && typeof style.background === "string") {
    const bg: string = style.background
    if (bg.indexOf("gradient") === -1 && bg.indexOf("url(") === -1) {
      const c = _parseColor(bg)
      widgetSetBackgroundColor(widget, c[0], c[1], c[2], c[3])
    }
  }
  if (style.borderRadius !== undefined) {
    const r = typeof style.borderRadius === "number" ? style.borderRadius : parseFloat(style.borderRadius)
    widgetSetCornerRadius(widget, r)
  }
  if (style.padding !== undefined) {
    const p = typeof style.padding === "number" ? style.padding : parseFloat(style.padding)
    widgetSetEdgeInsets(widget, p, p, p, p)
  }
  if (style.width !== undefined) {
    const w = typeof style.width === "number" ? style.width : parseFloat(style.width)
    widgetSetWidth(widget, w)
  }
  if (style.height !== undefined) {
    const h = typeof style.height === "number" ? style.height : parseFloat(style.height)
    widgetSetHeight(widget, h)
  }
}

function _applyTextStyle(widget: any, style: any): void {
  if (style.fontSize !== undefined) {
    const sz = typeof style.fontSize === "number" ? style.fontSize : parseFloat(style.fontSize)
    textSetFontSize(widget, sz)
  }
  if (style.color !== undefined) {
    const c = _parseColor(style.color)
    textSetColor(widget, c[0], c[1], c[2], c[3])
  }
  if (style.fontFamily !== undefined) textSetFontFamily(widget, style.fontFamily)
}

function _parseColor(colorStr: string): number[] {
  if (colorStr.startsWith("#") && colorStr.length === 7) {
    const r = parseInt(colorStr.substring(1, 3), 16) / 255
    const g = parseInt(colorStr.substring(3, 5), 16) / 255
    const b = parseInt(colorStr.substring(5, 7), 16) / 255
    return [r, g, b, 1.0]
  }
  return [0, 0, 0, 1]
}

// ─── Vue 3 Composition API ───────────────────────────────────────────────────

export type Ref<T> = { value: T }

/**
 * ref() — reactive scalar value backed by Perry State.
 */
export function ref<T>(initial: T): Ref<T> {
  const idx = _idx
  _idx++
  if (idx >= _initCount) {
    _vals.push(initial)
    const sig = State(0)
    sig.onChange(() => { _scheduleRerender() })
    _sigs.push(sig)
    _initCount++
  }
  const container: any = {}
  const capturedIdx = idx
  Object.defineProperty(container, "value", {
    get: () => _vals[capturedIdx],
    set: (newVal: T) => {
      _vals[capturedIdx] = newVal
      _sigs[capturedIdx].set(_sigs[capturedIdx].value + 1)
    },
  })
  return container as Ref<T>
}

/**
 * reactive() — shallow reactive object backed by Perry State.
 */
export function reactive<T extends object>(initial: T): T {
  const idx = _idx
  _idx++
  if (idx >= _initCount) {
    _vals.push(initial)
    const sig = State(0)
    sig.onChange(() => { _scheduleRerender() })
    _sigs.push(sig)
    _initCount++
  }
  const sig = _sigs[idx]
  return new Proxy(_vals[idx] as T, {
    set(target: any, key: string, value: any) {
      target[key] = value
      sig.set(sig.value + 1)
      return true
    }
  })
}

export type ComputedRef<T> = Readonly<Ref<T>>

/**
 * computed() — Phase 1: re-evaluates on every render.
 */
export function computed<T>(getter: () => T): ComputedRef<T> {
  const container: any = {}
  Object.defineProperty(container, "value", { get: getter })
  return container as ComputedRef<T>
}

/**
 * watch() — Phase 1: runs callback once immediately.
 */
export function watch(_source: any, callback: any, _options?: any): () => void {
  callback(undefined, undefined, () => {})
  return () => {}
}

/**
 * watchEffect() — Phase 1: runs fn once immediately.
 */
export function watchEffect(fn: any): () => void {
  fn(() => {})
  return () => {}
}

/**
 * onMounted() — Phase 1: runs fn once after first render.
 */
export function onMounted(fn: () => void): void {
  const idx = _idx
  _idx++
  if (idx >= _initCount) {
    _vals.push(false)
    _sigs.push(null)
    _initCount++
    fn()
  }
}

export function onUnmounted(_fn: () => void): void {}
export function onUpdated(_fn: () => void): void {}
export function onBeforeMount(fn: () => void): void { fn() }
export function readonly<T>(target: T): T { return target }

export function toRef(object: any, key: string): Ref<any> {
  return ref(object[key])
}

export function toRefs<T extends object>(object: T): { [K in keyof T]: Ref<T[K]> } {
  const result: any = {}
  for (const key in object) { result[key] = toRef(object, key) }
  return result
}

export function isRef(val: any): val is Ref<any> {
  return val !== null && val !== undefined && typeof val === "object" && "value" in val
}

export function unref<T>(val: Ref<T> | T): T {
  return isRef(val) ? (val as Ref<T>).value : val
}

// ─── provide / inject ─────────────────────────────────────────────────────────

let _provides: Record<string, any> = {}

export function provide(key: string | symbol, value: any): void {
  _provides[key as string] = value
}

export function inject(key: string | symbol, defaultValue?: any): any {
  const k = key as string
  return _provides[k] !== undefined ? _provides[k] : defaultValue
}

// ─── defineComponent ─────────────────────────────────────────────────────────

export function defineComponent(options: any): any {
  return options
}

// ─── h() render function ─────────────────────────────────────────────────────

export function h(type: any, props?: any, children?: any): VNode {
  const p = props !== null && props !== undefined ? props : {}
  let c: any = children !== undefined ? children : (p.children !== undefined ? p.children : null)
  return { type, props: p, key: p.key !== undefined ? p.key : null, children: c }
}

export function resolveComponent(name: string): any { return name }

export const Fragment: any = Symbol.for("v-fgt")

export function KeepAlive(props: any): VNode {
  return h(Fragment, null, props.default ? props.default() : null)
}
export function Transition(props: any): VNode {
  return h(Fragment, null, props.default ? props.default() : null)
}
export function Teleport(props: any): VNode {
  return h(Fragment, null, props.default ? props.default() : null)
}
export function Suspense(props: any): VNode {
  return h(Fragment, null, props.default ? props.default() : null)
}

// ─── Pinia ────────────────────────────────────────────────────────────────────

let _piniaStores: Record<string, any> = {}

/**
 * defineStore() — creates a Pinia-compatible store.
 *
 * Supports both Options API and Setup (Composition) syntax:
 *
 *   // Options API
 *   const useCounterStore = defineStore('counter', {
 *     state: () => ({ count: 0 }),
 *     getters: { doubled: (s) => s.count * 2 },
 *     actions: { inc() { this.count++ } },
 *   })
 *
 *   // Setup syntax
 *   const useCounterStore = defineStore('counter', () => {
 *     const count = ref(0)
 *     const doubled = computed(() => count.value * 2)
 *     function inc() { count.value++ }
 *     return { count, doubled, inc }
 *   })
 */
export function defineStore(id: string, optionsOrSetup: any): () => any {
  return () => {
    if (_piniaStores[id] !== undefined) return _piniaStores[id]

    let store: any

    if (typeof optionsOrSetup === "function") {
      // Setup syntax
      store = optionsOrSetup()
    } else {
      const options = optionsOrSetup
      const rawState = typeof options.state === "function" ? options.state() : {}

      const sig = State(0)
      sig.onChange(() => { _scheduleRerender() })

      const stateProxy = new Proxy(rawState, {
        set(target: any, key: string, value: any) {
          target[key] = value
          sig.set(sig.value + 1)
          return true
        }
      })

      store = Object.create({})
      Object.assign(store, stateProxy)

      if (options.getters) {
        for (const key in options.getters) {
          const getter = options.getters[key]
          Object.defineProperty(store, key, {
            get: () => getter(stateProxy),
            enumerable: true,
          })
        }
      }

      if (options.actions) {
        for (const key in options.actions) {
          store[key] = options.actions[key].bind(stateProxy)
        }
      }

      store.$patch = (patch: any) => {
        if (typeof patch === "function") {
          patch(stateProxy)
        } else {
          for (const key in patch) { stateProxy[key] = patch[key] }
        }
      }

      store.$reset = () => {
        if (typeof options.state === "function") {
          const fresh = options.state()
          for (const key in fresh) { stateProxy[key] = fresh[key] }
        }
      }
    }

    _piniaStores[id] = store
    return store
  }
}

export function createPinia(): any {
  return { install: (_app: any) => {} }
}

export function storeToRefs(store: any): any {
  const result: any = {}
  for (const key in store) {
    if (typeof store[key] !== "function") {
      result[key] = toRef(store, key)
    }
  }
  return result
}

// ─── createApp ────────────────────────────────────────────────────────────────

export type AppMountOptions = {
  title?: string
  width?: number
  height?: number
}

export type VueApp = {
  use: (plugin: any, ...options: any[]) => VueApp
  mount: (selector: string | null, options?: AppMountOptions) => void
  unmount: () => void
  provide: (key: string, value: any) => VueApp
  component: (name: string, component: any) => VueApp
}

/**
 * createApp() — creates a Perry native Vue application.
 *
 * Usage:
 *   const app = createApp(App)
 *   app.use(createPinia())
 *   app.mount(null, { title: 'My App', width: 800, height: 600 })
 */
export function createApp(rootComponent: any, rootProps?: any): VueApp {
  let _mountOptions: AppMountOptions = {}
  let _mountedWidget: any = null

  const app: VueApp = {
    use: (plugin: any, ...options: any[]) => {
      if (plugin && typeof plugin.install === "function") {
        plugin.install(app, ...options)
      } else if (typeof plugin === "function") {
        plugin(app, ...options)
      }
      return app
    },

    mount: (selector: string | null, options?: AppMountOptions) => {
      if (options) _mountOptions = options

      const title = _mountOptions.title !== undefined ? _mountOptions.title : "Perry App"
      const width = _mountOptions.width !== undefined ? _mountOptions.width : 800
      const height = _mountOptions.height !== undefined ? _mountOptions.height : 600

      const rootWidget = VStack(0, [])
      _rootWidget = rootWidget

      _renderFn = () => {
        if (typeof rootComponent === "function") {
          return rootComponent(rootProps !== undefined ? rootProps : {})
        }
        return _buildComponent(rootComponent, rootProps !== undefined ? rootProps : {})
      }

      _isBuilding = true
      _idx = 0
      const rootElAny: any = _renderFn()
      const w = _buildWidget(rootElAny)
      if (w !== null) widgetAddChild(rootWidget, w)
      _mountedWidget = rootWidget
      _isBuilding = false

      App({ title, width, height, body: rootWidget })
    },

    unmount: () => {
      if (_mountedWidget !== null) widgetClearChildren(_mountedWidget)
    },

    provide: (key: string, value: any) => {
      _provides[key] = value
      return app
    },

    component: (_name: string, _component: any) => app,
  }

  return app
}

// ─── Default export ───────────────────────────────────────────────────────────

const Vue: any = {
  createApp,
  h,
  ref,
  reactive,
  computed,
  watch,
  watchEffect,
  onMounted,
  onUnmounted,
  onUpdated,
  onBeforeMount,
  readonly,
  toRef,
  toRefs,
  isRef,
  unref,
  provide,
  inject,
  defineComponent,
  resolveComponent,
  Fragment,
  KeepAlive,
  Transition,
  Teleport,
  Suspense,
  loadStylesheet,
}

export default Vue
