import React from 'react';
import { Code2, FilePlus2, RotateCcw, X } from 'lucide-react';
import { CodeMirrorHandle, CodeMirrorPanel } from './CodeMirrorPanel';
import { getFileLanguageLabel, ProjectZipStore } from './projectZipStore';

interface ScriptEditorViewportProps {
  store: ProjectZipStore;
  openTabs: string[];
  activeFilePath: string;
  scriptRevision: number;
  cacheResetNonce: number;
  zoom: number;
  wordWrap: boolean;
  codeMirrorRef: React.MutableRefObject<CodeMirrorHandle | null>;
  onSelectTab: (path: string) => void;
  onCloseTab: (path: string) => void;
  onCloseOtherTabs: (keepPath: string) => void;
  onContentChange: (path: string, nextContent: string) => void;
  onRevertFile: (path: string) => void;
  onPromptCreateFile: () => void;
  onCursorChange: (pos: { line: number; col: number }) => void;
  onHistoryChange: (status: { canUndo: boolean; canRedo: boolean }) => void;
}

function getTabLabel(path: string, allTabs: string[]): string {
  const parts = path.split('/');
  const base = parts[parts.length - 1] || path;
  const duplicates = allTabs.filter((t) => (t.split('/').pop() ?? t) === base);
  if (duplicates.length > 1 && parts.length >= 2) {
    return `${parts[parts.length - 2]}/${base}`;
  }
  return base;
}

export const ScriptEditorViewport: React.FC<ScriptEditorViewportProps> = ({
  store,
  openTabs,
  activeFilePath,
  scriptRevision,
  cacheResetNonce,
  zoom,
  wordWrap,
  codeMirrorRef,
  onSelectTab,
  onCloseTab,
  onCloseOtherTabs,
  onContentChange,
  onRevertFile,
  onPromptCreateFile,
  onCursorChange,
  onHistoryChange,
}) => {
  void scriptRevision;
  const activeExists = Boolean(activeFilePath && store.hasFile(activeFilePath));
  const activeContent = activeExists ? store.getFileContent(activeFilePath) : '';
  const activeModified = activeExists && store.isModified(activeFilePath);
  const canRevertActive =
    activeModified && store.getBaselineContent(activeFilePath) !== undefined;
  const languageLabel = activeExists ? getFileLanguageLabel(activeFilePath) : 'None';

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#130e17] overflow-hidden">
      <div
        role="tablist"
        aria-label="Open script file tabs"
        className="flex items-stretch bg-[#1a1320] border-b border-[#4d3c2b] overflow-x-auto overflow-y-hidden shrink-0 min-h-8"
      >
        <div className="flex items-stretch min-w-0 flex-1 overflow-x-auto">
          {openTabs.map((tabPath) => {
            const isActive = tabPath === activeFilePath;
            const modified = store.isModified(tabPath);
            const label = getTabLabel(tabPath, openTabs);
            return (
              <div
                key={tabPath}
                role="tab"
                aria-selected={isActive}
                title={tabPath}
                onAuxClick={(e) => {
                  if (e.button === 1) {
                    e.preventDefault();
                    onCloseTab(tabPath);
                  }
                }}
                className={`group flex items-center gap-1.5 px-2.5 py-1 border-r border-[#3b2d22] text-[10px] shrink-0 max-w-[180px] select-none transition-colors ${
                  isActive
                    ? 'bg-[#130e17] text-[#fff5db] border-t-2 border-t-[#e6b85f]'
                    : 'bg-[#1e1625] text-[#b7ab9a] hover:bg-[#271d30] hover:text-[#ffe9b3] border-t-2 border-t-transparent'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectTab(tabPath)}
                  className="flex items-center gap-1.5 min-w-0 flex-1 text-left"
                >
                  <Code2
                    size={11}
                    className={`shrink-0 ${isActive ? 'text-[#e6b85f]' : 'text-[#8f7d68]'}`}
                  />
                  <span className="truncate font-mono text-[10px]">{label}</span>
                  {modified && (
                    <span
                      title="Modified"
                      className="w-1.5 h-1.5 rounded-full bg-[#fbbf24] shrink-0"
                    />
                  )}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseTab(tabPath);
                  }}
                  aria-label={`Close ${label}`}
                  title={`Close ${label}`}
                  className="p-0.5 rounded hover:bg-[#3f2f46] text-[#9b8b78] hover:text-[#fff5db] shrink-0"
                >
                  <X size={10} />
                </button>
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-1 px-1.5 border-l border-[#3b2d22] shrink-0 bg-[#1a1320]">
          <button
            type="button"
            onClick={onPromptCreateFile}
            title="New script / data file"
            className="rpg-btn h-6 px-1.5 text-[8px] inline-flex items-center gap-1"
          >
            <FilePlus2 size={11} />
            <span className="hidden sm:inline">New</span>
          </button>
          {openTabs.length > 1 && activeExists && (
            <button
              type="button"
              onClick={() => onCloseOtherTabs(activeFilePath)}
              title="Close other tabs"
              className="rpg-btn h-6 px-1.5 text-[8px] hidden md:inline-flex items-center"
            >
              Close others
            </button>
          )}
        </div>
      </div>

      {activeExists ? (
        <>
          <div className="h-6 px-2.5 bg-[#16101b] border-b border-[#2e231c] flex items-center justify-between gap-2 text-[9px] text-[#b7ab9a] shrink-0">
            <span className="font-mono truncate text-[#d4c3a2]">{activeFilePath}</span>
            <div className="flex items-center gap-2 shrink-0">
              {activeModified && (
                <span className="text-[#fbbf24] text-[8px] uppercase tracking-wider">
                  Modified
                </span>
              )}
              {canRevertActive && (
                <button
                  type="button"
                  onClick={() => onRevertFile(activeFilePath)}
                  title="Revert this file back to original source"
                  className="rpg-btn h-4 px-1.5 text-[8px] inline-flex items-center gap-1"
                >
                  <RotateCcw size={9} />
                  <span>Revert</span>
                </button>
              )}
              <span className="font-mono text-[8px] text-[#7dd3fc]">{languageLabel}</span>
            </div>
          </div>

          <div className="flex-1 min-h-0 relative overflow-hidden">
            <CodeMirrorPanel
              ref={codeMirrorRef}
              filePath={activeFilePath}
              content={activeContent}
              zoom={zoom}
              wordWrap={wordWrap}
              cacheResetNonce={cacheResetNonce}
              onContentChange={onContentChange}
              onCursorChange={onCursorChange}
              onHistoryChange={onHistoryChange}
            />
          </div>
        </>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center gap-2 p-6 text-center text-[#c7baaa]">
          <Code2 size={28} className="text-[#e6b85f] opacity-80" />
          <p className="m-0 text-[11px] text-[#ffe9b3]">No code file open</p>
          <p className="m-0 text-[9px] max-w-xs text-[#9b8b78]">
            Select any file from Project Files on the right or create a new script file to start
            editing.
          </p>
          <button
            type="button"
            onClick={onPromptCreateFile}
            className="rpg-btn px-2.5 py-1 text-[9px] inline-flex items-center gap-1 mt-1"
          >
            <FilePlus2 size={12} />
            <span>Create New File</span>
          </button>
        </div>
      )}
    </div>
  );
};
