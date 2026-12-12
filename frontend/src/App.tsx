import { useCallback, useEffect, useState } from "react";
import { api } from "./lib/api";
import type { Health, Preferences } from "./lib/types";
import { useChat } from "./hooks/useChat";
import Sidebar from "./components/Sidebar";
import ChatHeader from "./components/ChatHeader";
import WelcomeScreen from "./components/WelcomeScreen";
import MessageList from "./components/MessageList";
import Composer from "./components/Composer";
import SettingsModal from "./components/SettingsModal";
import MarketPanel from "./components/MarketPanel";

const DEFAULT_PREFS: Preferences = { display_name: "Guest", country: "India", currency: "INR", default_mode: "education" };

export default function App() {
  const [prefs, setPrefs] = useState<Preferences>(DEFAULT_PREFS);
  const [health, setHealth] = useState<Health | null>(null);
  const [healthError, setHealthError] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [panel, setPanel] = useState<"settings" | "markets" | null>(null);
  const chat = useChat(prefs.default_mode);

  const checkHealth = useCallback(async () => {
    try {
      setHealth(await api.health());
      setHealthError(false);
    } catch {
      setHealthError(true);
    }
  }, []);

  useEffect(() => {
    void checkHealth();
    api.getPreferences().then(setPrefs).catch(() => {});
    const t = setInterval(checkHealth, 30000);
    return () => clearInterval(t);
  }, [checkHealth]);

  const showWelcome = !chat.activeId && chat.messages.length === 0;

  return (
    <div className="flex h-full overflow-hidden">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        conversations={chat.conversations}
        loading={chat.listLoading}
        activeId={chat.activeId}
        search={chat.search}
        onSearch={chat.setSearch}
        onSelect={chat.selectConversation}
        onNew={() => { chat.newChat(); setSidebarOpen(false); }}
        onRename={chat.rename}
        onDelete={chat.remove}
        mode={chat.mode}
        onMode={(m) => { void chat.setMode(m); setSidebarOpen(false); }}
        onSettings={() => setPanel("settings")}
        displayName={prefs.display_name}
      />

      <main className="flex min-w-0 flex-1 flex-col">
        <ChatHeader
          onMenu={() => setSidebarOpen(true)}
          mode={chat.mode}
          health={health}
          healthError={healthError}
          canClear={Boolean(chat.activeId) && chat.messages.length > 0}
          onClear={chat.clear}
          onMarkets={() => setPanel("markets")}
        />

        {showWelcome ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 sm:px-6">
            <WelcomeScreen onPick={chat.send} llmReady={health ? health.llm.configured : null} />
            {chat.error && (
              <p role="alert" className="mx-auto mb-4 w-full max-w-3xl rounded-xl border border-accent/40 bg-accent/[0.06] px-4 py-3 text-sm text-paper">
                {chat.error.message}
              </p>
            )}
          </div>
        ) : (
          <MessageList
            messages={chat.messages}
            loading={chat.convLoading}
            streaming={chat.streaming}
            error={chat.error}
            onRetry={chat.retry}
            onDismissError={chat.dismissError}
            onRegenerate={chat.regenerate}
            onFeedback={chat.setFeedback}
          />
        )}

        <div className="shrink-0 px-3 pb-3 pt-2 sm:px-6 sm:pb-5">
          <Composer onSend={chat.send} onStop={chat.stop} streaming={chat.streaming} disabled={healthError} />
        </div>
      </main>

      {panel === "settings" && (
        <SettingsModal prefs={prefs} health={health} onClose={() => setPanel(null)}
          onSave={async (p) => setPrefs(await api.savePreferences(p))} />
      )}
      {panel === "markets" && <MarketPanel health={health} onClose={() => setPanel(null)} />}
    </div>
  );
}
