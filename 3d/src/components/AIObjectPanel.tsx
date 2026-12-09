import React, { useEffect, useRef, useState } from 'react';
import {
  ImagePlus,
  KeyRound,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { CustomObjectBlueprint } from '../types/partStudio';
import {
  fetchAvailableGeminiModels,
  generateBlueprintWithAI,
  type AIChatTurn,
  type GeminiModelOption,
} from '../engine/aiObjectBuilder';
import { ObjectPreview } from './ObjectPreview';

const AI_KEY_SS = 'strataplan_ai_key';

interface AIObjectPanelProps {
  defaultElementType: 'object' | 'door' | 'window';
  draftBp: CustomObjectBlueprint | null;
  onDraftChange: (bp: CustomObjectBlueprint | null) => void;
  viewMode: '2d' | '3d';
  onViewModeChange: (mode: '2d' | '3d') => void;
  onSaveBlueprint: (bp: CustomObjectBlueprint) => void;
}

export const AIObjectPanel: React.FC<AIObjectPanelProps> = ({
  defaultElementType,
  draftBp,
  onDraftChange,
  viewMode,
  onViewModeChange,
  onSaveBlueprint,
}) => {
  const [apiKey, setApiKey] = useState<string>(
    () => sessionStorage.getItem(AI_KEY_SS) ?? ''
  );
  const [models, setModels] = useState<GeminiModelOption[]>([]);
  const [selectedModelId, setSelectedModelId] = useState<string>('gemini-3.8-flash');
  const [loadingModels, setLoadingModels] = useState<boolean>(false);
  const [elementType, setElementType] = useState<'object' | 'door' | 'window'>(
    defaultElementType
  );
  const [resizableChoice, setResizableChoice] = useState<
    'auto' | 'fixed' | 'resizable'
  >('auto');
  const [prompt, setPrompt] = useState<string>('');
  const [imageDataUrl, setImageDataUrl] = useState<string | undefined>(
    undefined
  );
  const [history, setHistory] = useState<AIChatTurn[]>([
    {
      role: 'model',
      text: 'Upload a reference photo (optional) and describe the object, door, or window with target dimensions.',
    },
  ]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleApiKeyChange = (val: string) => {
    setApiKey(val);
    if (val) {
      sessionStorage.setItem(AI_KEY_SS, val);
    } else {
      sessionStorage.removeItem(AI_KEY_SS);
    }
  };

  const loadModels = async (key: string) => {
    const trimmed = key.trim();
    if (trimmed.length < 15) {
      setModels([]);
      return;
    }
    setLoadingModels(true);
    setErrorMsg(null);
    try {
      const { models: list, recommendedId } = await fetchAvailableGeminiModels(
        trimmed
      );
      setModels(list);
      if (recommendedId) {
        setSelectedModelId(recommendedId);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingModels(false);
    }
  };

  useEffect(() => {
    if (apiKey.trim().length >= 20) {
      const t = window.setTimeout(() => {
        loadModels(apiKey);
      }, 350);
      return () => window.clearTimeout(t);
    } else {
      setModels([]);
    }
  }, [apiKey]);

  const handleClearKey = () => {
    setApiKey('');
    setModels([]);
    sessionStorage.removeItem(AI_KEY_SS);
  };

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSend = async () => {
    const text = prompt.trim();
    if (!text && !imageDataUrl) return;
    setErrorMsg(null);
    setSavedNotice(null);

    const userMsg = text || 'Build this element from the uploaded image.';
    const nextHistory: AIChatTurn[] = [
      ...history,
      { role: 'user', text: userMsg, imageDataUrl },
    ];
    setHistory(nextHistory);
    setPrompt('');
    const pendingImg = imageDataUrl;
    setImageDataUrl(undefined);
    setIsLoading(true);

    try {
      const res = await generateBlueprintWithAI({
        apiKey,
        modelId: selectedModelId,
        elementType,
        prompt: userMsg,
        imageDataUrl: pendingImg,
        resizableChoice,
        history: history.filter((h) => h.role === 'user' || h.role === 'model'),
        currentBlueprint: draftBp,
      });
      setHistory((prev) => [...prev, { role: 'model', text: res.reply }]);
      if (res.blueprint) {
        onDraftChange(res.blueprint);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setIsLoading(false);
    }
  };

  const handleSave = () => {
    if (!draftBp) return;
    onSaveBlueprint(draftBp);
    setSavedNotice(`Saved "${draftBp.label}" to catalog!`);
  };

  return (
    <div className="ps-ai-panel">
      <div className="ps-sub-title">
        <Sparkles size={13} style={{ marginRight: 5, verticalAlign: '-2px' }} />
        AI Element Builder
      </div>

      {/* API Key input + Clear button */}
      <div className="ps-ai-key-row">
        <KeyRound size={12} className="ps-ai-key-icon" />
        <input
          type="password"
          className="ps-ai-key-input"
          placeholder="Gemini API Key..."
          value={apiKey}
          onChange={(e) => handleApiKeyChange(e.target.value)}
        />
        {apiKey && (
          <button
            type="button"
            className="ps-ai-clear-btn"
            onClick={handleClearKey}
            title="Delete API key from session"
          >
            Clear
          </button>
        )}
      </div>

      {/* Available Models Dropdown (pre-selects cheapest Flash-Lite / Flash model) */}
      {apiKey.trim().length >= 15 && (
        <div className="ps-ai-key-row">
          <select
            className="ps-obj-select"
            value={selectedModelId}
            onChange={(e) => setSelectedModelId(e.target.value)}
            disabled={loadingModels || models.length === 0}
            aria-label="Select Gemini model"
          >
            {models.length === 0 ? (
              <option value={selectedModelId}>
                {loadingModels ? 'Loading models...' : selectedModelId}
              </option>
            ) : (
              models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id} ({m.tierNote})
                </option>
              ))
            )}
          </select>
          <button
            type="button"
            className="ps-ai-icon-btn"
            onClick={() => loadModels(apiKey)}
            title="Refresh available models"
            disabled={loadingModels}
          >
            <RefreshCw size={12} />
          </button>
        </div>
      )}

      {/* Element Type Selector */}
      <div className="ps-ai-pills">
        {(['object', 'door', 'window'] as const).map((t) => (
          <button
            key={t}
            type="button"
            className={`ps-ai-pill ${elementType === t ? 'active' : ''}`}
            onClick={() => setElementType(t)}
          >
            {t === 'object' ? 'Object' : t === 'door' ? 'Door' : 'Window'}
          </button>
        ))}
      </div>

      {/* Dimensions Mode Selector */}
      {elementType === 'object' && (
        <div className="ps-ai-dim-row">
          <span className="ps-stepper-label">Size:</span>
          {(['auto', 'fixed', 'resizable'] as const).map((m) => (
            <button
              key={m}
              type="button"
              className={`ps-ai-mini-pill ${resizableChoice === m ? 'active' : ''}`}
              onClick={() => setResizableChoice(m)}
            >
              {m === 'auto' ? 'Ask' : m === 'fixed' ? 'Fixed' : 'Adjustable'}
            </button>
          ))}
        </div>
      )}

      {/* Chat History */}
      <div className="ps-ai-chat">
        {history.map((turn, i) => (
          <div key={i} className={`ps-ai-msg ${turn.role}`}>
            {turn.imageDataUrl && (
              <img
                src={turn.imageDataUrl}
                alt="Reference"
                className="ps-ai-msg-img"
              />
            )}
            <span>{turn.text}</span>
          </div>
        ))}
        {isLoading && (
          <div className="ps-ai-msg model">Designing 3D &amp; 2D model...</div>
        )}
        {errorMsg && <div className="ps-ai-error">{errorMsg}</div>}
      </div>

      {/* Generated Draft Preview + Save */}
      {draftBp && (
        <div className="ps-ai-preview-box">
          <div className="ps-ai-preview-head">
            <span className="ps-ai-preview-title">{draftBp.label}</span>
            <div className="ps-obj-preview-toggle">
              <button
                type="button"
                className={viewMode === '2d' ? 'active' : ''}
                onClick={() => onViewModeChange('2d')}
              >
                2D
              </button>
              <button
                type="button"
                className={viewMode === '3d' ? 'active' : ''}
                onClick={() => onViewModeChange('3d')}
              >
                3D
              </button>
            </div>
          </div>

          <div className="ps-ai-preview-stage">
            <ObjectPreview
              kind={draftBp.id}
              mode={viewMode}
              blueprint={draftBp}
            />
            <div className="ps-ai-preview-meta">
              <span>
                {Math.round(draftBp.w * 100)}×{Math.round(draftBp.d * 100)}×
                {Math.round(draftBp.h * 100)} cm
              </span>
              {draftBp.elementType === 'object' && (
                <label className="ps-ai-resize-check">
                  <input
                    type="checkbox"
                    checked={draftBp.resizable}
                    onChange={(e) =>
                      onDraftChange({ ...draftBp, resizable: e.target.checked })
                    }
                  />
                  <span>Adjustable W/L/H</span>
                </label>
              )}
            </div>
          </div>

          <button type="button" className="ps-ai-save-btn" onClick={handleSave}>
            Save to Catalog
          </button>
          {savedNotice && <div className="ps-ai-saved">{savedNotice}</div>}
        </div>
      )}

      {/* Pending Image Thumbnail */}
      {imageDataUrl && (
        <div className="ps-ai-pending-img">
          <img src={imageDataUrl} alt="Upload preview" />
          <button
            type="button"
            onClick={() => setImageDataUrl(undefined)}
            title="Remove image"
          >
            <Trash2 size={12} />
          </button>
        </div>
      )}

      {/* Prompt Input + Image Upload + Send */}
      <div className="ps-ai-compose">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={handleImagePick}
        />
        <button
          type="button"
          className="ps-ai-icon-btn"
          onClick={() => fileInputRef.current?.click()}
          title="Upload reference image"
        >
          <ImagePlus size={14} />
        </button>
        <input
          type="text"
          className="ps-ai-prompt-input"
          placeholder="Describe object & dimensions..."
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSend();
            }
          }}
        />
        <button
          type="button"
          className="ps-ai-send-btn"
          onClick={handleSend}
          disabled={isLoading}
          title="Generate"
        >
          <Send size={13} />
        </button>
      </div>
    </div>
  );
};
