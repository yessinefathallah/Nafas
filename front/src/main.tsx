import { createRoot } from "react-dom/client";
import { loadInventory } from "./services/inventory";
import { initialize } from "./services/sync";
import { useMockApi } from "./services/api";
import { useStore } from "./store";
import { App } from "./routes";
import { setLanguage } from "./i18n";
import { settings } from "./config/store";
import "./assets/store.css";
import "./assets/catalog.css";
import "./assets/commerce.css";
import "./assets/refinement.css";
setLanguage(settings.language);
const root = createRoot(document.getElementById("root")!);
function Store() {
  const message = useStore((s) => s.syncError);
  return (
    <>
      {message && (
        <div className="text-center py-2" role="alert">
          {message}{" "}
          <button className="underline" onClick={() => location.reload()}>
            Actualiser
          </button>
        </div>
      )}
      <App />
    </>
  );
}
async function boot() {
  try {
    await initialize();
    root.render(<Store />);
  } catch {
    root.render(
      <main className="wrap page">
        <h1>La boutique est indisponible</h1>
        <button className="button mt-6" onClick={boot}>
          Réessayer
        </button>
      </main>,
    );
  }
}
void boot();
window.addEventListener("storage", (e) => {
  if (e.key === "nafas-catalog-revision")
    void loadInventory().catch(() => console.warn("Catalogue indisponible"));
  if (useMockApi && e.key === "nafas-v1") void useStore.persist.rehydrate();
  if (!useMockApi && e.key === "nafas-session-change") location.reload();
});
