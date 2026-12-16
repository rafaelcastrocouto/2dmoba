import React, { useEffect, useState } from 'react';
import { Check, Code2, Pencil, RotateCcw, X } from 'lucide-react';
import {
  getFileLanguageLabel,
  MAP_SCRIPTS_FOLDER_PREFIX,
  ProjectZipStore,
} from './projectZipStore';

interface ScriptPropertiesSectionProps {
  store: ProjectZipStore;
  activeFilePath: string;
  scriptRevision: number;
  editGame?: boolean;
  cursorPos: { line: number; col: number };
  onRenameFile: (oldPath: string, newPath: string) => { ok: boolean; error?: string };
  onRevertFile: (path: string) => void;
  onCloseTab: (path: string) => void;
}

export const ScriptPropertiesSection: React.FC<ScriptPropertiesSectionProps> = ({
  store,
  activeFilePath,
  scriptRevision,
  editGame = false,
  cursorPos,
  onRenameFile,
  onRevertFile,
  onCloseTab,
}) => {
  void scriptRevision;
  const [renaming, setRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState(activeFilePath);
  const [renameError, setRenameError] = useState('');

  useEffect(() => {
    setRenaming(false);
    setRenameDraft(activeFilePath);
    setRenameError('');
  }, [activeFilePath]);

  const exists = Boolean(activeFilePath && store.hasFile(activeFilePath));
  if (!exists) {
    const editableCount = editGame
      ? store.getEditablePaths().length
      : store.getEditablePaths().filter((p) => p.startsWith(MAP_SCRIPTS_FOLDER_PREFIX)).length;
    const modifiedCount = editGame
      ? store.getModifiedPaths().length
      : store.getModifiedPaths().filter((p) => p.startsWith(MAP_SCRIPTS_FOLDER_PREFIX)).length;
    return (
      <div className="rpg-well p-2 flex flex-col gap-1.5 text-[9px] text-[#c7baaa]">
        <div className="flex items-center gap-2 text-[#ffe9b3]">
          <Code2 size={14} className="shrink-0 text-[#e6b85f]" />
          <span>No file selected</span>
        </div>
        <div className="grid grid-cols-2 gap-1 border-t border-[#3b2d22] pt-1.5">
          <span>{editGame ? 'Archive Files' : 'Map Scripts'}</span>
          <span className="font-rpg-num text-right text-[#ffe9b3]">{editableCount}</span>
          <span>Modified</span>
          <span className="font-rpg-num text-right text-[#fbbf24]">{modifiedCount}</span>
        </div>
      </div>
    );
  }

  const content = store.getFileContent(activeFilePath);
  const lineCount = content.length === 0 ? 1 : content.split('\n').length;
  const charCount = content.length;
  const fileName = activeFilePath.split('/').pop() ?? activeFilePath;
  const isModified = store.isModified(activeFilePath);
  const hasBaseline = store.getBaselineContent(activeFilePath) !== undefined;
  const languageLabel = getFileLanguageLabel(activeFilePath);

  const handleRenameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onRenameFile(activeFilePath, renameDraft);
    if (!res.ok) {
      setRenameError(res.error ?? 'Could not rename file.');
      return;
    }
    setRenaming(false);
    setRenameError('');
  };

  return (
    <div className="rpg-well p-2 flex flex-col gap-1.5 text-[10px]">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="rpg-panel w-9 h-9 flex items-center justify-center shrink-0">
            <Code2 size={16} className="text-[#e6b85f]" />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] text-[#fff5db] truncate font-mono">{fileName}</div>
            <div className="text-[9px] text-[#c7baaa] truncate">{languageLabel}</div>
            <div className={`text-[8px] truncate ${isModified ? 'text-[#fbbf24]' : 'text-[#6ee7b7]'}`}>
              {isModified ? 'Modified in JSZip archive' : 'Matches project baseline'}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setRenameDraft(activeFilePath);
            setRenameError('');
            setRenaming((v) => !v);
          }}
          title="Rename or move file path"
          aria-label="Rename active file"
          className="rpg-btn w-6 h-6 p-0 flex items-center justify-center shrink-0"
        >
          <Pencil size={10} />
        </button>
      </div>

      {renaming && (
        <form onSubmit={handleRenameSubmit} className="flex flex-col gap-1 border-t border-[#3b2d22] pt-1.5">
          <div className="flex items-center gap-1">
            <input
              type="text"
              value={renameDraft}
              onChange={(e) => {
                setRenameDraft(e.target.value);
                if (renameError) setRenameError('');
              }}
              aria-label="File path"
              autoFocus
              className="rpg-well flex-1 min-w-0 px-1.5 py-1 text-[9px] font-mono text-[#ffe9b3]"
            />
            <button
              type="submit"
              aria-label="Confirm rename"
              className="rpg-btn w-6 h-6 p-0 flex items-center justify-center shrink-0 text-[#6ee7b7]"
            >
              <Check size={10} />
            </button>
            <button
              type="button"
              onClick={() => setRenaming(false)}
              aria-label="Cancel rename"
              className="rpg-btn w-6 h-6 p-0 flex items-center justify-center shrink-0"
            >
              <X size={10} />
            </button>
          </div>
          {renameError && <span className="text-[8px] text-[#fca5a5]">{renameError}</span>}
        </form>
      )}

      <div className="grid grid-cols-2 items-center gap-x-2 gap-y-1 text-[9px] text-[#d4c3a2] border-t border-[#3b2d22] pt-1.5">
        <span>Cursor</span>
        <span className="font-rpg-num text-right text-[#ffe9b3]">
          Ln {cursorPos.line}, Col {cursorPos.col}
        </span>
        <span>Lines / Chars</span>
        <span className="font-rpg-num text-right text-[#ffe9b3]">
          {lineCount} / {charCount}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 border-t border-[#3b2d22] pt-1.5">
        {isModified && hasBaseline && (
          <button
            type="button"
            onClick={() => onRevertFile(activeFilePath)}
            className="rpg-btn px-2 py-1 text-[8px] inline-flex items-center gap-1"
          >
            <RotateCcw size={10} />
            <span>Revert File</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => onCloseTab(activeFilePath)}
          className="rpg-btn px-2 py-1 text-[8px] inline-flex items-center gap-1"
        >
          <X size={10} />
          <span>Close Tab</span>
        </button>
      </div>
    </div>
  );
};
