import React from 'react';
import { Code2, RotateCcw, X } from 'lucide-react';
import { MAP_SCRIPTS_FOLDER_PREFIX, ProjectZipStore } from './projectZipStore';

interface ScriptOpenTabsPanelProps {
  store: ProjectZipStore;
  openTabs: string[];
  activeFilePath: string;
  scriptRevision: number;
  editGame?: boolean;
  onSelectTab: (path: string) => void;
  onCloseTab: (path: string) => void;
  onRevertFile: (path: string) => void;
}

export const ScriptOpenTabsPanel: React.FC<ScriptOpenTabsPanelProps> = ({
  store,
  openTabs,
  activeFilePath,
  scriptRevision,
  editGame = false,
  onSelectTab,
  onCloseTab,
  onRevertFile,
}) => {
  void scriptRevision;
  const modifiedPaths = editGame
    ? store.getModifiedPaths()
    : store.getModifiedPaths().filter((p) => p.startsWith(MAP_SCRIPTS_FOLDER_PREFIX));
  const totalEditable = editGame
    ? store.getEditablePaths().length
    : store.getEditablePaths().filter((p) => p.startsWith(MAP_SCRIPTS_FOLDER_PREFIX)).length;
  const totalAssets = store.getBinaryAssetPaths().length;

  return (
    <div className="flex flex-col gap-3">
      <section className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] text-[#ffe9b3] tracking-wider">OPEN TABS</span>
          <span className="font-rpg-num text-[8px] text-[#c7baaa]">{openTabs.length} open</span>
        </div>
        <div className="rpg-well p-1.5 flex flex-col gap-1 max-h-40 overflow-y-auto">
          {openTabs.length === 0 ? (
            <div className="p-2 text-[9px] text-[#c7baaa] text-center">No tabs open.</div>
          ) : (
            openTabs.map((tabPath) => {
              const isActive = tabPath === activeFilePath;
              const isModified = store.isModified(tabPath);
              const name = tabPath.split('/').pop() ?? tabPath;
              return (
                <div key={tabPath} className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onSelectTab(tabPath)}
                    title={tabPath}
                    className={`rpg-btn flex-1 min-w-0 px-1.5 py-1 text-left flex items-center justify-between gap-1.5 ${
                      isActive ? 'rpg-btn-active' : ''
                    }`}
                  >
                    <span className="flex items-center gap-1 min-w-0">
                      <Code2 size={10} className="shrink-0 text-[#e6b85f]" />
                      <span className="truncate font-mono text-[9px] text-[#fff5db]">{name}</span>
                    </span>
                    {isModified && (
                      <span className="text-[8px] text-[#fbbf24] shrink-0">mod</span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onCloseTab(tabPath)}
                    aria-label={`Close tab ${name}`}
                    className="rpg-btn w-6 h-6 p-0 flex items-center justify-center shrink-0"
                  >
                    <X size={10} />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </section>

      <section className="border-t border-[#4d3c2b] pt-2.5 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] text-[#ffe9b3] tracking-wider">MODIFIED FILES</span>
          <span className="font-rpg-num text-[8px] text-[#fbbf24]">{modifiedPaths.length}</span>
        </div>
        <div className="rpg-well p-1.5 flex flex-col gap-1 max-h-36 overflow-y-auto">
          {modifiedPaths.length === 0 ? (
            <div className="p-1.5 text-[8px] text-[#9b8b78] leading-relaxed">
              {editGame
                ? `Archive matches baseline (${totalEditable} code/data files, ${totalAssets} assets ready for JSZip export).`
                : `Map scripts match baseline (${totalEditable} script file${totalEditable === 1 ? '' : 's'} attached to map JSON).`}
            </div>
          ) : (
            modifiedPaths.map((modPath) => (
              <div key={modPath} className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onSelectTab(modPath)}
                  title={modPath}
                  className="rpg-btn flex-1 min-w-0 px-1.5 py-1 text-left font-mono text-[8px] text-[#ffe9b3] truncate"
                >
                  {modPath}
                </button>
                {store.getBaselineContent(modPath) !== undefined && (
                  <button
                    type="button"
                    onClick={() => onRevertFile(modPath)}
                    title={`Revert ${modPath}`}
                    aria-label={`Revert ${modPath}`}
                    className="rpg-btn w-6 h-6 p-0 flex items-center justify-center shrink-0"
                  >
                    <RotateCcw size={9} />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};
