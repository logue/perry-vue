import { createApp } from "vue"
import { createPinia } from "pinia"
import App from "./App.vue"

const app = createApp(App)
app.use(createPinia())
app.mount(null, {
  title: "Perry Kanban Board",
  width: 1400,
  height: 800,
})
