import React, { useEffect, useRef, useState } from 'react';
import { HERO_CONFIGS, MAP_DATA } from '../game/constants';
import {
  ImportAnalysisResult,
  ImportConflict,
  ImportConflictResolution,
} from '../game/saveStorage';
import { sfx } from '../game/sound';
import { getSpriteDataUrl } from '../game/sprites';
import { resolveUiElementOverride } from '../game/uiDomRuntime';
import { UiScreenNodeDef } from '../game/uiFlow';
import { SavedMatchRecord } from '../game/types';
import { CustomUiElements } from './CustomUiElements';

interface LoadMenuProps {
  screenNode?: UiScreenNodeDef;
  saves: SavedMatchRecord[];
  onLoadSave: (record: SavedMatchRecord) => void;
  onDeleteSave: (id: string) => void;
  onExportSaves: () => { count: number; filename: string };
  onImportJson: (jsonText: string) => {
    ok: boolean;
    error?: string;
    result?: ImportAnalysisResult;
  };
  onResolveConflict: (
    conflict: ImportConflict,
    resolution: ImportConflictResolution
  ) => { ok: boolean; saves: SavedMatchRecord[]; error?: string };
  onBack: () => void;
}

function formatMatchClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mm = Math.floor(safe / 60);
  const ss = safe % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

function formatSavedDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Unknown date';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDifficulty(diff: string): string {
  return diff.charAt(0).toUpperCase() + diff.slice(1);
}

export const LoadMenu: React.FC<LoadMenuProps> = ({
  screenNode,
  saves,
  onLoadSave,
  onDeleteSave,
  onExportSaves,
  onImportJson,
  onResolveConflict,
  onBack,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [notice, setNotice] = useState<{ text: string; isError?: boolean } | null>(null);
  const [conflictQueue, setConflictQueue] = useState<ImportConflict[]>([]);
  const [applyToRemaining, setApplyToRemaining] = useState(false);

  const activeConflict = conflictQueue[0] ?? null;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'escape') return;
      e.preventDefault();
      e.stopPropagation();
      if (activeConflict) {
        handleConflictChoice('keep_local');
      } else {
        onBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleExportClick = () => {
    if (saves.length === 0) return;
    const { count, filename } = onExportSaves();
    sfx.uiConfirm();
    setNotice({
      text: `Exported ${count} saved ${count === 1 ? 'match' : 'matches'} to ${filename}.`,
    });
  };

  const handleImportButtonClick = () => {
    setNotice(null);
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const outcome = onImportJson(text);
      if (!outcome.ok || !outcome.result) {
        setNotice({ text: outcome.error || 'Could not import save file.', isError: true });
        return;
      }

      const { addedCount, replacedCount, skippedEqualCount, conflicts } = outcome.result;
      const parts: string[] = [];
      if (addedCount > 0) parts.push(`${addedCount} added`);
      if (replacedCount > 0) parts.push(`${replacedCount} updated`);
      if (skippedEqualCount > 0) parts.push(`${skippedEqualCount} unchanged`);

      if (conflicts.length > 0) {
        setApplyToRemaining(false);
        setConflictQueue(conflicts);
        sfx.uiConfirm();
        setNotice({
          text:
            parts.length > 0
              ? `Imported (${parts.join(', ')}). ${conflicts.length} older ${
                  conflicts.length === 1 ? 'save needs' : 'saves need'
                } confirmation.`
              : `${conflicts.length} imported ${
                  conflicts.length === 1 ? 'save is' : 'saves are'
                } older than your local version.`,
        });
      } else {
        sfx.uiConfirm();
        setNotice({
          text:
            parts.length > 0
              ? `Import complete: ${parts.join(' · ')}.`
              : 'Import complete.',
        });
      }
    } catch {
      setNotice({ text: 'Failed to read the selected file.', isError: true });
    }
  };

  const handleConflictChoice = (resolution: ImportConflictResolution) => {
    if (!activeConflict) return;
    const batch = applyToRemaining ? conflictQueue : [activeConflict];
    const remaining = applyToRemaining ? [] : conflictQueue.slice(1);

    let lastError: string | undefined;
    for (const conflict of batch) {
      const res = onResolveConflict(conflict, resolution);
      if (!res.ok && res.error) {
        lastError = res.error;
      }
    }

    sfx.uiConfirm();
    setConflictQueue(remaining);
    setApplyToRemaining(false);

    if (lastError) {
      setNotice({ text: lastError, isError: true });
    } else if (remaining.length === 0) {
      const actionLabel =
        resolution === 'overwrite_with_older'
          ? 'overwrote local save'
          : resolution === 'save_as_copy'
            ? 'imported as copy'
            : 'kept newer local save';
      setNotice({ text: `Import conflict resolved (${actionLabel}).` });
    }
  };

  const titleCtrl = resolveUiElementOverride(screenNode, 'el_load_title', {
    className: 'font-rpg-title text-[20px] sm:text-[22px] text-[#fff5db] m-0',
    text: 'LOAD GAME',
  });
  const importBtnCtrl = resolveUiElementOverride(screenNode, 'el_load_btn_import', {
    className: 'rpg-btn px-3 py-2 text-[11px] whitespace-nowrap shrink-0',
    text: 'Import (.json)',
    defaultAction: handleImportButtonClick,
  });
  const backBtnCtrl = resolveUiElementOverride(screenNode, 'el_load_btn_back', {
    className: 'rpg-btn px-3.5 py-2 text-[11px] whitespace-nowrap shrink-0',
    text: 'Back',
    signal: 'back_pressed',
    defaultAction: onBack,
  });

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-[#0c0910]/35 p-2.5 sm:p-4 overflow-y-auto">
      <section
        data-gamepad-scope="screen"
        className="rpg-window w-[860px] max-w-[96vw] max-h-[calc(100dvh-20px)] sm:max-h-[calc(100dvh-32px)] p-3.5 sm:p-5 flex flex-col overflow-hidden my-auto"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleFileChange}
          className="hidden"
          aria-hidden="true"
        />

        {/* Sticky Header */}
        <header className="menu-sticky-header shrink-0 sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#4d3c2b] pb-3.5">
          <div>
            {titleCtrl.visible && <h1 className={titleCtrl.className}>{titleCtrl.text}</h1>}
            <p className="text-[11px] text-[#c7baaa] mt-1 mb-0">
              Resume a saved match or transfer archives with Export and Import.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {importBtnCtrl.visible && (
              <button
                type="button"
                onClick={importBtnCtrl.onClick}
                className={importBtnCtrl.className}
              >
                {importBtnCtrl.text}
              </button>
            )}
            <button
              type="button"
              disabled={saves.length === 0}
              onClick={handleExportClick}
              className="rpg-btn px-3 py-2 text-[11px] whitespace-nowrap shrink-0"
            >
              Export All
            </button>
            {backBtnCtrl.visible && (
              <button
                type="button"
                onClick={backBtnCtrl.onClick}
                data-gamepad-back="true"
                className={backBtnCtrl.className}
              >
                {backBtnCtrl.text}
              </button>
            )}
          </div>
        </header>
        <CustomUiElements screen={screenNode} />

        {/* Feedback Notice */}
        {notice && (
          <div
            role="status"
            className={`rpg-well mt-3 px-3 py-2 text-[11px] shrink-0 ${
              notice.isError ? 'text-[#fca5a5]' : 'text-[#fde08a]'
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* Save List or Empty State */}
        <div className="flex-1 min-h-0 overflow-y-auto pt-3.5 pr-1">
          {saves.length === 0 ? (
            <div className="rpg-well p-6 text-center flex flex-col items-center justify-center gap-3">
              <p className="font-rpg-title text-[14px] text-[#ffe9b3] m-0">
                NO SAVED MATCHES YET
              </p>
              <p className="text-[11px] text-[#c7baaa] max-w-[440px] m-0 leading-relaxed">
                Pause any active match and click Save Game to create a checkpoint here, or import a
                previously exported .json save archive.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5 mt-1">
                <button
                  type="button"
                  onClick={handleImportButtonClick}
                  data-gamepad-default="true"
                  className="rpg-btn rpg-btn-gold px-4 py-2 text-[11px] whitespace-nowrap"
                >
                  Import Save File
                </button>
                <button
                  type="button"
                  onClick={onBack}
                  className="rpg-btn px-4 py-2 text-[11px] whitespace-nowrap"
                >
                  Return to Menu
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {saves.map((rec, index) => {
                const heroCfg = HERO_CONFIGS[rec.meta.playerHeroId];
                const enemyCfg = HERO_CONFIGS[rec.meta.enemyHeroId];
                const heroName = heroCfg?.name ?? rec.meta.playerHeroId;
                const enemyName = enemyCfg?.name ?? rec.meta.enemyHeroId;
                const portraitSrc = heroCfg?.portrait ? getSpriteDataUrl(heroCfg.portrait) : undefined;
                const mapLabel =
                  rec.state.mapData?.name ??
                  (rec.meta.mapId === MAP_DATA.id ? MAP_DATA.name : rec.meta.mapId);

                return (
                  <div
                    key={rec.id}
                    className="rpg-panel p-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="rpg-well w-[56px] h-[56px] shrink-0 flex items-center justify-center bg-[#17121d]">
                        {portraitSrc && (
                          <img
                            src={portraitSrc}
                            alt={heroName}
                            className="pixel-img w-[48px] h-[48px]"
                          />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <h2 className="text-[14px] text-[#ffe9b3] m-0 truncate">
                            {rec.name}
                          </h2>
                          <span className="font-rpg-num text-[10px] text-[#c7baaa]">
                            {formatSavedDate(rec.updatedAt)}
                          </span>
                        </div>

                        <div className="text-[10px] text-[#d6cab7] mt-1 font-rpg-num">
                          {heroName} Lv{rec.meta.playerLevel} vs {enemyName} ·{' '}
                          {mapLabel} · {formatDifficulty(rec.meta.difficulty)}
                        </div>

                        <div className="text-[10px] text-[#e4ba67] mt-1 font-rpg-num">
                          Time {formatMatchClock(rec.meta.matchTime)} · {rec.meta.kills}/
                          {rec.meta.deaths} · {rec.meta.cs} CS · {Math.floor(rec.meta.gold)}g ·
                          Towers {rec.meta.blueTowerHp}/{rec.meta.redTowerHp}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onLoadSave(rec)}
                        data-gamepad-default={index === 0 ? 'true' : undefined}
                        className="rpg-btn rpg-btn-gold px-4 py-2 text-[11px] whitespace-nowrap shrink-0"
                      >
                        Load
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          sfx.uiConfirm();
                          onDeleteSave(rec.id);
                          setNotice({ text: `Deleted save "${rec.name}".` });
                        }}
                        className="rpg-btn px-3 py-2 text-[11px] text-[#fca5a5] whitespace-nowrap shrink-0"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Timestamp-Aware Import Conflict Modal */}
      {activeConflict && (
        <div
          data-gamepad-scope="modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0c0910]/85 p-4"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="rpg-window w-[540px] max-w-[96vw] p-5 flex flex-col gap-3.5">
            <div className="border-b-2 border-[#4d3c2b] pb-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-rpg-title text-[15px] text-[#ffe9b3] m-0">
                  OLDER SAVE DETECTED
                </h2>
                {conflictQueue.length > 1 && (
                  <span className="font-rpg-num text-[10px] text-[#e4ba67]">
                    {conflictQueue.length} remaining
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#d4c3a2] mt-2 mb-0 leading-relaxed">
                This imported save shares an ID with an existing save in your browser, but has an
                older timestamp.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="rpg-well p-2.5">
                <div className="text-[10px] font-bold text-[#86efac]">
                  Existing Local (Newer)
                </div>
                <div className="text-[12px] text-[#ffe9b3] mt-1 truncate">
                  {activeConflict.existing.name}
                </div>
                <div className="font-rpg-num text-[10px] text-[#c7baaa] mt-1">
                  {formatSavedDate(activeConflict.existing.updatedAt)}
                </div>
                <div className="font-rpg-num text-[10px] text-[#e4ba67] mt-1">
                  {HERO_CONFIGS[activeConflict.existing.meta.playerHeroId]?.name ??
                    activeConflict.existing.meta.playerHeroId}{' '}
                  Lv{activeConflict.existing.meta.playerLevel} ·{' '}
                  {formatMatchClock(activeConflict.existing.meta.matchTime)}
                </div>
              </div>

              <div className="rpg-well p-2.5">
                <div className="text-[10px] font-bold text-[#fca5a5]">
                  Imported File (Older)
                </div>
                <div className="text-[12px] text-[#ffe9b3] mt-1 truncate">
                  {activeConflict.incoming.name}
                </div>
                <div className="font-rpg-num text-[10px] text-[#c7baaa] mt-1">
                  {formatSavedDate(activeConflict.incoming.updatedAt)}
                </div>
                <div className="font-rpg-num text-[10px] text-[#e4ba67] mt-1">
                  {HERO_CONFIGS[activeConflict.incoming.meta.playerHeroId]?.name ??
                    activeConflict.incoming.meta.playerHeroId}{' '}
                  Lv{activeConflict.incoming.meta.playerLevel} ·{' '}
                  {formatMatchClock(activeConflict.incoming.meta.matchTime)}
                </div>
              </div>
            </div>

            {conflictQueue.length > 1 && (
              <label className="flex items-center gap-2 text-[11px] text-[#e6dccb] cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyToRemaining}
                  onChange={(e) => setApplyToRemaining(e.target.checked)}
                  className="rpg-checkbox shrink-0"
                />
                <span>Apply this choice to all remaining older conflicts</span>
              </label>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleConflictChoice('save_as_copy')}
                className="rpg-btn px-3 py-2 text-[11px] whitespace-nowrap"
              >
                Import as Copy
              </button>
              <button
                type="button"
                onClick={() => handleConflictChoice('overwrite_with_older')}
                className="rpg-btn px-3 py-2 text-[11px] text-[#fca5a5] whitespace-nowrap"
              >
                Overwrite with Older
              </button>
              <button
                type="button"
                onClick={() => handleConflictChoice('keep_local')}
                data-gamepad-default="true"
                data-gamepad-back="true"
                className="rpg-btn rpg-btn-gold px-4 py-2 text-[11px] whitespace-nowrap"
              >
                Keep Newer Local
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
