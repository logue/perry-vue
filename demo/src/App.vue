<!--
  Perry Vue WorkBench — Demo component
  14-section workbench testing Vue 3 + Pinia patterns against perry-vue Phase 1.

  Perry does not include @vue/compiler-sfc, so <template> blocks cannot be used.
  Components are implemented as defineComponent + setup() returning h() render functions.
-->
<script lang="ts">
import {
  defineComponent,
  ref,
  reactive,
  computed,
  provide,
  inject,
  watch,
  onMounted,
  h,
  Fragment,
} from "vue";
import { defineStore, storeToRefs } from "pinia";

// ─── Pinia stores ───────────────────────────────────────────────────────────

// Counter store
const useCounterStore = defineStore("counter", () => {
  const count = ref(0);
  function inc() {
    count.value++;
  }
  function dec() {
    count.value--;
  }
  function reset() {
    count.value = 0;
  }
  return { count, inc, dec, reset };
});

// Todo store
type Todo = { id: number; text: string; done: boolean };
const useTodoStore = defineStore("todos", {
  state: () => ({
    todos: [] as Todo[],
    nextId: 1,
  }),
  getters: {
    totalCount: (s: any) => s.todos.length,
  },
  actions: {
    add(text: string) {
      if (text.length > 0) {
        this.todos = [...this.todos, { id: this.nextId, text, done: false }];
        this.nextId++;
      }
    },
    toggle(id: number) {
      this.todos = this.todos.map((t: Todo) =>
        t.id === id ? { ...t, done: !t.done } : t,
      );
    },
    remove(id: number) {
      this.todos = this.todos.filter((t: Todo) => t.id !== id);
    },
  },
});

// List store
const useListStore = defineStore("list", {
  state: () => ({ items: ["Apple", "Banana", "Cherry"] }),
  actions: {
    addItem(text: string) {
      if (text.length > 0) this.items = [...this.items, text];
    },
    removeItem(index: number) {
      this.items = this.items.filter((_: string, i: number) => i !== index);
    },
  },
});

// ─── Theme provide/inject ─────────────────────────────────────────────────────

const THEME_KEY = "theme";

// ─── Helper components ────────────────────────────────────────────────────────

const SectionHeader = defineComponent({
  props: ["title", "subtitle"],
  setup(props: any) {
    return () =>
      h("div", null, [
        h("hr"),
        h("h2", null, props.title),
        h("p", { style: { color: "#666666" } }, props.subtitle),
      ]);
  },
});

const Counter = defineComponent({
  props: ["label"],
  setup(props: any) {
    const count = ref(0);
    return () =>
      h("div", null, [
        h("p", null, props.label + ": " + count.value),
        h("div", { style: { flexDirection: "row" } }, [
          h(
            "button",
            {
              onClick: () => {
                count.value--;
              },
            },
            "-",
          ),
          h(
            "button",
            {
              onClick: () => {
                count.value++;
              },
            },
            "+",
          ),
        ]),
      ]);
  },
});

const ThemedBox = defineComponent({
  setup() {
    const theme = inject(THEME_KEY, "light");
    return () => h("p", null, "ThemedBox sees: " + theme);
  },
});

const GrandChild = defineComponent({
  props: ["onAction"],
  setup(props: any) {
    return () =>
      h(
        "button",
        { onClick: () => props.onAction("clicked by GrandChild") },
        "GrandChild Button",
      );
  },
});

const Child = defineComponent({
  props: ["onAction"],
  setup(props: any) {
    return () =>
      h("div", null, [
        h("p", null, "Child component"),
        h(GrandChild, { onAction: props.onAction }),
      ]);
  },
});

// ─── Section 1: Counter ───────────────────────────────────────────────────────

const CounterSection = defineComponent({
  setup() {
    const store = useCounterStore();
    return () =>
      h("div", null, [
        h(SectionHeader, {
          title: "1. Counter",
          subtitle: "ref + Pinia store",
        }),
        h("p", null, "Count: " + store.count.value),
        h("div", { style: { flexDirection: "row" } }, [
          h("button", { onClick: store.dec }, "-"),
          h("button", { onClick: store.inc }, "+"),
          h("button", { onClick: store.reset }, "Reset"),
        ]),
      ]);
  },
});

// ─── Section 2: Form Inputs ──────────────────────────────────────────────────

const FormSection = defineComponent({
  setup() {
    const text = ref("");
    const password = ref("");
    const checked = ref(false);
    const slider = ref(50);
    const selection = ref(0);
    const area = ref("");
    return () =>
      h("div", null, [
        h(SectionHeader, {
          title: "2. Form Inputs",
          subtitle: "text, password, checkbox, range, select, textarea",
        }),
        h("label", null, "Text: " + text.value),
        h("input", {
          type: "text",
          placeholder: "Type here",
          "onUpdate:modelValue": (v: string) => {
            text.value = v;
          },
        }),
        h("label", null, "Password length: " + password.value.length),
        h("input", {
          type: "password",
          placeholder: "Password",
          "onUpdate:modelValue": (v: string) => {
            password.value = v;
          },
        }),
        h("label", null, "Checked: " + (checked.value ? "yes" : "no")),
        h("input", {
          type: "checkbox",
          "onUpdate:modelValue": (v: boolean) => {
            checked.value = v;
          },
        }),
        h("label", null, "Slider: " + slider.value),
        h("input", {
          type: "range",
          min: 0,
          max: 100,
          modelValue: slider.value,
          "onUpdate:modelValue": (v: number) => {
            slider.value = v;
          },
        }),
        h("label", null, "Selection: " + selection.value),
        h("select", {
          "onUpdate:modelValue": (v: number) => {
            selection.value = v;
          },
        }),
        h("label", null, "Textarea: " + area.value),
        h("textarea", {
          placeholder: "Multi-line",
          "onUpdate:modelValue": (v: string) => {
            area.value = v;
          },
        }),
      ]);
  },
});

// ─── Section 3: Computed Values ───────────────────────────────────────────────

const ComputedSection = defineComponent({
  setup() {
    const items = ref(3);
    const price = ref(10);
    const total = computed(() => items.value * price.value);
    const discounted = computed(() =>
      total.value > 50 ? total.value * 0.9 : total.value,
    );
    return () =>
      h("div", null, [
        h(SectionHeader, {
          title: "3. Computed Values",
          subtitle: "computed() — derived state",
        }),
        h("p", null, "Items: " + items.value),
        h("div", { style: { flexDirection: "row" } }, [
          h(
            "button",
            {
              onClick: () => {
                if (items.value > 0) items.value--;
              },
            },
            "- Item",
          ),
          h(
            "button",
            {
              onClick: () => {
                items.value++;
              },
            },
            "+ Item",
          ),
        ]),
        h("p", null, "Price per item: " + price.value),
        h("div", { style: { flexDirection: "row" } }, [
          h(
            "button",
            {
              onClick: () => {
                if (price.value > 1) price.value--;
              },
            },
            "- Price",
          ),
          h(
            "button",
            {
              onClick: () => {
                price.value++;
              },
            },
            "+ Price",
          ),
        ]),
        h("p", null, "Total: " + total.value),
        h(
          "p",
          null,
          total.value > 50 ?
            "Discount applied! Final: " + discounted.value
          : "No discount (need > 50)",
        ),
      ]);
  },
});

// ─── Section 4: Conditional Rendering ─────────────────────────────────────────

const ConditionalSection = defineComponent({
  setup() {
    const showA = ref(true);
    const mode = ref(0);
    const modeLabel = computed(() =>
      mode.value === 0 ? "Off"
      : mode.value === 1 ? "Loading"
      : "Ready",
    );
    return () =>
      h("div", null, [
        h(SectionHeader, {
          title: "4. Conditional Rendering",
          subtitle: "v-if style — ternary/null",
        }),
        h("div", { style: { flexDirection: "row" } }, [
          h(
            "button",
            {
              onClick: () => {
                showA.value = !showA.value;
              },
            },
            "Toggle A/B",
          ),
          h(
            "button",
            {
              onClick: () => {
                mode.value = (mode.value + 1) % 3;
              },
            },
            "Cycle Mode",
          ),
        ]),
        showA.value ?
          h("p", null, "Section A is visible")
        : h("p", null, "Section B is visible"),
        h("p", null, "Mode: " + modeLabel.value),
        mode.value === 2 ? h("p", null, "Ready content shown!") : null,
      ]);
  },
});

// ─── Section 5: Fragment ──────────────────────────────────────────────────────

const FragmentSection = defineComponent({
  setup() {
    return () =>
      h("div", null, [
        h(SectionHeader, {
          title: "5. Fragment",
          subtitle: "h(Fragment, ...) — multiple root nodes",
        }),
        h(Fragment, null, [
          h("p", null, "Fragment item 1"),
          h("p", null, "Fragment item 2"),
        ]),
        h(Fragment, null, [
          h("p", null, "Another pair A"),
          h("p", null, "Another pair B"),
        ]),
      ]);
  },
});

// ─── Section 6: ref as mutable state ─────────────────────────────────────────

const RefSection = defineComponent({
  setup() {
    const renderCount = ref(0);
    const dummy = ref(0);
    return () => {
      renderCount.value++;
      return h("div", null, [
        h(SectionHeader, {
          title: "6. ref() mutable counter",
          subtitle: "ref for persistent mutable state",
        }),
        h("p", null, "Render count: " + renderCount.value),
        h(
          "button",
          {
            onClick: () => {
              dummy.value++;
            },
          },
          "Force Re-render",
        ),
      ]);
    };
  },
});

// ─── Section 7: onMounted ─────────────────────────────────────────────────────

const MountedSection = defineComponent({
  setup() {
    const effectRan = ref(false);
    const dummy = ref(0);
    onMounted(() => {
      effectRan.value = true;
    });
    return () =>
      h("div", null, [
        h(SectionHeader, {
          title: "7. onMounted",
          subtitle: "Run-once lifecycle hook",
        }),
        h("p", null, "onMounted ran: " + (effectRan.value ? "yes" : "no")),
        h(
          "button",
          {
            onClick: () => {
              dummy.value++;
            },
          },
          "Re-render to check",
        ),
      ]);
  },
});

// ─── Section 8: reactive() / watch() ─────────────────────────────────────────

const ReactiveSection = defineComponent({
  setup() {
    const state = reactive({ visible: true, count: 0, step: 5 });
    return () =>
      h("div", null, [
        h(SectionHeader, {
          title: "8. reactive() + watch()",
          subtitle: "reactive object, step=5",
        }),
        h(
          "button",
          {
            onClick: () => {
              state.visible = !state.visible;
            },
          },
          "Toggle Visibility",
        ),
        state.visible ?
          h("p", null, "I am visible!")
        : h("p", null, "(hidden)"),
        h("p", null, "Stepped counter: " + state.count),
        h("div", { style: { flexDirection: "row" } }, [
          h(
            "button",
            {
              onClick: () => {
                state.count -= state.step;
              },
            },
            "-5",
          ),
          h(
            "button",
            {
              onClick: () => {
                state.count += state.step;
              },
            },
            "+5",
          ),
          h(
            "button",
            {
              onClick: () => {
                state.count = 0;
              },
            },
            "Reset",
          ),
        ]),
      ]);
  },
});

// ─── Section 9: Pinia Todo ────────────────────────────────────────────────────

const TodoSection = defineComponent({
  setup() {
    const store = useTodoStore();
    const todoInput = ref("");
    return () =>
      h("div", null, [
        h(SectionHeader, {
          title: "9. Pinia Todo Store",
          subtitle: "defineStore (Options API) — add/toggle/remove",
        }),
        h("div", { style: { flexDirection: "row" } }, [
          h("input", {
            type: "text",
            placeholder: "New task",
            "onUpdate:modelValue": (v: string) => {
              todoInput.value = v;
            },
          }),
          h(
            "button",
            {
              onClick: () => {
                store.add(todoInput.value);
              },
            },
            "Add",
          ),
        ]),
        h("p", null, "Tasks: " + store.totalCount),
        h(
          "ul",
          null,
          store.todos.map((todo: Todo) =>
            h(
              "li",
              { key: todo.id },
              h("div", { style: { flexDirection: "row" } }, [
                h("p", null, (todo.done ? "[x] " : "[ ] ") + todo.text),
                h("button", { onClick: () => store.toggle(todo.id) }, "Toggle"),
                h("button", { onClick: () => store.remove(todo.id) }, "Remove"),
              ]),
            ),
          ),
        ),
      ]);
  },
});

// ─── Section 10: List Rendering ───────────────────────────────────────────────

const ListRenderingSection = defineComponent({
  setup() {
    const store = useListStore();
    const listInput = ref("");
    return () =>
      h("div", null, [
        h(SectionHeader, {
          title: "10. List Rendering",
          subtitle: "Pinia store — dynamic add/remove with v-for",
        }),
        h("div", { style: { flexDirection: "row" } }, [
          h("input", {
            type: "text",
            placeholder: "New item",
            "onUpdate:modelValue": (v: string) => {
              listInput.value = v;
            },
          }),
          h("button", { onClick: () => store.addItem(listInput.value) }, "Add"),
        ]),
        h("p", null, "Items: " + store.items.length),
        h(
          "ul",
          null,
          store.items.map((item: string, i: number) =>
            h(
              "li",
              { key: i },
              h("div", { style: { flexDirection: "row" } }, [
                h("p", null, item),
                h("button", { onClick: () => store.removeItem(i) }, "X"),
              ]),
            ),
          ),
        ),
      ]);
  },
});

// ─── Section 11: provide / inject ────────────────────────────────────────────

const ContextSection = defineComponent({
  setup() {
    const dark = ref(false);
    // Manually update provided value (Phase 1: no reactive provide)
    provide(THEME_KEY, dark.value ? "dark" : "light");
    return () => {
      provide(THEME_KEY, dark.value ? "dark" : "light");
      return h("div", null, [
        h(SectionHeader, {
          title: "11. provide / inject",
          subtitle: "Vue dependency injection",
        }),
        h(
          "button",
          {
            onClick: () => {
              dark.value = !dark.value;
            },
          },
          "Toggle Theme (current: " + (dark.value ? "dark" : "light") + ")",
        ),
        h(ThemedBox),
      ]);
    };
  },
});

// ─── Section 12: Callback Chain ───────────────────────────────────────────────

const CallbackChainSection = defineComponent({
  setup() {
    const message = ref("(no message)");
    return () =>
      h("div", null, [
        h(SectionHeader, {
          title: "12. Callback Chain",
          subtitle: "Parent → Child → GrandChild props",
        }),
        h("p", null, "Parent received: " + message.value),
        h(Child, {
          onAction: (msg: string) => {
            message.value = msg;
          },
        }),
      ]);
  },
});

// ─── Section 13: Dual Counter ─────────────────────────────────────────────────

const DualCounterSection = defineComponent({
  setup() {
    return () =>
      h("div", null, [
        h(SectionHeader, {
          title: "13. Dual Counter [EXPECTED BREAK]",
          subtitle: "Two Counter instances share global hook slots",
        }),
        h(Counter, { label: "Counter A" }),
        h(Counter, { label: "Counter B" }),
      ]);
  },
});

// ─── Section 14: Conditional component ────────────────────────────────────────

const ConditionalHookSection = defineComponent({
  setup() {
    const showInner = ref(false);
    return () =>
      h("div", null, [
        h(SectionHeader, {
          title: "14. Conditional Component [EXPECTED BREAK]",
          subtitle: "Toggling stateful child corrupts hook indices",
        }),
        h(
          "button",
          {
            onClick: () => {
              showInner.value = !showInner.value;
            },
          },
          showInner.value ? "Hide Inner Counter" : "Show Inner Counter",
        ),
        showInner.value ? h(Counter, { label: "Conditional" }) : null,
      ]);
  },
});

// ─── Root App ─────────────────────────────────────────────────────────────────

export default defineComponent({
  name: "App",
  setup() {
    return () =>
      h("div", null, [
        h("h1", null, "Perry Vue WorkBench"),
        h(
          "p",
          null,
          "14 sections testing Vue 3 + Pinia patterns against perry-vue Phase 1",
        ),
        h(CounterSection),
        h(FormSection),
        h(ComputedSection),
        h(ConditionalSection),
        h(FragmentSection),
        h(RefSection),
        h(MountedSection),
        h(ReactiveSection),
        h(TodoSection),
        h(ListRenderingSection),
        h(ContextSection),
        h(CallbackChainSection),
        h(DualCounterSection),
        h(ConditionalHookSection),
      ]);
  },
});
</script>
