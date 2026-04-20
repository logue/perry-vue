# CLAUDE.md — perry-vue engineering notes

This file documents every non-obvious decision, bug, and fix made during the implementation of `perry-vue`. It exists so future sessions can pick up where this left off without re-discovering the same things.

---

## Project layout

```
perry-vue/
  src/index.ts          — the entire renderer: h(), Composition API, Pinia,
                          VNode→widget mapping, createApp
  demo/
    src/main.ts         — entry point: createApp(App).use(createPinia()).mount()
    src/App.vue         — WorkBench demo component (14 test sections)
    package.json        — packageAliases wiring
    main                — compiled binary (gitignored)
    kanban-board.jsx    — web-first kanban demo (NOT compilable with Perry)
    kanban/             — native-adapted kanban board demo
      src/main.ts       — entry point (1400×800 window)
      src/App.vue       — kanban board: 5 columns, cards, move/add/delete/view
      package.json      — packageAliases wiring
  package.json          — perry-vue package manifest
```

The renderer (`src/index.ts`) is a single file by design. Perry's native module system requires a single entry point and the whole thing compiles to one `.o`.

---

## How the import alias works

`demo/package.json`:

```json
{
  "perry": {
    "packageAliases": {
      "vue": "perry-vue",
      "pinia": "perry-vue",
      "vue-demi": "perry-vue"
    }
  }
}
```

Perry reads this in `compile.rs` around line 934–937. Before codegen, the compiler substitutes the alias target wherever it sees the aliased package name. This is the same mechanism used for `@prisma/client → perry-prisma` etc. No source code changes needed in user components.

`perry-vue` is declared as a native module (`"nativeModule": true` in its `package.json`). Perry adds it to the same `NATIVE_MODULES` list as `perry/ui`, which means it's compiled and linked as native Perry TypeScript, not run through V8.

---

## SFC (Single File Component) handling

Perry does not include Vue's `.vue` SFC compiler (`@vue/compiler-sfc`), so `<template>` blocks cannot be used. Instead, write `.vue` files with only a `<script lang="ts">` block, implementing components as `defineComponent` + `setup()` returning a render function based on `h()`.

```typescript
// Supported pattern in Perry
export default defineComponent({
  setup() {
    const count = ref(0);
    return () =>
      h("div", null, [
        h("p", null, "Count: " + count.value),
        h(
          "button",
          {
            onClick: () => {
              count.value++;
            },
          },
          "+",
        ),
      ]);
  },
});
```

When `setup()` returns a function, `_buildComponent()` treats it as the render function. When it returns an object, `options.render()` is looked up and called.

---

## h() calls and VNode structure

Perry's `h()` is a VNode factory that conforms to Vue 3's `h()` API:

```
h("div", { style: { flexDirection: "row" } }, [   →  VNode {
  h("h1", null, "Title"),                               type: "div",
  h("p", null, count.value.toString()),                 props: { style: {...} },
])                                                       key: null,
                                                         children: [VNode, VNode]
                                                       }
```

Unlike React's `jsx` / `jsxs`, `h()` receives children as the third argument rather than via `props.children`. In `_buildWidget`, `vnode.children` is checked first; if absent, `props.default` (slot) is used as a fallback.

Perry `.vue` files call `h()` directly, so JSX lowering (`lower_jsx_element`) is not involved.

---

## NaN-boxing in Perry

Every JS value is stored as a 64-bit NaN-boxed float (`f64`). The encoding:

```
Normal float:   standard IEEE 754 f64 (exponent not all-1s)
Pointer:        0x7FFD_0000_0000_0000 | (ptr & 0x0000_FFFF_FFFF_FFFF)
String:         0x7FFC_0000_0000_0000 | str_ptr
Integer:        0x7FFE_0000_0000_0000 | (i32 as u32)
Undefined:      0x7FFF_8000_0000_0001
Null:           0x7FFF_8000_0000_0002
Bool true:      0x7FFF_0000_0000_0001
Bool false:     0x7FFF_0000_0000_0000
```

Key helpers in `codegen.rs`:

- `inline_nanbox_pointer(builder, I64_ptr) -> F64` — masks lower 48 bits, ORs POINTER_TAG, bitcasts
- `ensure_i64(builder, F64_val) -> I64` — strips top 16 bits via `& 0x0000_FFFF_FFFF_FFFF`
- `ensure_f64(builder, val) -> F64` — raw bitcast I64→F64 or identity; **does NOT NaN-box**

`ensure_i64` is safe for both properly NaN-boxed pointers and raw-bitcast subnormals because the mask strips the tag either way. This is why the array fix (Fix 5 below) doesn't break existing callers.

---

## The Perry compiler fixes

Fixes 1–5 are in `perry/crates/perry-codegen/src/codegen.rs`.
Fix 6 is in `perry/crates/perry-codegen/src/expr.rs`.

### Fix 1 — `js_native_call_method` receiver (~line 28179)

**Problem**: When compiling `obj.someMethod(args)`, the object value was passed raw to `js_native_call_method`. If the object was an I64 (raw pointer), the runtime's `value.is_pointer()` check failed because the POINTER_TAG wasn't set.

**Fix**:

```rust
let obj_val = if obj_val_type == types::I64 {
    inline_nanbox_pointer(builder, obj_val_raw)
} else {
    obj_val_raw
};
```

### Fix 2 — `js_native_call_method` arguments (~line 28220)

**Problem**: Arguments pushed into the stack slot for `js_native_call_method` were also not NaN-boxed. A VNode (I64) passed as an argument would arrive in the runtime as `typeof "number"` instead of `typeof "object"`.

**Fix**: Same pattern per argument:

```rust
let arg_val = if arg_val_type == types::I64 {
    inline_nanbox_pointer(builder, arg_val_raw)
} else {
    arg_val_raw
};
```

### Fix 3 — `Stmt::Let` union/`any` assignment (~line 16558)

**Problem**: When assigning an I64 value to an `any`-typed variable (the `is_union` branch of `Stmt::Let`), the codegen did a raw bitcast I64→F64. This produces a subnormal float — a valid float but with no NaN-box tag. Any later `typeof` or `is_pointer()` check would classify it as a number.

This was the root cause of: `const rootElAny: any = …` being needed in `createApp.mount`. Without the explicit `: any` annotation Perry would pass the I64 `VNode` struct directly through the dynamic closure call path as a subnormal.

**Fix**:

```rust
} else if is_union {
    let val_type = builder.func.dfg.value_type(val);
    if val_type == types::I64 {
        inline_nanbox_pointer(builder, val)  // was: raw bitcast
    } else if val_type == types::I32 {
        builder.ins().fcvt_from_sint(types::F64, val)
    } else {
        val
    }
```

### Fix 5 — `Expr::Array` return value (~lines 31253, 31325, 31352)

**Problem**: All three code paths that return an array pointer from `Expr::Array` codegen used a raw bitcast:

```rust
Ok(builder.ins().bitcast(types::F64, MemFlags::new(), arr_ptr))
```

This produces a subnormal float — no POINTER_TAG. When an array was stored as a VNode's `children` field, reading it back via `js_dynamic_object_get_property` returned a value with `typeof "number"`. `Array.isArray` would fail. `_appendChildren` treated the entire children array as a primitive value and tried to render it directly as text — producing the `0.0000000…` display.

**Fix** (applied at all three sites):

```rust
Ok(inline_nanbox_pointer(builder, arr_ptr))  // was: raw bitcast
```

### Fix 4 — NOT applied

Applying `inline_nanbox_pointer` to ALL I64 arguments in the dynamic closure call path (~line 28292) was tried and reverted. It crashes because some I64 arguments through that path are plain integers (e.g. `sig.set(sig.value + 1)`) — NaN-boxing an integer as a pointer sends garbage to the native State setter. The dynamic closure call path has lost type information by the time codegen runs there, so we cannot distinguish pointers from integers. The TypeScript-level workaround (`const rootElAny: any = …`) is used instead to trigger Fix 3 at the right locations.

---

## The `const rootElAny: any = …` pattern

This shows up in `createApp.mount` and is not accidental:

```typescript
mount: (selector: string | null, options?: AppMountOptions) => {
  // ...
  _isBuilding = true
  _idx = 0
  const rootElAny: any = _renderFn()   // <-- intentional
  const w = _buildWidget(rootElAny)
```

`_renderFn()` returns a VNode (I64 in Perry's ABI — named struct type). `_buildWidget` expects `any` (F64). The dynamic closure call path does a raw bitcast I64→F64 for I64 arguments — producing a subnormal float. Without the explicit `: any` annotation, `_buildWidget` receives a subnormal, `typeof vnode` returns `"number"`, and the entire component tree is replaced with the float rendered as text.

`const rootElAny: any = …` triggers Fix 3 (the `is_union` branch of `Stmt::Let`), which NaN-boxes the I64 pointer with POINTER_TAG before storing it in the `any`-typed local.

---

### Fix 6 — Array method return values (expr.rs ~lines 3267, 3292, 3318, 3096, 3463, 3216)

**Problem**: `ArrayMap`, `ArrayFilter`, `ArraySort`, `ArraySlice`, `ArrayFlat`, and `ArraySplice` all returned their result array pointer using a raw bitcast. This produced subnormal floats without POINTER_TAG. When `.map()` results were used as VNode children (e.g. `h("ul", null, items.map(…))`), the children array was classified as `typeof "number"` and rendered as `0.000...` text.

**Fix**: Changed all six return sites to `inline_nanbox_pointer(builder, result)`, consistent with Fix 5 for `Expr::Array`.

---

## perry-vue: nested array children support

**Problem**: When `.map()` results appear in VNode children (e.g. `h("ul", null, [h("li", …), items.map(…)])`), `_appendChildren` iterates the outer array and calls `_buildWidget(mapResult)`. But `mapResult` is itself an array of VNodes. `_buildWidget` doesn't handle arrays directly when called on a single element — it tries to read `.type` and returns null, silently dropping all mapped children.

**Fix** (in `src/index.ts` `_appendChildren`): Added `Array.isArray` check to recursively call `_appendChildren(parent, children[i])` instead of `_buildWidget(children[i])`. This correctly flattens nested arrays (from `.map()`, `.filter()`, etc.) into the parent widget.

Additionally, `_buildWidget` itself handles top-level arrays by creating a `VStack` wrapper — so `h(Fragment, null, arr)` and direct array returns from `setup()` also work.

---

## `.map()` index parameter limitation

Perry's `js_array_map` callback may not reliably pass the index as the second argument. Using `.map((item, index) => …)` can result in garbage `index` values. **Workaround**: compute indices from data properties instead of relying on `.map()` index:

```typescript
// BAD: relying on .map() index
COL_NAMES.map((col, idx) => h(Column, { colIdx: idx }));

// GOOD: compute from data
let colIdx = 0;
for (let i = 0; i < COL_NAMES.length; i++) {
  if (COL_NAMES[i] === card.column) {
    colIdx = i;
  }
}
```

---

## Vue `class` prop vs React `className`

Vue's `h()` takes CSS classes via the `class` prop (unlike React's `className`). `_buildIntrinsic` reads `props.class`:

```typescript
// Vue style (perry-vue) — correct
h("div", { class: "panel active" }, children);

// React style (perry-react) — does NOT work
h("div", { className: "panel active" }, children);
```

CSS class injection via `loadStylesheet()` works with this style.

---

## v-model implementation

Vue's `v-model` desugars to a `modelValue` prop + `onUpdate:modelValue` event. Since Perry `.vue` files call `h()` directly without a template compiler, this expansion must be written manually:

```typescript
// Manual expansion of v-model="text"
h("input", {
  type: "text",
  modelValue: text.value,
  "onUpdate:modelValue": (v: string) => {
    text.value = v;
  },
});
```

`_buildIntrinsic` checks `props["onUpdate:modelValue"]` first, falling back to `props.onChange`.

---

## Pinia store design

### Options API (state, getters, and actions clearly separated)

```typescript
const useCounterStore = defineStore("counter", {
  state: () => ({ count: 0 }),
  getters: { doubled: (s) => s.count * 2 },
  actions: {
    inc() {
      this.count++;
    },
  },
});
```

Perry's `defineStore` (Options) wraps state in a `Proxy`. Any write triggers `_scheduleRerender()` via Perry's `State.onChange`.

### Setup syntax (Composition API style)

```typescript
const useCounterStore = defineStore("counter", () => {
  const count = ref(0);
  const doubled = computed(() => count.value * 2);
  function inc() {
    count.value++;
  }
  return { count, doubled, inc };
});
```

In Setup syntax, each `ref()` has its own Perry State. `defineStore` uses the return value of the setup function directly as the store object.

### Global singleton

In Phase 1, stores are held globally in the `_piniaStores` map. Calling `useXxxStore()` multiple times with the same `id` returns the same instance.

---

## Reactivity storage — Phase 1 limitation

The current reactivity system uses global parallel arrays:

```typescript
let _vals: any[] = []; // current values
let _sigs: any[] = []; // Perry State handles — one per ref/reactive slot
let _initCount = 0;
let _idx = 0; // reset to 0 before each render pass
```

`_idx` is incremented on each reactive slot call and reset to 0 before rendering. This works correctly for a single component tree where each component is called exactly once. It breaks when:

- A component function is called more than once (two `Counter` instances share the same `_vals` slots)
- A component is conditionally rendered (slot indices shift between renders)

The fix requires a per-node store keyed by position in the component tree (a "fiber key"), which in turn needs a fiber tree data structure — a Phase 2 task.

---

## `_scheduleRerender` — nuclear reconciler

```typescript
function _scheduleRerender(): void {
  if (_rootWidget === null || _renderFn === null) {
    return;
  }
  if (_isBuilding) {
    return;
  }
  _isBuilding = true;
  widgetClearChildren(_rootWidget);
  _idx = 0;
  const rootEl = _renderFn();
  const w = _buildWidget(rootEl);
  if (w !== null) {
    widgetAddChild(_rootWidget, w);
  }
  _isBuilding = false;
}
```

On every state change, the entire native widget tree is destroyed and rebuilt. Perry's `widgetClearChildren` releases old widget handles; `_buildWidget` walks the new VNode tree and creates fresh handles. This is O(n) in both component tree size and Perry FFI call count.

The `_isBuilding` flag prevents reentrant re-renders (e.g. a Toggle firing onChange while the tree is being constructed).

---

## How to rebuild after Perry changes

`/usr/local/bin/perry` is a symlink to `target/release/perry`. Always rebuild release:

```bash
cd /Users/amlug/projects/perry
cargo build -p perry --release    # ~50s
```

Recompile the demo:

```bash
cd /Users/amlug/projects/perry-vue/demo
perry compile src/main.ts -o main
./main
```

A debug build (`cargo build -p perry`) updates `target/debug/perry` but NOT the installed binary — a common source of "my fix didn't work" confusion.

---

## What was confirmed working

Running `./demo/main`:

- Window opens with correct title, width, and height
- `h1`, `h2`, `p` render with correct text and font sizes
- `div` with `style={{ flexDirection: "row" }}` renders as `HStack`
- `button` renders with `onClick` wired
- `input[type=text]` renders as `TextField` with `onUpdate:modelValue` working
- `ref()` setter triggers `_scheduleRerender`
- Counter increments/decrements/resets correctly
- Text input updates reactively
- Pinia `defineStore` actions update state and trigger re-render

---

## Known issues not yet fixed

1. **`number.toString()` in `_childrenText`** — Perry's dynamic method dispatch may not correctly dispatch `.toString()` on primitive numbers. Use `String(n)` or `"" + n` in component code.

2. **Per-instance reactivity state** — As described above, multiple instances of the same component share global slots.

3. **`watch` / `watchEffect` deps** — Phase 1: no dependency tracking; the callback runs once immediately only.

4. **`key` prop** — Can be passed via `h()` props, but the reconciler does full rebuilds so keys are not used for ordered list diffing.

5. **Reactive provide/inject** — Values passed via `provide()` are not propagated to `inject()` in child components when they change later (Phase 1 uses a static global map `_provides`).
