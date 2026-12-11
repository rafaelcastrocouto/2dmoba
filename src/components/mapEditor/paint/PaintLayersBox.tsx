import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Check, Layers, Pencil, Plus, Trash2 } from 'lucide-react';
import { getSpriteDataUrl } from '../../../game/sprites';
import { ImageSpriteLayer } from '../types';

interface PaintLayersBoxProps {
  layers: ImageSpriteLayer[];
  activeLayerId: string;
  customSprites: Record<string, string>;
  eyeIconUrl?: string;
  layersIconUrl?: string;
  onSelectLayer: (layerId: string) => void;
  onToggleLayerVisibility: (layerId: string) => void;
  onRenameLayer: (layerId: string, name: string) => void;
  onChangeLayerOpacity: (layerId: string, opacity: number) => void;
  onMoveLayer: (layerId: string, direction: 'up' | 'down') => void;
  onAddLayer: () => void;
  onDeleteLayer: (layerId: string) => void;
  onMergeVisible: () => void;
}

export const PaintLayersBox: React.FC<PaintLayersBoxProps> = ({
  layers,
  activeLayerId,
  customSprites,
  eyeIconUrl,
  layersIconUrl,
  onSelectLayer,
  onToggleLayerVisibility,
  onRenameLayer,
  onChangeLayerOpacity,
  onMoveLayer,
  onAddLayer,
  onDeleteLayer,
  onMergeVisible,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const displayLayers = [...layers].reverse();
  const activeLayer = layers.find((l) => l.id === activeLayerId) ?? layers[layers.length - 1];
  const activeIndex = layers.findIndex((l) => l.id === activeLayer?.id);

  const commitRename = (layerId: string, fallback: string) => {
    const trimmed = editDraft.trim();
    if (trimmed && trimmed !== fallback) {
      onRenameLayer(layerId, trimmed);
    }
    setEditingId(null);
  };

  return (
    <section className="border-t border-[#4d3c2b] pt-2.5 flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-1.5 text-[10px] text-[#ffe9b3] tracking-wider">
          {layersIconUrl && <img src={layersIconUrl} alt="" className="pixel-img w-3.5 h-3.5" />}
          <span>LAYERS</span>
        </div>
        <div className="flex items-center gap-1">
          {layers.length > 1 && (
            <button
              type="button"
              onClick={onMergeVisible}
              title="Flatten visible layers onto base sprite"
              className="rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-0.5"
            >
              <Layers size={10} />
              <span>Merge</span>
            </button>
          )}
          <button
            type="button"
            onClick={onAddLayer}
            title="Create new sprite layer"
            aria-label="New sprite layer"
            className="rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-0.5"
          >
            <Plus size={10} />
            <span>New</span>
          </button>
        </div>
      </div>

      <div className="rpg-well p-1 flex flex-col gap-1 max-h-44 overflow-y-auto">
        {displayLayers.map((layer) => {
          const isActive = layer.id === activeLayer?.id;
          const thumbUrl = customSprites[layer.spriteKey] ?? getSpriteDataUrl(layer.spriteKey);
          const layerLabel = layer.name || layer.spriteKey;
          const isEditing = editingId === layer.id;
          return (
            <div
              key={layer.id}
              className={`flex items-center gap-1 ${isActive ? 'ring-1 ring-[#e6b85f]' : ''}`}
            >
              {isEditing ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    commitRename(layer.id, layerLabel);
                  }}
                  className="flex-1 min-w-0 flex items-center gap-1"
                >
                  <input
                    type="text"
                    value={editDraft}
                    onChange={(e) => setEditDraft(e.target.value)}
                    onBlur={() => commitRename(layer.id, layerLabel)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.stopPropagation();
                        setEditingId(null);
                      }
                    }}
                    autoFocus
                    aria-label={`Rename ${layerLabel} layer`}
                    className="rpg-well flex-1 min-w-0 px-1.5 py-1 text-[8px] text-[#ffe9b3]"
                  />
                  <button
                    type="submit"
                    aria-label="Confirm layer name"
                    className="rpg-btn w-6 h-6 p-0 flex items-center justify-center shrink-0 text-[#6ee7b7]"
                  >
                    <Check size={10} />
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => onSelectLayer(layer.id)}
                  onDoubleClick={() => {
                    setEditingId(layer.id);
                    setEditDraft(layerLabel);
                  }}
                  aria-pressed={isActive}
                  title={`Click to select "${layerLabel}", double-click to rename`}
                  className={`rpg-btn px-1.5 py-1 text-[8px] flex-1 min-w-0 flex items-center gap-1.5 text-left ${
                    layer.visible ? '' : 'opacity-55'
                  } ${isActive ? 'rpg-btn-active' : ''}`}
                >
                  <span className="rpg-well w-5 h-5 flex items-center justify-center shrink-0 overflow-hidden">
                    {thumbUrl && (
                      <img
                        src={thumbUrl}
                        alt=""
                        className="pixel-img max-w-[18px] max-h-[18px] object-contain"
                      />
                    )}
                  </span>
                  <span className="truncate flex-1">{layerLabel}</span>
                  <span className="font-rpg-num text-[7px] text-[#c7baaa] shrink-0">
                    {Math.round(layer.opacity * 100)}%
                  </span>
                </button>
              )}
              {!isEditing && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(layer.id);
                    setEditDraft(layerLabel);
                  }}
                  aria-label={`Rename ${layerLabel} layer`}
                  title={`Rename ${layerLabel}`}
                  className="rpg-btn w-6 h-6 p-0 flex items-center justify-center shrink-0 text-[#d4c3a2]"
                >
                  <Pencil size={9} />
                </button>
              )}
              <button
                type="button"
                onClick={() => onToggleLayerVisibility(layer.id)}
                aria-label={`${layer.visible ? 'Hide' : 'Show'} ${layerLabel} layer`}
                aria-pressed={layer.visible}
                className="rpg-btn w-6 h-6 p-0 flex items-center justify-center shrink-0"
              >
                {eyeIconUrl && (
                  <img
                    src={eyeIconUrl}
                    alt=""
                    className={`pixel-img w-3 h-3 ${layer.visible ? '' : 'grayscale opacity-50'}`}
                  />
                )}
              </button>
              {layers.length > 1 && (
                <button
                  type="button"
                  onClick={() => onDeleteLayer(layer.id)}
                  aria-label={`Delete ${layerLabel} layer`}
                  title="Delete layer"
                  className="rpg-btn w-6 h-6 p-0 flex items-center justify-center shrink-0 text-[#fca5a5]"
                >
                  <Trash2 size={10} />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {activeLayer && (
        <div className="rpg-well px-1.5 py-1 flex items-center justify-between gap-1.5 text-[8px] text-[#d4c3a2]">
          <span className="shrink-0">Opacity</span>
          <input
            type="range"
            min={10}
            max={100}
            step={5}
            value={Math.round(activeLayer.opacity * 100)}
            onChange={(e) => onChangeLayerOpacity(activeLayer.id, Number(e.target.value) / 100)}
            aria-label="Active layer opacity"
            className="flex-1 min-w-0 accent-[#e6b85f]"
          />
          <span className="font-rpg-num w-7 text-right text-[#ffe9b3]">
            {Math.round(activeLayer.opacity * 100)}%
          </span>
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              disabled={activeIndex < 0 || activeIndex >= layers.length - 1}
              onClick={() => onMoveLayer(activeLayer.id, 'up')}
              aria-label="Move layer up"
              title="Move layer up"
              className="rpg-btn w-5 h-5 p-0 flex items-center justify-center disabled:opacity-40"
            >
              <ArrowUp size={10} />
            </button>
            <button
              type="button"
              disabled={activeIndex <= 0}
              onClick={() => onMoveLayer(activeLayer.id, 'down')}
              aria-label="Move layer down"
              title="Move layer down"
              className="rpg-btn w-5 h-5 p-0 flex items-center justify-center disabled:opacity-40"
            >
              <ArrowDown size={10} />
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
