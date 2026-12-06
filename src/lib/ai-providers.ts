import { useCallback, useEffect, useState } from "react";

export type CustomAiProtocol = "openai-compat" | "anthropic" | "gemini";

export type CustomAiPresetId =
  | "deepseek"
  | "doubao"
  | "kimi"
  | "claude"
  | "openai"
  | "custom-gemini"
  | "custom-openai";

export type CustomAiProviderSlot = {
  id: string;
  preset: CustomAiPresetId;
  label: string;
  protocol: CustomAiProtocol;
  baseUrl: string;
  model: string;
  apiKey: string;
};

export type AiProviderStore = {
  /** null = use backend default Gemini (gemini-3.5-flash-lite) */
  activeId: string | null;
  /** Up to 3 saved custom API slots */
  slots: CustomAiProviderSlot[];
};

export type AiProviderPresetMeta = {
  id: CustomAiPresetId;
  name: string;
  shortName: string;
  protocol: CustomAiProtocol;
  defaultBaseUrl: string;
  defaultModel: string;
  suggestedModels: string[];
  modelPlaceholder: string;
  keyPlaceholder: string;
  hint: string;
};

export const MAX_CUSTOM_AI_SLOTS = 3;
export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_GEMINI_DISPLAY = `Gemini · ${DEFAULT_GEMINI_MODEL}`;

export const AI_PROVIDER_PRESETS: readonly AiProviderPresetMeta[] = [
  {
    id: "deepseek",
    name: "DeepSeek",
    shortName: "DeepSeek",
    protocol: "openai-compat",
    defaultBaseUrl: "https://api.deepseek.com",
    defaultModel: "deepseek-chat",
    suggestedModels: ["deepseek-chat", "deepseek-reasoner"],
    modelPlaceholder: "deepseek-chat 或 deepseek-reasoner",
    keyPlaceholder: "sk-...",
    hint: "兼容 OpenAI 格式，推荐使用 deepseek-chat 响应最快",
  },
  {
    id: "doubao",
    name: "豆包（火山引擎）",
    shortName: "豆包",
    protocol: "openai-compat",
    defaultBaseUrl: "https://ark.cn-beijing.volces.com/api/v3",
    defaultModel: "",
    suggestedModels: ["doubao-1-5-pro-32k-250115", "doubao-1-5-lite-32k-250115"],
    modelPlaceholder: "填写推理接入点 ID（如 ep-2025xxxx）或模型名",
    keyPlaceholder: "火山引擎 Ark API Key",
    hint: "请在火山方舟控制台创建推理接入点，将 Endpoint ID 填入模型名称",
  },
  {
    id: "kimi",
    name: "Kimi（月之暗面）",
    shortName: "Kimi",
    protocol: "openai-compat",
    defaultBaseUrl: "https://api.moonshot.cn/v1",
    defaultModel: "kimi-k2",
    suggestedModels: ["moonshot-v1-8k", "kimi-k2"],
    modelPlaceholder: "moonshot-v1-8k 或 kimi-k2",
    keyPlaceholder: "sk-...",
    hint: "月之暗面 Moonshot 官方 OpenAI 兼容接口",
  },
  {
    id: "claude",
    name: "Claude（Anthropic）",
    shortName: "Claude",
    protocol: "anthropic",
    defaultBaseUrl: "https://api.anthropic.com/v1/messages",
    defaultModel: "claude-sonnet-4-5",
    suggestedModels: ["claude-sonnet-4-5", "claude-haiku-4-5"],
    modelPlaceholder: "claude-sonnet-4-5 或 claude-haiku-4-5",
    keyPlaceholder: "sk-ant-...",
    hint: "原生 Anthropic Messages 接口，支持官方或代理地址",
  },
  {
    id: "openai",
    name: "OpenAI",
    shortName: "OpenAI",
    protocol: "openai-compat",
    defaultBaseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-6.1-terra",
    suggestedModels: ["gpt-6.1-terra", "gpt-5.4-mini", "gpt-4.1", "gpt-4o-mini"],
    modelPlaceholder: "gpt-6.1-terra 或 gpt-4.1",
    keyPlaceholder: "sk-...",
    hint: "OpenAI 官方或兼容中转接口（自动兼容 GPT-5/GPT-6 默认温度规范）",
  },
  {
    id: "custom-gemini",
    name: "自定义 Gemini",
    shortName: "Gemini",
    protocol: "gemini",
    defaultBaseUrl: "https://generativelanguage.googleapis.com/v1beta",
    defaultModel: "gemini-3.5-flash-lite",
    suggestedModels: ["gemini-3.5-flash-lite", "gemini-3-flash-preview", "gemini-2.5-flash"],
    modelPlaceholder: "gemini-3.5-flash-lite",
    keyPlaceholder: "AIza... 或 AQ...",
    hint: "使用你自己的 Google Gemini API Key 调用原生接口",
  },
  {
    id: "custom-openai",
    name: "其他 OpenAI 兼容",
    shortName: "自定义",
    protocol: "openai-compat",
    defaultBaseUrl: "",
    defaultModel: "",
    suggestedModels: [],
    modelPlaceholder: "例如 qwen-plus / llama-3.3-70b",
    keyPlaceholder: "API Key",
    hint: "支持 OpenRouter、硅基流动、通义千问等任意 OpenAI 兼容接口",
  },
] as const;

const STORAGE_KEY = "metrictrader:ai-providers:v1";
const CHANGE_EVENT = "metrictrader:ai-provider-changed";

const EMPTY_STORE: AiProviderStore = { activeId: null, slots: [] };

export function readAiProviderStore(): AiProviderStore {
  if (typeof window === "undefined") return EMPTY_STORE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_STORE;
    const parsed = JSON.parse(raw) as Partial<AiProviderStore>;
    const slots = Array.isArray(parsed.slots)
      ? parsed.slots
          .filter(
            (item): item is CustomAiProviderSlot =>
              Boolean(item && item.id && item.model && item.apiKey && item.protocol),
          )
          .slice(0, MAX_CUSTOM_AI_SLOTS)
      : [];
    const activeId =
      typeof parsed.activeId === "string" && slots.some((s) => s.id === parsed.activeId)
        ? parsed.activeId
        : null;
    return { activeId, slots };
  } catch {
    return EMPTY_STORE;
  }
}

export function writeAiProviderStore(next: AiProviderStore) {
  if (typeof window === "undefined") return;
  const sanitized: AiProviderStore = {
    activeId:
      next.activeId && next.slots.some((s) => s.id === next.activeId) ? next.activeId : null,
    slots: next.slots.slice(0, MAX_CUSTOM_AI_SLOTS),
  };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

export function maskApiKey(key: string): string {
  const clean = key.trim();
  if (clean.length <= 8) return "••••••••";
  return `${clean.slice(0, 4)}•••${clean.slice(-4)}`;
}

export function formatSlotDisplayName(slot: CustomAiProviderSlot | null): string {
  if (!slot) return DEFAULT_GEMINI_DISPLAY;
  return `${slot.label} · ${slot.model}`;
}

export function useAiProviderStore() {
  const [store, setStore] = useState<AiProviderStore>(EMPTY_STORE);

  useEffect(() => {
    setStore(readAiProviderStore());
    const sync = () => setStore(readAiProviderStore());
    window.addEventListener(CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const activeSlot = store.activeId
    ? store.slots.find((s) => s.id === store.activeId) ?? null
    : null;

  const selectProvider = useCallback((id: string | null) => {
    const current = readAiProviderStore();
    const next: AiProviderStore = {
      ...current,
      activeId: id && current.slots.some((s) => s.id === id) ? id : null,
    };
    writeAiProviderStore(next);
    setStore(next);
  }, []);

  const saveSlot = useCallback((slot: CustomAiProviderSlot, activate = true) => {
    const current = readAiProviderStore();
    const existsIdx = current.slots.findIndex((s) => s.id === slot.id);
    const nextSlots = [...current.slots];
    if (existsIdx >= 0) {
      nextSlots[existsIdx] = slot;
    } else {
      if (nextSlots.length >= MAX_CUSTOM_AI_SLOTS) {
        throw new Error(`最多支持保存 ${MAX_CUSTOM_AI_SLOTS} 个自定义 API`);
      }
      nextSlots.push(slot);
    }
    const next: AiProviderStore = {
      activeId: activate ? slot.id : current.activeId,
      slots: nextSlots,
    };
    writeAiProviderStore(next);
    setStore(next);
  }, []);

  const deleteSlot = useCallback((id: string) => {
    const current = readAiProviderStore();
    const nextSlots = current.slots.filter((s) => s.id !== id);
    const next: AiProviderStore = {
      activeId: current.activeId === id ? null : current.activeId,
      slots: nextSlots,
    };
    writeAiProviderStore(next);
    setStore(next);
  }, []);

  return {
    store,
    activeSlot,
    selectProvider,
    saveSlot,
    deleteSlot,
  };
}
