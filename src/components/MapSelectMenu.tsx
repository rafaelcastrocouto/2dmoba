import React, { useRef, useState } from 'react';
import { Trash2, Upload } from 'lucide-react';
import { MapData } from '../game/constants';
import {
  extractMapCandidatesFromJsonText,
  ImportedMapCandidate,
  InGameMapEntry,
} from '../game/mapStorage';
import { resolveUiElementOverride } from '../game/uiDomRuntime';
import { UiScreenNodeDef } from '../game/uiFlow';
import { CustomUiElements } from './CustomUiElements';
import { MapImportPickerModal } from './MapImportPickerModal';
import { MapPreviewSvg } from './MapPreviewSvg';

interface MapSelectMenuProps {
  screenNode?: UiScreenNodeDef;
  maps: InGameMapEntry[];
  selectedMapId: string;
  onSelectMap: (mapId: string) => void;
  onImportMaps?: (maps: MapData[]) => {
    ok: boolean;
    importedCount?: number;
    lastSavedName?: string;
    error?: string;
  };
  onDeleteCustomMap?: (mapId: string) => void;
  onBack: () => void;
  onContinue: () => void;
}

export const MapSelectMenu: React.FC<MapSelectMenuProps> = ({
  screenNode,
  maps,
  selectedMapId,
  onSelectMap,
  onImportMaps,
  onDeleteCustomMap,
  onBack,
  onContinue,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [notice, setNotice] = useState<{ text: string; isError?: boolean } | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    fileName: string;
    candidates: ImportedMapCandidate[];
  } | null>(null);

  const hasSelectedMap = maps.some((entry) => entry.mapData.id === selectedMapId);

  const importCandidates = (candidates: ImportedMapCandidate[], fileName: string) => {
    if (!onImportMaps) return;
    const outcome = onImportMaps(candidates.map((c) => c.mapData));
    if (!outcome.ok) {
      setNotice({ text: outcome.error ?? 'Could not load custom map.', isError: true });
      return;
    }
    const count = outcome.importedCount ?? candidates.length;
    if (count === 1) {
      const only = candidates[0];
      const name = outcome.lastSavedName ?? only.mapData.name;
      setNotice({
        text:
          only.sourceKind === 'save'
            ? `Loaded custom map "${name}" from saved game "${only.sourceLabel}".`
            : `Loaded custom map "${name}" from ${fileName}.`,
      });
    } else {
      setNotice({
        text: `Loaded ${count} custom maps from ${fileName}.`,
      });
    }
  };

  const handleLoadClick = () => {
    setNotice(null);
    fileInputRef.current?.click();
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const extracted = extractMapCandidatesFromJsonText(text);
      if (!extracted.ok || !extracted.candidates) {
        setNotice({
          text: extracted.error ?? 'Could not read custom map from file.',
          isError: true,
        });
        return;
      }
      if (extracted.candidates.length === 1) {
        importCandidates(extracted.candidates, file.name);
        return;
      }
      setPendingImport({ fileName: file.name, candidates: extracted.candidates });
    } catch {
      setNotice({ text: 'Failed to read the selected file.', isError: true });
    }
  };

  const titleCtrl = resolveUiElementOverride(screenNode, 'el_map_title', {
    className: 'font-rpg-title text-[20px] sm:text-[22px] text-[#fff5db] m-0',
    text: 'CHOOSE A MAP',
  });
  const subtitleCtrl = resolveUiElementOverride(screenNode, 'el_map_subtitle', {
    className: 'text-[11px] text-[#c7baaa] mt-1 mb-0',
    text: 'Select a battlefield before choosing your champion.',
  });
  const loadBtnCtrl = resolveUiElementOverride(screenNode, 'el_map_btn_load', {
    className: 'rpg-btn px-3 py-2 text-[11px] whitespace-nowrap inline-flex items-center gap-1.5',
    text: 'Load',
    signal: 'import_pressed',
    defaultAction: handleLoadClick,
  });
  const backBtnCtrl = resolveUiElementOverride(screenNode, 'el_map_btn_back', {
    className: 'rpg-btn px-3 py-2 text-[11px] whitespace-nowrap',
    text: 'Back',
    signal: 'back_pressed',
    defaultAction: onBack,
  });
  const continueBtnCtrl = resolveUiElementOverride(screenNode, 'el_map_btn_continue', {
    className: 'rpg-btn rpg-btn-gold px-6 py-2.5 text-[12px] disabled:opacity-50',
    text: 'Load Map',
    signal: 'map_load',
    defaultAction: onContinue,
  });

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-[#0c0910]/35 p-2.5 sm:p-4 overflow-y-auto">
      <section data-gamepad-scope="screen" className="rpg-window w-[820px] max-w-[96vw] max-h-[calc(100dvh-20px)] sm:max-h-[calc(100dvh-32px)] p-3.5 sm:p-5 flex flex-col gap-3 sm:gap-4 overflow-hidden my-auto">
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleFileChange}
          className="hidden"
          aria-hidden="true"
        />

        <header className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#4d3c2b] pb-3 shrink-0">
          <div>
            {titleCtrl.visible && <h1 className={titleCtrl.className}>{titleCtrl.text}</h1>}
            {subtitleCtrl.visible && <p className={subtitleCtrl.className}>{subtitleCtrl.text}</p>}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onImportMaps && loadBtnCtrl.visible && (
              <button
                type="button"
                onClick={loadBtnCtrl.onClick}
                title="Load custom map from JSON map file or saved game file"
                className={loadBtnCtrl.className}
              >
                <Upload size={13} />
                <span>{loadBtnCtrl.text}</span>
              </button>
            )}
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

        {notice && (
          <div
            role="status"
            className={`rpg-well px-3 py-2 text-[11px] shrink-0 ${
              notice.isError ? 'text-[#fca5a5]' : 'text-[#fde08a]'
            }`}
          >
            {notice.text}
          </div>
        )}

        <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3 overflow-y-auto pr-1 min-h-0">
          {maps.map(({ mapData, builtIn }) => {
            const isSelected = selectedMapId === mapData.id;

            return (
              <div key={mapData.id} className="relative flex flex-col">
                <button
                  type="button"
                  onClick={() => onSelectMap(mapData.id)}
                  aria-pressed={isSelected}
                  className={`rpg-btn flex flex-col gap-2.5 p-3 text-left w-full h-full ${
                    isSelected ? 'rpg-btn-active' : ''
                  }`}
                >
                  <MapPreviewSvg
                    mapData={mapData}
                    className="rpg-well h-36 sm:h-44 w-full bg-[#4f7328]"
                  />
                  <span className="flex w-full items-baseline justify-between gap-2">
                    <span className="text-[14px] text-[#ffe9b3] truncate">{mapData.name}</span>
                    <span className="text-[9px] text-[#c7baaa] whitespace-nowrap">
                      {builtIn ? `${mapData.world.tilesX} × ${mapData.world.tilesY}` : 'Custom'}
                    </span>
                  </span>
                  <span className="text-[10px] text-[#c7baaa] line-clamp-2">{mapData.description}</span>
                </button>
                {!builtIn && onDeleteCustomMap && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteCustomMap(mapData.id);
                    }}
                    title={`Delete ${mapData.name}`}
                    aria-label={`Delete ${mapData.name}`}
                    className="rpg-btn absolute top-4 right-4 w-7 h-7 flex items-center justify-center"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <CustomUiElements screen={screenNode} />

        <footer className="flex justify-end shrink-0">
          {continueBtnCtrl.visible && (
            <button
              type="button"
              onClick={continueBtnCtrl.onClick}
              disabled={!hasSelectedMap}
              data-gamepad-default="true"
              data-gamepad-start="true"
              className={continueBtnCtrl.className}
            >
              {continueBtnCtrl.text}
            </button>
          )}
        </footer>
      </section>

      {pendingImport && (
        <MapImportPickerModal
          candidates={pendingImport.candidates}
          fileName={pendingImport.fileName}
          allowImportAll
          onPickCandidate={(candidate) => {
            const name = pendingImport.fileName;
            setPendingImport(null);
            importCandidates([candidate], name);
          }}
          onImportAll={() => {
            const batch = pendingImport;
            setPendingImport(null);
            importCandidates(batch.candidates, batch.fileName);
          }}
          onCancel={() => setPendingImport(null)}
        />
      )}
    </div>
  );
};
