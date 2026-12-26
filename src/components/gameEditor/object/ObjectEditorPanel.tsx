import React, { useState } from 'react';
import { RotateCcw, Trees } from 'lucide-react';
import type { SpriteSheetEntry } from '../../../app/atlas';
import { MapUnitStats } from '../../../app/constants';
import { ParticleEmitterInspector } from '../shared/ParticleEmitterInspector';
import { SpritePickerControl } from '../shared/SpritePickerControl';
import {
  getDefaultUnitStats,
  ObjectOverride,
  PaletteItem,
} from '../types';

const NUMERIC_STAT_FIELDS: Array<{
  key: keyof MapUnitStats;
  label: string;
  min?: number;
  max?: number;
  step?: number;
}> = [
  { key: 'hp', label: 'Max HP', min: 1, max: 50000, step: 10 },
  { key: 'mana', label: 'Max Mana', min: 0, max: 10000, step: 10 },
  { key: 'manaPerLevel', label: 'Mana / Lvl', min: 0, max: 500, step: 1 },
  { key: 'ad', label: 'Attack Damage', min: 0, max: 5000, step: 1 },
  { key: 'adPerLevel', label: 'AD / Lvl', min: 0, max: 200, step: 0.5 },
  { key: 'armor', label: 'Armor', min: 0, max: 500, step: 1 },
  { key: 'attackRange', label: 'Attack Range', min: 0, max: 1200, step: 5 },
  { key: 'sightRange', label: 'Sight Range', min: 60, max: 2000, step: 10 },
  { key: 'attackSpeed', label: 'Attack Speed', min: 0, max: 10, step: 0.05 },
  { key: 'moveSpeed', label: 'Move Speed', min: 0, max: 800, step: 5 },
  { key: 'turnRate', label: 'Turn Rate', min: 0.5, max: 30, step: 0.2 },
  { key: 'respawnDuration', label: 'Respawn (s)', min: 0, max: 600, step: 1 },
  { key: 'startingLevel', label: 'Start Level', min: 1, max: 18, step: 1 },
  { key: 'maxItems', label: 'Max Items', min: 0, max: 6, step: 1 },
  { key: 'respawnTimeScale', label: 'Respawn Scale', min: 0.1, max: 5, step: 0.1 },
  { key: 'goldReward', label: 'Gold Reward', min: 0, max: 5000, step: 5 },
  { key: 'xpReward', label: 'XP Reward', min: 0, max: 5000, step: 5 },
  { key: 'healingMultiplier', label: 'Heal Mult', min: 0, max: 20, step: 0.1 },
  { key: 'healRadius', label: 'Heal Radius', min: 0, max: 800, step: 10 },
  { key: 'shopInteractRange', label: 'Shop Range', min: 60, max: 2000, step: 10 },
];

interface ObjectEditorPanelProps {
  embedded?: boolean;
  objectEditorItem: PaletteItem;
  objectEditorItemId: string;
  propItems: PaletteItem[];
  debrisItems: PaletteItem[];
  unitItems: PaletteItem[];
  spriteEntries: SpriteSheetEntry[];
  objectOverrides: Record<string, ObjectOverride>;
  tileSpriteUrls: Record<string, string>;
  onSelectItemId: (id: string) => void;
  onUpdateOverrides: React.Dispatch<React.SetStateAction<Record<string, ObjectOverride>>>;
  onResetItemOverride: (itemId: string) => void;
  editGame?: boolean;
}

export const ObjectEditorPanel: React.FC<ObjectEditorPanelProps> = ({
  embedded = false,
  objectEditorItem,
  objectEditorItemId,
  propItems,
  debrisItems,
  unitItems,
  spriteEntries,
  objectOverrides,
  tileSpriteUrls,
  onSelectItemId,
  onUpdateOverrides,
  onResetItemOverride,
  editGame = false,
}) => {
  const [showSpritePicker, setShowSpritePicker] = useState(false);
  const currentOverride = objectOverrides[objectEditorItem.id];
  const defaultStats = getDefaultUnitStats(objectEditorItem);
  const effectiveStats: MapUnitStats = {
    ...defaultStats,
    ...(currentOverride?.stats ?? {}),
  };
  const effectiveSpriteKey = currentOverride?.spriteKey ?? objectEditorItem.spriteKey;
  const previewUrl = tileSpriteUrls[effectiveSpriteKey] ?? tileSpriteUrls[objectEditorItem.id];
  const visibleNumericFields = NUMERIC_STAT_FIELDS.filter(
    (field) => defaultStats[field.key] !== undefined || effectiveStats[field.key] !== undefined
  );

  const updateOverride = (updater: (prev: ObjectOverride) => ObjectOverride) => {
    onUpdateOverrides((current) => {
      const existing: ObjectOverride = current[objectEditorItem.id] ?? {
        label: objectEditorItem.label,
        radius: objectEditorItem.defaultRadius,
        drawSize: objectEditorItem.drawSize,
        spriteKey: objectEditorItem.spriteKey,
        stats: { ...defaultStats },
      };
      return {
        ...current,
        [objectEditorItem.id]: updater(existing),
      };
    });
  };

  const updateStat = <K extends keyof MapUnitStats>(key: K, value: MapUnitStats[K]) => {
    updateOverride((prev) => ({
      ...prev,
      stats: {
        ...defaultStats,
        ...(prev.stats ?? {}),
        [key]: value,
      },
    }));
  };

  const innerContent = (
    <>
      {embedded && (
        <div className="flex items-center justify-between gap-2 border-t border-[#3b2d22] pt-1.5">
          <div className="flex items-center gap-1.5 text-[9px] text-[#ffe9b3] tracking-wider">
            <Trees size={11} className="shrink-0" />
            <span>OBJECT TEMPLATE</span>
          </div>
          <div className="flex items-center gap-1 min-w-0">
            <span className="text-[8px] text-[#c7baaa] truncate">{objectEditorItem.kindHint}</span>
            {currentOverride && (
              <button
                type="button"
                onClick={() => onResetItemOverride(objectEditorItem.id)}
                title="Reset object properties to defaults"
                aria-label="Reset object properties"
                className="rpg-btn p-0.5 text-[8px] inline-flex items-center"
              >
                <RotateCcw size={10} />
              </button>
            )}
          </div>
        </div>
      )}
      <div className="flex items-center gap-2">
        <div className="rpg-panel w-10 h-10 flex items-center justify-center shrink-0">
          {previewUrl && (
            <img
              src={previewUrl}
              alt={objectEditorItem.label}
              className="pixel-img max-w-8 max-h-8 object-contain"
            />
          )}
        </div>
        <label className="min-w-0 flex-1 text-[9px] text-[#d4c3a2] flex flex-col gap-1">
          <span>Object / unit</span>
          <select
            value={objectEditorItemId}
            onChange={(event) => onSelectItemId(event.target.value)}
            className="rpg-well w-full px-1.5 py-1 text-[9px] text-[#ffe9b3]"
          >
            <optgroup label="Props">
              {propItems.map((item) => (
                <option key={item.id} value={item.id}>
                  {objectOverrides[item.id]?.label ?? item.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="Debris">
              {debrisItems.map((item) => (
                <option key={item.id} value={item.id}>
                  {objectOverrides[item.id]?.label ?? item.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="Units and buildings">
              {unitItems.map((item) => (
                <option key={item.id} value={item.id}>
                  {objectOverrides[item.id]?.label ?? item.label}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
      </div>

      <div className="grid grid-cols-2 gap-1.5 border-t border-[#3b2d22] pt-1.5">
        <label className="text-[9px] text-[#d4c3a2] flex flex-col gap-0.5 col-span-2">
          <span>Display name</span>
          <input
            value={currentOverride?.label ?? objectEditorItem.label}
            onChange={(event) =>
              updateOverride((prev) => ({
                ...prev,
                label: event.target.value,
              }))
            }
            className="rpg-well px-1.5 py-0.5 text-[9px] text-[#ffe9b3]"
          />
        </label>

        <div className="text-[9px] text-[#d4c3a2] flex flex-col gap-0.5">
          <div className="flex items-center justify-between gap-1">
            <span>Sprite</span>
            <button
              type="button"
              onClick={() => setShowSpritePicker((v) => !v)}
              className={`rpg-btn px-1.5 py-0.5 text-[7.5px] ${
                showSpritePicker ? 'rpg-btn-active' : ''
              }`}
            >
              {showSpritePicker ? 'Close' : 'Pick'}
            </button>
          </div>
          <select
            aria-label="Object sprite key"
            value={effectiveSpriteKey}
            onChange={(event) =>
              updateOverride((prev) => ({
                ...prev,
                spriteKey: event.target.value,
              }))
            }
            className="rpg-well w-full px-1 py-0.5 text-[9px] text-[#ffe9b3]"
          >
            {spriteEntries.map((sprite) => (
              <option key={sprite.key} value={sprite.key}>
                {sprite.key}
              </option>
            ))}
          </select>
        </div>

        <label className="text-[9px] text-[#d4c3a2] flex flex-col gap-0.5">
          <span>Sprite size</span>
          <input
            type="number"
            min="1"
            max="500"
            value={currentOverride?.drawSize ?? objectEditorItem.drawSize}
            onChange={(event) =>
              updateOverride((prev) => ({
                ...prev,
                drawSize: Math.max(1, Number(event.target.value) || 1),
              }))
            }
            className="rpg-well px-1.5 py-0.5 text-right text-[9px] font-rpg-num text-[#ffe9b3]"
          />
        </label>

        {showSpritePicker && (
          <div className="col-span-2">
            <SpritePickerControl
              sprites={spriteEntries}
              tileSpriteUrls={tileSpriteUrls}
              selectedKey={effectiveSpriteKey}
              onSelectSingle={(key) => {
                updateOverride((prev) => ({ ...prev, spriteKey: key }));
                setShowSpritePicker(false);
              }}
              columns={5}
              maxHeightClass="max-h-36"
              editGame={editGame}
            />
          </div>
        )}
      </div>

      {(visibleNumericFields.length > 0 ||
        defaultStats.rangeType !== undefined ||
        defaultStats.team !== undefined ||
        defaultStats.blocksPathfinding !== undefined) && (
        <div className="border-t border-[#3b2d22] pt-1.5 flex flex-col gap-1.5">
          <div className="text-[8px] uppercase tracking-wider text-[#b7d68b]">
            Unit Properties
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {visibleNumericFields.map((field) => {
              const val = effectiveStats[field.key];
              return (
                <label
                  key={field.key}
                  className="text-[8px] text-[#d4c3a2] flex flex-col gap-0.5"
                >
                  <span className="truncate">{field.label}</span>
                  <input
                    type="number"
                    min={field.min}
                    max={field.max}
                    step={field.step ?? 1}
                    value={typeof val === 'number' ? val : 0}
                    onChange={(event) => {
                      const parsed = Number(event.target.value);
                      if (!Number.isFinite(parsed)) return;
                      const clamped = Math.max(
                        field.min ?? 0,
                        field.max !== undefined ? Math.min(field.max, parsed) : parsed
                      );
                      updateStat(field.key, clamped as never);
                    }}
                    className="rpg-well px-1 py-0.5 text-right text-[9px] font-rpg-num text-[#ffe9b3]"
                  />
                </label>
              );
            })}

            {defaultStats.rangeType !== undefined && (
              <label className="text-[8px] text-[#d4c3a2] flex flex-col gap-0.5">
                <span>Range Type</span>
                <select
                  value={effectiveStats.rangeType ?? defaultStats.rangeType}
                  onChange={(event) =>
                    updateStat(
                      'rangeType',
                      event.target.value as 'Melee' | 'Mid-Ranged' | 'Ranged'
                    )
                  }
                  className="rpg-well px-1 py-0.5 text-[9px] text-[#ffe9b3]"
                >
                  <option value="Melee">Melee</option>
                  <option value="Mid-Ranged">Mid-Ranged</option>
                  <option value="Ranged">Ranged</option>
                </select>
              </label>
            )}

            {defaultStats.team !== undefined && (
              <label className="text-[8px] text-[#d4c3a2] flex flex-col gap-0.5">
                <span>Team</span>
                <select
                  value={effectiveStats.team ?? defaultStats.team}
                  onChange={(event) =>
                    updateStat('team', event.target.value as 'blue' | 'red' | 'neutral')
                  }
                  className="rpg-well px-1 py-0.5 text-[9px] text-[#ffe9b3]"
                >
                  <option value="blue">Blue</option>
                  <option value="red">Red</option>
                  <option value="neutral">Neutral</option>
                </select>
              </label>
            )}
          </div>

          {defaultStats.blocksPathfinding !== undefined && (
            <label className="flex items-center justify-between gap-2 text-[9px] text-[#d4c3a2]">
              <span>Blocks pathfinding</span>
              <input
                type="checkbox"
                checked={Boolean(effectiveStats.blocksPathfinding)}
                onChange={(event) => updateStat('blocksPathfinding', event.target.checked)}
                className="rpg-checkbox"
              />
            </label>
          )}
        </div>
      )}

      <ParticleEmitterInspector
        title="TEMPLATE PARTICLES"
        value={currentOverride?.particleEmitter}
        allowedModes={['point', 'area', 'burst']}
        defaultMode="point"
        sprites={spriteEntries}
        tileSpriteUrls={tileSpriteUrls}
        editGame={editGame}
        clearLabel="Clear"
        onChange={(next) =>
          updateOverride((prev) => ({
            ...prev,
            particleEmitter: next,
          }))
        }
      />
    </>
  );

  if (embedded) {
    return <div className="flex flex-col gap-2 text-[9px]">{innerContent}</div>;
  }

  return (
    <section className="border-t border-[#4d3c2b] pt-2.5 flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[10px] text-[#ffe9b3] tracking-wider">
          <Trees size={13} className="shrink-0" />
          <span>OBJECT EDITOR</span>
        </div>
        <div className="flex items-center gap-1 min-w-0">
          <span className="text-[8px] text-[#c7baaa] truncate">{objectEditorItem.kindHint}</span>
          {currentOverride && (
            <button
              type="button"
              onClick={() => onResetItemOverride(objectEditorItem.id)}
              title="Reset object properties to defaults"
              aria-label="Reset object properties"
              className="rpg-btn p-0.5 text-[8px] inline-flex items-center"
            >
              <RotateCcw size={10} />
            </button>
          )}
        </div>
      </div>
      <div className="rpg-well p-2 flex flex-col gap-2 text-[9px]">{innerContent}</div>
    </section>
  );
};
