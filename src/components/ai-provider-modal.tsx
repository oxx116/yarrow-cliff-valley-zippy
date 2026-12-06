import { useEffect, useState } from "react";
import {
  AI_PROVIDER_PRESETS,
  DEFAULT_GEMINI_DISPLAY,
  MAX_CUSTOM_AI_SLOTS,
  maskApiKey,
  type AiProviderPresetMeta,
  type AiProviderStore,
  type CustomAiPresetId,
  type CustomAiProtocol,
  type CustomAiProviderSlot,
} from "@/lib/ai-providers";

function findPreset(id: CustomAiPresetId): AiProviderPresetMeta {
  return AI_PROVIDER_PRESETS.find((p) => p.id === id) ?? AI_PROVIDER_PRESETS[0];
}

export function AiProviderModal({
  open,
  onClose,
  store,
  onSelect,
  onSaveSlot,
  onDeleteSlot,
}: {
  open: boolean;
  onClose: () => void;
  store: AiProviderStore;
  onSelect: (id: string | null) => void;
  onSaveSlot: (slot: CustomAiProviderSlot, activate?: boolean) => void;
  onDeleteSlot: (id: string) => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [presetId, setPresetId] = useState<CustomAiPresetId>("deepseek");
  const [label, setLabel] = useState("DeepSeek");
  const [protocol, setProtocol] = useState<CustomAiProtocol>("openai-compat");
  const [baseUrl, setBaseUrl] = useState("https://api.deepseek.com");
  const [model, setModel] = useState("deepseek-chat");
  const [apiKey, setApiKey] = useState("");
  const [revealKey, setRevealKey] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, open]);

  if (!open) return null;

  const activePreset = findPreset(presetId);

  const openNewForm = (initialPreset: CustomAiPresetId = "deepseek") => {
    const meta = findPreset(initialPreset);
    setEditingId(null);
    setPresetId(meta.id);
    setLabel(meta.shortName);
    setProtocol(meta.protocol);
    setBaseUrl(meta.defaultBaseUrl);
    setModel(meta.defaultModel);
    setApiKey("");
    setRevealKey(false);
    setFormError(null);
    setShowForm(true);
  };

  const openEditForm = (slot: CustomAiProviderSlot) => {
    setEditingId(slot.id);
    setPresetId(slot.preset);
    setLabel(slot.label);
    setProtocol(slot.protocol);
    setBaseUrl(slot.baseUrl);
    setModel(slot.model);
    setApiKey(slot.apiKey);
    setRevealKey(false);
    setFormError(null);
    setShowForm(true);
  };

  const handleChoosePreset = (nextId: CustomAiPresetId) => {
    const meta = findPreset(nextId);
    setPresetId(meta.id);
    setLabel(meta.shortName);
    setProtocol(meta.protocol);
    setBaseUrl(meta.defaultBaseUrl);
    setModel(meta.defaultModel);
    setFormError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanModel = model.trim();
    const cleanKey = apiKey.trim();
    const cleanUrl = baseUrl.trim();
    const cleanLabel = label.trim() || activePreset.shortName;

    if (!cleanModel) {
      setFormError("请填写模型名称（豆包请填写推理接入点 Endpoint ID）");
      return;
    }
    if (!cleanKey) {
      setFormError("请填写有效的 API Key");
      return;
    }
    if (protocol !== "gemini" && !/^https?:\/\/.+/i.test(cleanUrl)) {
      setFormError("请填写以 https:// 开头的有效 Base URL");
      return;
    }

    try {
      const slot: CustomAiProviderSlot = {
        id: editingId ?? `ai_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        preset: presetId,
        label: cleanLabel,
        protocol,
        baseUrl: cleanUrl || activePreset.defaultBaseUrl,
        model: cleanModel,
        apiKey: cleanKey,
      };
      onSaveSlot(slot, true);
      setShowForm(false);
      setEditingId(null);
      setFormError(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "保存失败");
    }
  };

  const canAddMore = store.slots.length < MAX_CUSTOM_AI_SLOTS;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="配置与切换 AI 模型"
    >
      <div
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#E6E1D6] bg-[#FAF9F5] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E6E1D6] pb-3">
          <div>
            <h3 className="text-base font-bold text-[#141413]">使用其他 AI · 多模型管理</h3>
            <p className="mt-0.5 text-xs text-[#7A7469]">
              最多可保存 {MAX_CUSTOM_AI_SLOTS} 个自定义 API 并随时一键切换；选中后将自动记忆并应用于全部股票。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭弹窗"
            className="grid size-7 place-items-center rounded-lg text-sm font-bold text-[#7A7469] hover:bg-[#EFECE4] hover:text-[#141413]"
          >
            ×
          </button>
        </div>

        {/* Default Backend Gemini Engine */}
        <div className="mt-4">
          <p className="text-[11px] font-semibold text-[#6B665C]">系统默认引擎</p>
          <div
            onClick={() => {
              onSelect(null);
              setShowForm(false);
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelect(null);
              }
            }}
            className={`mt-1.5 flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-all ${
              store.activeId === null
                ? "border-[#141413] bg-white shadow-2xs"
                : "border-[#E6E1D6] bg-white/70 hover:border-[#B5AEA1] hover:bg-white"
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#141413]">{DEFAULT_GEMINI_DISPLAY}</span>
                <span className="rounded-full bg-[#EAF4EE] px-2 py-0.5 text-[10px] font-semibold text-[#1d7a45]">
                  内置默认
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-[#8A8377]">
                使用服务端预置的 Gemini API（无需填写 Key，关闭联网搜索，纯量化数据分析）
              </p>
            </div>
            <span
              className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                store.activeId === null
                  ? "bg-[#141413] text-white"
                  : "border border-[#E6E1D6] bg-[#FAF9F5] text-[#544F46]"
              }`}
            >
              {store.activeId === null ? "当前使用" : "切换默认"}
            </span>
          </div>
        </div>

        {/* 3 Custom API Slots */}
        <div className="mt-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold text-[#6B665C]">
              自定义 API 槽位（{store.slots.length} / {MAX_CUSTOM_AI_SLOTS}）
            </p>
            {canAddMore && !showForm ? (
              <button
                type="button"
                onClick={() => openNewForm("deepseek")}
                className="rounded-lg bg-[#141413] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#2C2A26]"
              >
                + 添加自定义 AI
              </button>
            ) : null}
          </div>

          <div className="mt-2 grid gap-2">
            {store.slots.map((slot, index) => {
              const isActive = store.activeId === slot.id;
              return (
                <div
                  key={slot.id}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 transition-all ${
                    isActive
                      ? "border-[#C6613F] bg-white shadow-2xs ring-1 ring-[#C6613F]/20"
                      : "border-[#E6E1D6] bg-white/80 hover:border-[#B5AEA1] hover:bg-white"
                  }`}
                >
                  <div
                    className="min-w-0 flex-1 cursor-pointer"
                    onClick={() => onSelect(slot.id)}
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-[#EFECE4] px-1.5 py-0.5 text-[9.5px] font-semibold text-[#544F46]">
                        槽位 {index + 1}
                      </span>
                      <span className="text-xs font-bold text-[#141413]">{slot.label}</span>
                      <span className="truncate font-mono text-[11px] text-[#544F46]">
                        {slot.model}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[10.5px] text-[#8A8377]">
                      Key: {maskApiKey(slot.apiKey)} · {slot.baseUrl}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSelect(slot.id)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        isActive
                          ? "bg-[#C6613F] text-white"
                          : "border border-[#E6E1D6] bg-[#FAF9F5] text-[#141413] hover:bg-[#141413] hover:text-white"
                      }`}
                    >
                      {isActive ? "使用中" : "启用"}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditForm(slot)}
                      className="rounded-lg border border-[#E6E1D6] bg-white px-2 py-1 text-[11px] font-medium text-[#544F46] hover:border-[#141413] hover:text-[#141413]"
                    >
                      编辑
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteSlot(slot.id);
                        if (editingId === slot.id) {
                          setShowForm(false);
                          setEditingId(null);
                        }
                      }}
                      className="rounded-lg border border-[#E6E1D6] bg-white px-2 py-1 text-[11px] font-medium text-[#B83B2E] hover:border-[#B83B2E] hover:bg-[#FBECEB]"
                    >
                      删除
                    </button>
                  </div>
                </div>
              );
            })}

            {store.slots.length === 0 && !showForm ? (
              <button
                type="button"
                onClick={() => openNewForm("deepseek")}
                className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-[#D3CCB9] bg-white/50 px-4 py-4 text-xs font-semibold text-[#544F46] transition-colors hover:border-[#141413] hover:bg-white hover:text-[#141413]"
              >
                + 添加 DeepSeek / 豆包 / Kimi / Claude / OpenAI 等自定义 API（最多 3 个）
              </button>
            ) : null}
          </div>
        </div>

        {/* Add / Edit Form */}
        {showForm ? (
          <form
            onSubmit={handleSubmit}
            className="mt-4 rounded-xl border border-[#E6E1D6] bg-white p-4 shadow-2xs"
          >
            <div className="flex items-center justify-between border-b border-[#EFECE4] pb-2">
              <p className="text-xs font-bold text-[#141413]">
                {editingId ? "编辑自定义 AI 配置" : "新增自定义 AI 配置"}
              </p>
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setEditingId(null);
                }}
                className="text-[11px] text-[#8A8377] hover:text-[#141413]"
              >
                取消
              </button>
            </div>

            {/* Preset Provider Selector */}
            <div className="mt-3">
              <label className="block text-[11px] font-semibold text-[#544F46]">
                选择模型服务商
              </label>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {AI_PROVIDER_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleChoosePreset(p.id)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      presetId === p.id
                        ? "border-[#141413] bg-[#141413] text-white"
                        : "border-[#E6E1D6] bg-[#FAF9F5] text-[#544F46] hover:border-[#B5AEA1] hover:bg-white"
                    }`}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-[10.5px] text-[#8A8377]">{activePreset.hint}</p>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-semibold text-[#544F46]">显示名称</label>
                <input
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="例如 DeepSeek"
                  className="mt-1 w-full rounded-lg border border-[#E6E1D6] bg-[#FAF9F5] px-2.5 py-1.5 text-xs text-[#141413] outline-none focus:border-[#141413] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#544F46]">
                  模型名称 / Endpoint ID
                </label>
                <input
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder={activePreset.modelPlaceholder}
                  className="mt-1 w-full rounded-lg border border-[#E6E1D6] bg-[#FAF9F5] px-2.5 py-1.5 font-mono text-xs text-[#141413] outline-none focus:border-[#141413] focus:bg-white"
                />
                {activePreset.suggestedModels.length > 0 ? (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {activePreset.suggestedModels.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setModel(m)}
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                          model === m
                            ? "bg-[#EFECE4] font-semibold text-[#141413]"
                            : "bg-[#FAF9F5] text-[#7A7469] hover:text-[#141413]"
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>

            <div className="mt-3">
              <label className="block text-[11px] font-semibold text-[#544F46]">Base URL</label>
              <input
                type="url"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="https://api.deepseek.com"
                className="mt-1 w-full rounded-lg border border-[#E6E1D6] bg-[#FAF9F5] px-2.5 py-1.5 font-mono text-xs text-[#141413] outline-none focus:border-[#141413] focus:bg-white"
              />
            </div>

            <div className="mt-3">
              <label className="block text-[11px] font-semibold text-[#544F46]">API Key</label>
              <div className="mt-1 flex items-center gap-1.5">
                <input
                  type={revealKey ? "text" : "password"}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={activePreset.keyPlaceholder}
                  autoComplete="off"
                  className="w-full rounded-lg border border-[#E6E1D6] bg-[#FAF9F5] px-2.5 py-1.5 font-mono text-xs text-[#141413] outline-none focus:border-[#141413] focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setRevealKey((v) => !v)}
                  className="shrink-0 rounded-lg border border-[#E6E1D6] bg-[#FAF9F5] px-2.5 py-1.5 text-[11px] font-medium text-[#544F46] hover:bg-white"
                >
                  {revealKey ? "隐藏" : "显示"}
                </button>
              </div>
            </div>

            {formError ? (
              <p className="mt-2.5 rounded-lg bg-[#FBECEB] px-2.5 py-1.5 text-[11px] font-medium text-[#B83B2E]">
                {formError}
              </p>
            ) : null}

            <div className="mt-3.5 flex items-center justify-between gap-2">
              <span className="text-[10px] text-[#8A8377]">
                Key 仅存于本地浏览器，经本站后端代理转发，不污染全局配置。
              </span>
              <button
                type="submit"
                className="shrink-0 rounded-lg bg-[#141413] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#2C2A26]"
              >
                保存并立即启用
              </button>
            </div>
          </form>
        ) : null}
      </div>
    </div>
  );
}
