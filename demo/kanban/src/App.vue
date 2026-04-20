<!--
  Kanban Board — Vue 3 + Pinia
  Perry-native: defineComponent + h() render function components.
-->
<script lang="ts">
import { defineComponent, ref, computed, h } from "vue";
import { defineStore } from "pinia";

// ─── Types ────────────────────────────────────────────────────────────────────────────

type Card = {
  id: number;
  title: string;
  column: string;
  priority: string;
  assignee: string;
};

// ─── Constants ────────────────────────────────────────────────────────────────────────

const COL_NAMES: string[] = [
  "Backlog",
  "To Do",
  "In Progress",
  "Review",
  "Done",
];
const PEOPLE: string[] = ["Alice", "Bob", "Carol", "Dave", "Eve"];

function makeCards(): Card[] {
  const titles: string[] = [
    "Implement OAuth2 login",
    "Fix navbar z-index on mobile",
    "Add dark mode toggle",
    "Write API rate limiter",
    "Refactor database schema",
    "Create onboarding tour",
    "Add WebSocket support",
    "Design settings page",
    "Write auth unit tests",
    "Optimize image pipeline",
    "Add CSV export feature",
    "Fix memory leak in worker",
    "Component library docs",
    "Migrate CI/CD pipeline",
    "Add push notifications",
  ];
  const priorities: string[] = ["urgent", "high", "medium", "low"];
  const cards: Card[] = [];
  for (let i = 0; i < titles.length; i++) {
    cards.push({
      id: i + 1,
      title: titles[i],
      column: COL_NAMES[i % 5],
      priority: priorities[i % 4],
      assignee: PEOPLE[i % 5],
    });
  }
  return cards;
}

// ─── Pinia Store ──────────────────────────────────────────────────────────────

const useKanbanStore = defineStore("kanban", {
  state: () => ({
    cards: makeCards(),
    selectedId: 0,
    addingCol: "",
    nextId: 50,
  }),
  getters: {
    doneCount: (s: any) =>
      s.cards.filter((c: Card) => c.column === "Done").length,
    selectedCard: (s: any) =>
      s.cards.find((c: Card) => c.id === s.selectedId) ?? null,
    getColCards:
      (s: any) =>
      (col: string): Card[] =>
        s.cards.filter((c: Card) => c.column === col),
  },
  actions: {
    moveCard(id: number, toCol: string) {
      this.cards = this.cards.map((c: Card) =>
        c.id === id ? { ...c, column: toCol } : c,
      );
    },
    addCard(title: string) {
      if (title.length > 0 && this.addingCol.length > 0) {
        this.nextId++;
        this.cards = [
          ...this.cards,
          {
            id: this.nextId,
            title,
            column: this.addingCol,
            priority: "medium",
            assignee: PEOPLE[this.nextId % 5],
          },
        ];
        this.addingCol = "";
      }
    },
    deleteCard(id: number) {
      this.cards = this.cards.filter((c: Card) => c.id !== id);
      this.selectedId = 0;
    },
    toggleSelect(id: number) {
      this.selectedId = this.selectedId === id ? 0 : id;
    },
    setAddingCol(col: string) {
      this.addingCol = col;
    },
  },
});

// ─── CardRow component

const CardRow = defineComponent({
  props: ["card", "selected", "onMove", "onSelect"],
  setup(props: any) {
    return () => {
      const card: Card = props.card;
      const sel: boolean = props.selected;

      let colIdx = 0;
      for (let i = 0; i < COL_NAMES.length; i++) {
        if (COL_NAMES[i] === card.column) colIdx = i;
      }

      return h("div", null, [
        h("p", null, card.title),
        h(
          "p",
          { style: { color: "#888888", fontSize: 11 } },
          card.assignee + " | " + card.priority,
        ),
        h("div", { style: { flexDirection: "row" } }, [
          colIdx > 0 ?
            h(
              "button",
              { onClick: () => props.onMove(card.id, COL_NAMES[colIdx - 1]) },
              "Left",
            )
          : null,
          colIdx < 4 ?
            h(
              "button",
              { onClick: () => props.onMove(card.id, COL_NAMES[colIdx + 1]) },
              "Right",
            )
          : null,
          h(
            "button",
            { onClick: () => props.onSelect(card.id) },
            sel ? "Close" : "View",
          ),
        ]),
        h("hr"),
      ]);
    };
  },
});

// ─── ColumnPanel component

const ColumnPanel = defineComponent({
  props: ["column", "cards", "selectedId", "onMove", "onSelect", "onAdd"],
  setup(props: any) {
    return () => {
      const cards: Card[] = props.cards;
      return h("div", null, [
        h("h3", null, props.column + " (" + cards.length + ")"),
        ...cards.map((c: Card) =>
          h(CardRow, {
            key: c.id,
            card: c,
            selected: props.selectedId === c.id,
            onMove: props.onMove,
            onSelect: props.onSelect,
          }),
        ),
        h("button", { onClick: () => props.onAdd(props.column) }, "+ Add Card"),
      ]);
    };
  },
});

// ─── DetailPanel component

const DetailPanel = defineComponent({
  props: ["card", "onMove", "onDelete", "onClose"],
  setup(props: any) {
    return () => {
      const card: Card = props.card;
      let colIdx = 0;
      for (let i = 0; i < COL_NAMES.length; i++) {
        if (COL_NAMES[i] === card.column) colIdx = i;
      }
      return h("div", null, [
        h("h2", null, "Card #" + card.id),
        h("h3", null, card.title),
        h("p", null, "Column: " + card.column),
        h("p", null, "Priority: " + card.priority),
        h("p", null, "Assignee: " + card.assignee),
        h("div", { style: { flexDirection: "row" } }, [
          colIdx > 0 ?
            h(
              "button",
              { onClick: () => props.onMove(card.id, COL_NAMES[colIdx - 1]) },
              "Move Left",
            )
          : null,
          colIdx < 4 ?
            h(
              "button",
              { onClick: () => props.onMove(card.id, COL_NAMES[colIdx + 1]) },
              "Move Right",
            )
          : null,
          h("button", { onClick: () => props.onDelete(card.id) }, "Delete"),
          h("button", { onClick: props.onClose }, "Close"),
        ]),
      ]);
    };
  },
});

// ─── App ─────────────────────────────────────────────────────────────────────

export default defineComponent({
  name: "KanbanApp",
  setup() {
    const store = useKanbanStore();
    const newTitle = ref("");

    return () => {
      const selectedCard = store.selectedCard;

      return h("div", null, [
        h("h1", null, "Kanban Board"),
        h("div", { style: { flexDirection: "row" } }, [
          h("p", null, "Total: " + store.cards.length),
          h("p", null, "  Done: " + store.doneCount),
        ]),
        h("hr"),

        // Column list
        h(
          "div",
          { style: { flexDirection: "row" } },
          COL_NAMES.map((col: string) =>
            h(ColumnPanel, {
              key: col,
              column: col,
              cards: store.getColCards(col),
              selectedId: store.selectedId,
              onMove: (id: number, toCol: string) => store.moveCard(id, toCol),
              onSelect: (id: number) => store.toggleSelect(id),
              onAdd: (col: string) => store.setAddingCol(col),
            }),
          ),
        ),

        // Add card form
        store.addingCol.length > 0 ?
          h("div", null, [
            h("hr"),
            h("h3", null, "Add card to: " + store.addingCol),
            h("input", {
              type: "text",
              placeholder: "Card title",
              "onUpdate:modelValue": (v: string) => {
                newTitle.value = v;
              },
            }),
            h("div", { style: { flexDirection: "row" } }, [
              h(
                "button",
                { onClick: () => store.addCard(newTitle.value) },
                "Add Card",
              ),
              h("button", { onClick: () => store.setAddingCol("") }, "Cancel"),
            ]),
          ])
        : null,

        // Card detail panel
        selectedCard !== null ?
          h("div", null, [
            h("hr"),
            h(DetailPanel, {
              card: selectedCard,
              onMove: (id: number, toCol: string) => store.moveCard(id, toCol),
              onDelete: (id: number) => store.deleteCard(id),
              onClose: () => store.toggleSelect(store.selectedId),
            }),
          ])
        : null,
      ]);
    };
  },
});
</script>
