import { createApp } from "vue"
import { createPinia } from "pinia"
import App from "./App.vue"

const app = createApp(App)
app.use(createPinia())
app.mount(null, {
  title: "Perry Vue WorkBench",
  width: 800,
  height: 1200,
})
