import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { ImportedMapCandidate } from '../app/gameStorage';
import { GamePreview } from './GamePreview';

interface GameImportPickerModalProps {
  candidates: ImportedMapCandidate[];
  fileName: string;
  allowImportAll?: boolean;
  onPickCandidate: (candidate: ImportedMapCandidate) => void;
  onImportAll?: () => void;
  onCancel: () => void;
}

export const GameImportPickerModal: React.FC<GameImportPickerModalProps> = ({
  candidates,
  fileName,
  allowImportAll = false,
  onPickCandidate,
  onImportAll,
  onCancel,
}) => {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  if (candidates.length === 0) return null;

  return (
    <div
      data-gamepad-scope="modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#08060b]/85 p-4"
      onMouseDown={(e) => e.stopPropagation()}
    >
      <section className="rpg-window w-[620px] max-w-[96vw] max-h-[88vh] p-4 flex flex-col gap-3">
        <header className="flex items-center justify-between gap-3 border-b border-[#4d3c2b] pb-2.5 shrink-0">
          <div className="min-w-0">
            <h2 className="font-rpg-title text-[13px] text-[#fff5db] m-0 truncate">
              SELECT GAME FROM FILE
            </h2>
            <p className="text-[10px] text-[#c7baaa] mt-1 mb-0 truncate">
              {candidates.length} games found in {fileName}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            data-gamepad-back="true"
            aria-label="Close game picker"
            className="rpg-btn w-8 h-8 flex items-center justify-center shrink-0"
          >
            <X size={16} />
          </button>
        </header>

        <div className="flex flex-col gap-2 overflow-y-auto pr-1 min-h-0 max-h-[55vh]">
          {candidates.map((candidate, index) => (
            <button
              key={candidate.id}
              type="button"
              onClick={() => onPickCandidate(candidate)}
              data-gamepad-default={index === 0 ? 'true' : undefined}
              className="rpg-btn p-2.5 text-left flex items-center gap-3 w-full"
            >
              <GamePreview
                mapData={candidate.mapData}
                className="rpg-well w-24 h-16 shrink-0 bg-[#4f7328]"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[12px] text-[#ffe9b3] truncate">
                    {candidate.sourceLabel}
                  </span>
                  <span className="text-[9px] text-[#e4ba67] whitespace-nowrap shrink-0">
                    {candidate.sourceKind === 'save' ? 'Saved Match' : 'Game JSON'}
                  </span>
                </div>
                <div className="text-[10px] text-[#c7baaa] mt-1 line-clamp-2">
                  {candidate.subtitle}
                </div>
              </div>
            </button>
          ))}
        </div>

        <footer className="flex items-center justify-end gap-2 pt-1 shrink-0">
          {allowImportAll && onImportAll && candidates.length > 1 && (
            <button
              type="button"
              onClick={onImportAll}
              className="rpg-btn rpg-btn-gold px-3.5 py-2 text-[11px] whitespace-nowrap"
            >
              Load All ({candidates.length})
            </button>
          )}
          <button
            type="button"
            onClick={onCancel}
            className="rpg-btn px-3.5 py-2 text-[11px] whitespace-nowrap"
          >
            Cancel
          </button>
        </footer>
      </section>
    </div>
  );
};
