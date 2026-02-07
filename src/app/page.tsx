"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import {
  PROMPT_LIBRARY,
  buildPrompt,
  getTemplateVariables,
  getCategories,
  TEMPERATURE_PRESETS,
  type PromptTemplate,
} from "@/lib/prompts";

const INPUT_COST_PER_TOKEN = 0.10 / 1_000_000;
const OUTPUT_COST_PER_TOKEN = 0.40 / 1_000_000;
const STORAGE_KEY = "ai-chatbot-chats-v2";

interface Message {
  role: "user" | "assistant";
  content: string;
}

interface Usage {
  inputTokens: number;
  outputTokens: number;
  cost: number;
}

interface Chat {
  id: string;
  title: string;
  messages: Message[];
  promptId: string;
  promptVariables: Record<string, string>;
  temperature: number;
  usage: Usage;
  createdAt: number;
}

// For A/B Testing
interface ABTestResult {
  promptA: string;
  promptB: string;
  responseA: string;
  responseB: string;
  userInput: string;
}

function loadChats(): Chat[] {
  if (typeof window === "undefined") return [];
  const stored = localStorage.getItem(STORAGE_KEY);
  return stored ? JSON.parse(stored) : [];
}

function saveChats(chats: Chat[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(chats));
}

function createChat(): Chat {
  return {
    id: crypto.randomUUID(),
    title: "New Chat",
    messages: [],
    promptId: "helpful-assistant",
    promptVariables: {},
    temperature: 0.7,
    usage: { inputTokens: 0, outputTokens: 0, cost: 0 },
    createdAt: Date.now(),
  };
}

// --- Confirm Dialog Component ---
function ConfirmDialog({
  message,
  onConfirm,
  onCancel,
}: {
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 animate-in fade-in duration-150">
      <div className="mx-4 w-full max-w-sm rounded-xl border border-zinc-700 bg-zinc-900 p-6 shadow-2xl animate-in zoom-in-95 duration-200">
        <p className="text-sm text-zinc-200">{message}</p>
        <div className="mt-4 flex justify-end gap-3">
          <button
            onClick={onCancel}
            className="rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-red-500"
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}

// --- Typewriter Hook ---
function useTypewriter(text: string, isNew: boolean, speed = 12) {
  const [displayedText, setDisplayedText] = useState(isNew ? "" : text);

  useEffect(() => {
    if (!isNew) {
      setDisplayedText(text);
      return;
    }

    setDisplayedText("");
    let i = 0;

    const interval = setInterval(() => {
      i++;
      setDisplayedText(text.slice(0, i));
      if (i >= text.length) {
        clearInterval(interval);
      }
    }, speed);

    return () => clearInterval(interval);
  }, [text, isNew, speed]);

  return displayedText;
}

// --- Typewriter Message Component ---
function TypewriterMessage({ content, isNew }: { content: string; isNew: boolean }) {
  const displayed = useTypewriter(content, isNew);

  return (
    <>
      {displayed}
      {isNew && displayed.length < content.length && (
        <span className="inline-block w-1.5 h-4 ml-0.5 bg-zinc-400 animate-pulse align-middle" />
      )}
    </>
  );
}

export default function Home() {
  const [chats, setChats] = useState<Chat[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [confirmAction, setConfirmAction] = useState<{
    message: string;
    action: () => void;
  } | null>(null);
  const [lastAssistantIndex, setLastAssistantIndex] = useState<number | null>(null);

  // A/B Testing mode
  const [abTestMode, setAbTestMode] = useState(false);
  const [abTestLoading, setAbTestLoading] = useState(false);
  const [abTestResult, setAbTestResult] = useState<ABTestResult | null>(null);
  const [selectedVariantA, setSelectedVariantA] = useState<string | null>(null);
  const [selectedVariantB, setSelectedVariantB] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stored = loadChats();
    if (stored.length > 0) {
      setChats(stored);
      setActiveChatId(stored[0].id);
    } else {
      const first = createChat();
      setChats([first]);
      setActiveChatId(first.id);
    }
    if (window.innerWidth >= 768) {
      setSidebarOpen(true);
    }
  }, []);

  useEffect(() => {
    if (chats.length > 0) {
      saveChats(chats);
    }
  }, [chats]);

  const activeChat = chats.find((c) => c.id === activeChatId) || null;
  const activePrompt = PROMPT_LIBRARY.find((p) => p.id === activeChat?.promptId);

  const filteredChats = searchQuery
    ? chats.filter(
        (c) =>
          c.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          c.messages.some((m) =>
            m.content.toLowerCase().includes(searchQuery.toLowerCase())
          )
      )
    : chats;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeChat?.messages]);

  useEffect(() => {
    setLastAssistantIndex(null);
  }, [activeChatId]);

  const updateActiveChat = useCallback(
    (updater: (chat: Chat) => Chat) => {
      setChats((prev) =>
        prev.map((c) => (c.id === activeChatId ? updater(c) : c))
      );
    },
    [activeChatId]
  );

  const closeSidebarOnMobile = () => {
    if (window.innerWidth < 768) {
      setSidebarOpen(false);
    }
  };

  const handleNewChat = () => {
    const newChat = createChat();
    setChats((prev) => [newChat, ...prev]);
    setActiveChatId(newChat.id);
    setInput("");
    setLastAssistantIndex(null);
    closeSidebarOnMobile();
  };

  const handleSelectChat = (id: string) => {
    setActiveChatId(id);
    closeSidebarOnMobile();
  };

  const handleDeleteChat = (id: string) => {
    setConfirmAction({
      message: "Are you sure you want to delete this chat? This can't be undone.",
      action: () => {
        setChats((prev) => {
          const remaining = prev.filter((c) => c.id !== id);
          if (remaining.length === 0) {
            const fresh = createChat();
            setActiveChatId(fresh.id);
            return [fresh];
          }
          if (activeChatId === id) {
            setActiveChatId(remaining[0].id);
          }
          return remaining;
        });
        setConfirmAction(null);
      },
    });
  };

  const handleClearAllChats = () => {
    setConfirmAction({
      message: "Delete all chats? This will remove your entire conversation history.",
      action: () => {
        const fresh = createChat();
        setChats([fresh]);
        setActiveChatId(fresh.id);
        setLastAssistantIndex(null);
        setConfirmAction(null);
      },
    });
  };

  // Build the final system prompt with variables filled in
  const getFinalSystemPrompt = (): string => {
    if (!activePrompt) return "You are a helpful assistant.";
    return buildPrompt(activePrompt.prompt, activeChat?.promptVariables || {});
  };

  const sendMessage = async () => {
    const trimmed = input.trim();
    if (!trimmed || loading || !activeChat) return;

    const userMessage: Message = { role: "user", content: trimmed };
    const updatedMessages = [...activeChat.messages, userMessage];

    const isFirstMessage = activeChat.messages.length === 0;
    updateActiveChat((c) => ({
      ...c,
      messages: updatedMessages,
      title: isFirstMessage ? trimmed.slice(0, 40) + (trimmed.length > 40 ? "..." : "") : c.title,
    }));
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: updatedMessages,
          systemPrompt: getFinalSystemPrompt(),
          temperature: activeChat.temperature,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Something went wrong");
      }

      const messageCost =
        data.usage.inputTokens * INPUT_COST_PER_TOKEN +
        data.usage.outputTokens * OUTPUT_COST_PER_TOKEN;

      setLastAssistantIndex(updatedMessages.length);

      updateActiveChat((c) => ({
        ...c,
        messages: [...updatedMessages, { role: "assistant" as const, content: data.reply }],
        usage: {
          inputTokens: c.usage.inputTokens + data.usage.inputTokens,
          outputTokens: c.usage.outputTokens + data.usage.outputTokens,
          cost: c.usage.cost + messageCost,
        },
      }));
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "Something went wrong";
      updateActiveChat((c) => ({
        ...c,
        messages: [...updatedMessages, { role: "assistant" as const, content: `Error: ${errorMessage}` }],
      }));
    } finally {
      setLoading(false);
    }
  };

  // A/B Test: Send same message with two different prompts
  const runABTest = async () => {
    const trimmed = input.trim();
    if (!trimmed || abTestLoading || !selectedVariantA || !selectedVariantB) return;

    setAbTestLoading(true);
    setAbTestResult(null);

    try {
      const [resA, resB] = await Promise.all([
        fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: [{ role: "user", content: trimmed }],
            systemPrompt: selectedVariantA,
            temperature: activeChat?.temperature || 0.7,
          }),
        }),
        fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: [{ role: "user", content: trimmed }],
            systemPrompt: selectedVariantB,
            temperature: activeChat?.temperature || 0.7,
          }),
        }),
      ]);

      const [dataA, dataB] = await Promise.all([resA.json(), resB.json()]);

      setAbTestResult({
        promptA: selectedVariantA,
        promptB: selectedVariantB,
        responseA: dataA.reply || "Error",
        responseB: dataB.reply || "Error",
        userInput: trimmed,
      });
      setInput("");
    } catch (err) {
      console.error("A/B test error:", err);
    } finally {
      setAbTestLoading(false);
    }
  };

  // Get variables needed for current prompt
  const promptVariables = activePrompt ? getTemplateVariables(activePrompt.prompt) : [];

  return (
    <div className="relative flex h-screen bg-zinc-950 text-zinc-100">
      {/* Confirm Dialog */}
      {confirmAction && (
        <ConfirmDialog
          message={confirmAction.message}
          onConfirm={confirmAction.action}
          onCancel={() => setConfirmAction(null)}
        />
      )}

      {/* Overlay for mobile when sidebar is open */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-20 bg-black/50 transition-opacity duration-200 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <div
        className={`fixed inset-y-0 left-0 z-30 flex w-72 shrink-0 flex-col border-r border-zinc-800 bg-zinc-900 transition-all duration-300 ease-in-out md:static ${
          sidebarOpen
            ? "translate-x-0 md:w-72 md:opacity-100"
            : "-translate-x-full md:translate-x-0 md:w-0 md:overflow-hidden md:border-r-0 md:opacity-0"
        }`}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800">
          <span className="text-sm font-semibold">Chats</span>
          <button
            onClick={handleNewChat}
            className="rounded-md bg-blue-600 px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-blue-500"
          >
            + New
          </button>
        </div>
        <div className="px-3 py-2 border-b border-zinc-800">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search chats..."
            className="w-full rounded-md border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-blue-500 transition-colors"
          />
        </div>
        <div className="flex-1 overflow-y-auto">
          {filteredChats.length === 0 && searchQuery && (
            <p className="px-4 py-3 text-xs text-zinc-600">No chats found.</p>
          )}
          {filteredChats.map((chat) => (
            <div
              key={chat.id}
              className={`group flex items-center gap-2 px-4 py-2.5 cursor-pointer border-b border-zinc-800/50 transition-colors duration-150 ${
                chat.id === activeChatId
                  ? "bg-zinc-800"
                  : "hover:bg-zinc-800/50"
              }`}
              onClick={() => handleSelectChat(chat.id)}
            >
              <span className="flex-1 truncate text-sm">{chat.title}</span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleDeleteChat(chat.id);
                }}
                className="hidden text-zinc-500 hover:text-red-400 group-hover:block text-xs transition-colors"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
        <div className="border-t border-zinc-800 px-4 py-3">
          <button
            onClick={handleClearAllChats}
            className="w-full rounded-md border border-zinc-700 px-3 py-1.5 text-xs text-zinc-500 transition-colors hover:border-red-500/50 hover:text-red-400"
          >
            Clear all chats
          </button>
        </div>
      </div>

      {/* Main area */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Header */}
        <header className="flex items-center justify-between border-b border-zinc-800 px-3 py-3 sm:px-6">
          <div className="flex items-center gap-2 min-w-0 sm:gap-3">
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="shrink-0 rounded-md border border-zinc-700 px-2 py-1 text-sm text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100"
            >
              {sidebarOpen ? "◀" : "▶"}
            </button>
            <h1 className="truncate text-base font-semibold sm:text-lg">
              {activeChat?.title || "AI Chatbot"}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setAbTestMode(!abTestMode)}
              className={`shrink-0 rounded-md border px-2 py-1 text-xs transition-colors ${
                abTestMode
                  ? "border-purple-500 bg-purple-500/20 text-purple-300"
                  : "border-zinc-700 text-zinc-400 hover:bg-zinc-800"
              }`}
            >
              A/B Test
            </button>
          </div>
        </header>

        {/* Prompt Settings Panel */}
        <div className="border-b border-zinc-800 bg-zinc-900 px-3 py-3 sm:px-6 space-y-3">
          {/* Prompt Selection */}
          <div className="flex flex-wrap gap-2 items-center">
            <label className="text-xs text-zinc-500 w-16">Prompt:</label>
            <select
              value={activeChat?.promptId || "helpful-assistant"}
              onChange={(e) =>
                updateActiveChat((c) => ({
                  ...c,
                  promptId: e.target.value,
                  promptVariables: {},
                }))
              }
              className="flex-1 min-w-0 rounded-md border border-zinc-700 bg-zinc-800 px-2 py-1.5 text-xs text-zinc-100 outline-none focus:border-blue-500 transition-colors"
            >
              {getCategories().map((category) => (
                <optgroup key={category} label={category.toUpperCase()}>
                  {PROMPT_LIBRARY.filter((p) => p.category === category).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          {/* Variable Inputs */}
          {promptVariables.length > 0 && (
            <div className="flex flex-wrap gap-2 items-center">
              <label className="text-xs text-zinc-500 w-16">Variables:</label>
              <div className="flex flex-wrap gap-2">
                {promptVariables.map((varName) => (
                  <input
                    key={varName}
                    type="text"
                    placeholder={`{${varName}}`}
                    value={activeChat?.promptVariables[varName] || ""}
                    onChange={(e) =>
                      updateActiveChat((c) => ({
                        ...c,
                        promptVariables: {
                          ...c.promptVariables,
                          [varName]: e.target.value,
                        },
                      }))
                    }
                    className="w-24 rounded-md border border-zinc-700 bg-zinc-800 px-2 py-1 text-xs text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-blue-500 transition-colors"
                  />
                ))}
              </div>
            </div>
          )}

          {/* Temperature Slider */}
          <div className="flex flex-wrap gap-2 items-center">
            <label className="text-xs text-zinc-500 w-16">Temp:</label>
            <input
              type="range"
              min="0"
              max="2"
              step="0.1"
              value={activeChat?.temperature || 0.7}
              onChange={(e) =>
                updateActiveChat((c) => ({ ...c, temperature: parseFloat(e.target.value) }))
              }
              className="flex-1 max-w-32 accent-blue-500"
            />
            <span className="text-xs text-zinc-400 w-8">{activeChat?.temperature?.toFixed(1)}</span>
            <div className="flex gap-1">
              {Object.entries(TEMPERATURE_PRESETS).map(([key, preset]) => (
                <button
                  key={key}
                  onClick={() => updateActiveChat((c) => ({ ...c, temperature: preset.value }))}
                  className={`rounded px-2 py-0.5 text-xs transition-colors ${
                    activeChat?.temperature === preset.value
                      ? "bg-blue-600 text-white"
                      : "bg-zinc-800 text-zinc-400 hover:bg-zinc-700"
                  }`}
                  title={preset.description}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Show current prompt */}
          <div className="text-xs text-zinc-600 bg-zinc-800/50 rounded p-2 font-mono">
            {getFinalSystemPrompt()}
          </div>
        </div>

        {/* A/B Test Mode */}
        {abTestMode ? (
          <div className="flex-1 overflow-y-auto p-4">
            <div className="max-w-4xl mx-auto space-y-4">
              <h2 className="text-lg font-semibold text-center">A/B Prompt Testing</h2>
              <p className="text-xs text-zinc-500 text-center">
                Compare two prompts side by side to see which gives better results
              </p>

              {/* Prompt A/B Selection */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-zinc-500 mb-1">Prompt A:</label>
                  <textarea
                    value={selectedVariantA || ""}
                    onChange={(e) => setSelectedVariantA(e.target.value)}
                    placeholder="Enter first prompt..."
                    className="w-full h-24 rounded-md border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-blue-500 transition-colors resize-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-500 mb-1">Prompt B:</label>
                  <textarea
                    value={selectedVariantB || ""}
                    onChange={(e) => setSelectedVariantB(e.target.value)}
                    placeholder="Enter second prompt..."
                    className="w-full h-24 rounded-md border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-purple-500 transition-colors resize-none"
                  />
                </div>
              </div>

              {/* Quick preset buttons */}
              {activePrompt?.variants && (
                <div className="flex gap-2 flex-wrap">
                  <span className="text-xs text-zinc-500">Load variants:</span>
                  {activePrompt.variants.map((v) => (
                    <button
                      key={v.id}
                      onClick={() => {
                        if (!selectedVariantA) setSelectedVariantA(v.prompt);
                        else if (!selectedVariantB) setSelectedVariantB(v.prompt);
                      }}
                      className="text-xs bg-zinc-800 hover:bg-zinc-700 px-2 py-1 rounded transition-colors"
                    >
                      {v.name}
                    </button>
                  ))}
                  <button
                    onClick={() => setSelectedVariantA(activePrompt.prompt)}
                    className="text-xs bg-zinc-800 hover:bg-zinc-700 px-2 py-1 rounded transition-colors"
                  >
                    Original
                  </button>
                </div>
              )}

              {/* Results */}
              {abTestResult && (
                <div className="grid grid-cols-2 gap-4 mt-4">
                  <div className="rounded-lg border border-blue-500/30 bg-blue-500/10 p-4">
                    <h3 className="text-xs font-semibold text-blue-400 mb-2">Response A</h3>
                    <p className="text-sm whitespace-pre-wrap">{abTestResult.responseA}</p>
                  </div>
                  <div className="rounded-lg border border-purple-500/30 bg-purple-500/10 p-4">
                    <h3 className="text-xs font-semibold text-purple-400 mb-2">Response B</h3>
                    <p className="text-sm whitespace-pre-wrap">{abTestResult.responseB}</p>
                  </div>
                </div>
              )}

              {/* A/B Test Input */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && runABTest()}
                  placeholder="Enter test message..."
                  disabled={abTestLoading}
                  className="flex-1 rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-2.5 text-sm text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-blue-500 disabled:opacity-50 transition-colors"
                />
                <button
                  onClick={runABTest}
                  disabled={abTestLoading || !input.trim() || !selectedVariantA || !selectedVariantB}
                  className="shrink-0 rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 px-5 py-2.5 text-sm font-medium text-white transition-all hover:from-blue-500 hover:to-purple-500 active:scale-95 disabled:opacity-50"
                >
                  {abTestLoading ? "Testing..." : "Run A/B Test"}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-3 py-4 sm:px-6">
              {(!activeChat || activeChat.messages.length === 0) && (
                <div className="flex h-full items-center justify-center">
                  <p className="text-zinc-600">Send a message to start chatting.</p>
                </div>
              )}
              <div className="mx-auto max-w-3xl space-y-4">
                {activeChat?.messages.map((msg, i) => {
                  const isNewAssistant = msg.role === "assistant" && i === lastAssistantIndex;

                  return (
                    <div
                      key={i}
                      className="animate-in fade-in slide-in-from-bottom-2 duration-300"
                    >
                      <div className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                        <div
                          className={`max-w-[90%] rounded-lg px-3 py-2 text-sm leading-relaxed whitespace-pre-wrap sm:max-w-[80%] sm:px-4 sm:py-2.5 ${
                            msg.role === "user"
                              ? "bg-blue-600 text-white"
                              : "bg-zinc-800 text-zinc-100"
                          }`}
                        >
                          {msg.role === "assistant" ? (
                            <TypewriterMessage content={msg.content} isNew={isNewAssistant} />
                          ) : (
                            msg.content
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
                {loading && (
                  <div className="flex justify-start animate-in fade-in duration-300">
                    <div className="rounded-lg bg-zinc-800 px-3 py-2 text-sm text-zinc-400 sm:px-4 sm:py-2.5">
                      <span className="inline-flex gap-1">
                        <span className="h-2 w-2 rounded-full bg-zinc-500 animate-bounce" style={{ animationDelay: "0ms" }} />
                        <span className="h-2 w-2 rounded-full bg-zinc-500 animate-bounce" style={{ animationDelay: "150ms" }} />
                        <span className="h-2 w-2 rounded-full bg-zinc-500 animate-bounce" style={{ animationDelay: "300ms" }} />
                      </span>
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>
            </div>

            {/* Cost tracker */}
            <div className="border-t border-zinc-800 bg-zinc-900 px-3 py-2 sm:px-6">
              <div className="mx-auto flex max-w-3xl justify-between text-xs text-zinc-500">
                <span>
                  Tokens: {activeChat?.usage.inputTokens || 0} in / {activeChat?.usage.outputTokens || 0} out
                </span>
                <span>Cost: ${(activeChat?.usage.cost || 0).toFixed(4)}</span>
              </div>
            </div>

            {/* Input */}
            <div className="border-t border-zinc-800 px-3 py-3 sm:px-6 sm:py-4">
              <div className="mx-auto flex max-w-3xl gap-2 sm:gap-3">
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && sendMessage()}
                  placeholder="Type a message..."
                  disabled={loading}
                  className="flex-1 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2.5 text-sm text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-blue-500 disabled:opacity-50 sm:px-4 transition-colors"
                />
                <button
                  onClick={sendMessage}
                  disabled={loading || !input.trim()}
                  className="shrink-0 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition-all hover:bg-blue-500 active:scale-95 disabled:opacity-50 sm:px-5"
                >
                  Send
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
