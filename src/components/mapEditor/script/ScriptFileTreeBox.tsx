import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  FilePlus2,
  Folder,
  FolderOpen,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  buildProjectFileTree,
  MAP_SCRIPTS_FOLDER_PREFIX,
  ProjectZipStore,
  ScriptTreeNode,
} from './projectZipStore';

interface ScriptFileTreeBoxProps {
  store: ProjectZipStore;
  activeFilePath: string;
  scriptRevision: number;
  editGame?: boolean;
  layersIconUrl?: string;
  creatingNewFile: boolean;
  onSetCreatingNewFile: (open: boolean) => void;
  onOpenFile: (path: string) => void;
  onCreateFile: (rawPath: string) => { ok: boolean; error?: string };
  onDeleteFile: (path: string) => void;
  onTriggerImportZip: () => void;
}

export const ScriptFileTreeBox: React.FC<ScriptFileTreeBoxProps> = ({
  store,
  activeFilePath,
  scriptRevision,
  editGame = false,
  layersIconUrl,
  creatingNewFile,
  onSetCreatingNewFile,
  onOpenFile,
  onCreateFile,
  onDeleteFile,
  onTriggerImportZip,
}) => {
  void scriptRevision;
  const [search, setSearch] = useState('');
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({
    'map-scripts': true,
    src: true,
    'src/components': true,
    'src/game': true,
    maps: true,
  });
  const [showAssets, setShowAssets] = useState(false);
  const [newFileDraft, setNewFileDraft] = useState('map-scripts/custom_rules.js');
  const [newFileError, setNewFileError] = useState('');

  const allEditablePaths = editGame
    ? store.getEditablePaths()
    : store.getEditablePaths().filter((p) => p.startsWith(MAP_SCRIPTS_FOLDER_PREFIX));
  const binaryAssetPaths = editGame ? store.getBinaryAssetPaths() : [];
  const modifiedSet = new Set(store.getModifiedPaths());

  const trimmedQuery = search.trim().toLowerCase();
  const filteredPaths = useMemo(
    () =>
      trimmedQuery
        ? allEditablePaths.filter((p) => p.toLowerCase().includes(trimmedQuery))
        : allEditablePaths,
    [allEditablePaths, trimmedQuery]
  );

  const treeNodes = useMemo(() => buildProjectFileTree(filteredPaths), [filteredPaths]);

  const toggleFolder = (folderPath: string) => {
    setExpandedFolders((prev) => ({
      ...prev,
      [folderPath]: !(prev[folderPath] ?? false),
    }));
  };

  const handleSubmitNewFile = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onCreateFile(newFileDraft);
    if (!res.ok) {
      setNewFileError(res.error ?? 'Invalid path');
      return;
    }
    setNewFileError('');
    onSetCreatingNewFile(false);
  };

  const renderNodes = (nodes: ScriptTreeNode[], depth: number): React.ReactNode =>
    nodes.map((node) => {
      if (node.kind === 'folder') {
        const isExpanded =
          trimmedQuery.length > 0 ||
          (expandedFolders[node.path] ?? false) ||
          activeFilePath.startsWith(`${node.path}/`);
        return (
          <div key={`dir-${node.path}`} className="flex flex-col">
            <button
              type="button"
              onClick={() => toggleFolder(node.path)}
              style={{ paddingLeft: `${depth * 10 + 4}px` }}
              className="flex items-center gap-1 py-0.5 pr-1.5 text-left text-[9px] text-[#e6b85f] hover:bg-[#2a1f31] rounded transition-colors"
            >
              {isExpanded ? (
                <ChevronDown size={10} className="shrink-0 text-[#9b8b78]" />
              ) : (
                <ChevronRight size={10} className="shrink-0 text-[#9b8b78]" />
              )}
              {isExpanded ? (
                <FolderOpen size={11} className="shrink-0 text-[#e6b85f]" />
              ) : (
                <Folder size={11} className="shrink-0 text-[#c99b43]" />
              )}
              <span className="truncate font-mono">{node.name}</span>
            </button>
            {isExpanded && <div className="flex flex-col">{renderNodes(node.children, depth + 1)}</div>}
          </div>
        );
      }

      const isActive = node.path === activeFilePath;
      const isModified = modifiedSet.has(node.path);

      return (
        <div
          key={`file-${node.path}`}
          style={{ paddingLeft: `${depth * 10 + 14}px` }}
          className={`group flex items-center gap-1 py-0.5 pr-1 rounded transition-colors ${
            isActive
              ? 'bg-[#3b2c43] text-[#fff5db]'
              : 'text-[#d4c3a2] hover:bg-[#251b2b] hover:text-[#ffe9b3]'
          }`}
        >
          <button
            type="button"
            onClick={() => onOpenFile(node.path)}
            title={node.path}
            className="flex-1 min-w-0 flex items-center gap-1 text-left"
          >
            <Code2
              size={10}
              className={`shrink-0 ${isActive ? 'text-[#e6b85f]' : 'text-[#7dd3fc]/80'}`}
            />
            <span className="truncate font-mono text-[9px]">{node.name}</span>
            {isModified && (
              <span
                title="Modified"
                className="w-1.5 h-1.5 rounded-full bg-[#fbbf24] shrink-0"
              />
            )}
          </button>
          <button
            type="button"
            onClick={() => onDeleteFile(node.path)}
            title={`Remove ${node.name} from archive`}
            aria-label={`Delete ${node.path}`}
            className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 text-[#9b8b78] hover:text-[#fca5a5] shrink-0 transition-opacity"
          >
            <Trash2 size={9} />
          </button>
        </div>
      );
    });

  return (
    <section className="border-t border-[#4d3c2b] pt-2.5 flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 text-[10px] text-[#ffe9b3] tracking-wider min-w-0">
          {layersIconUrl && <img src={layersIconUrl} alt="" className="pixel-img w-3.5 h-3.5 shrink-0" />}
          <span className="truncate">{editGame ? 'PROJECT FILES' : 'MAP SCRIPTS'}</span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              setNewFileError('');
              onSetCreatingNewFile(!creatingNewFile);
            }}
            title={editGame ? 'Create new project file' : 'Create new map script'}
            className="rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-0.5"
          >
            <FilePlus2 size={10} />
            <span>New</span>
          </button>
          <button
            type="button"
            onClick={onTriggerImportZip}
            title="Import project .zip"
            className="rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-0.5"
          >
            <Upload size={10} />
            <span>Zip</span>
          </button>
        </div>
      </div>

      {creatingNewFile && (
        <form onSubmit={handleSubmitNewFile} className="rpg-well p-1.5 flex flex-col gap-1">
          <div className="flex items-center gap-1">
            <input
              type="text"
              value={newFileDraft}
              onChange={(e) => {
                setNewFileDraft(e.target.value);
                if (newFileError) setNewFileError('');
              }}
              placeholder={editGame ? 'src/custom/helper.ts' : 'map-scripts/custom_rules.js'}
              aria-label="New file path"
              autoFocus
              className="rpg-well flex-1 min-w-0 px-1.5 py-1 text-[9px] font-mono text-[#ffe9b3]"
            />
            <button
              type="submit"
              aria-label="Create file"
              className="rpg-btn w-6 h-6 p-0 flex items-center justify-center shrink-0 text-[#6ee7b7]"
            >
              <Check size={11} />
            </button>
            <button
              type="button"
              onClick={() => onSetCreatingNewFile(false)}
              aria-label="Cancel new file"
              className="rpg-btn w-6 h-6 p-0 flex items-center justify-center shrink-0"
            >
              <X size={11} />
            </button>
          </div>
          {newFileError && <span className="text-[8px] text-[#fca5a5]">{newFileError}</span>}
        </form>
      )}

      <div className="relative flex items-center">
        <Search size={11} className="absolute left-2 text-[#8f7d68] pointer-events-none" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={editGame ? 'Filter files (ts, json, css)...' : 'Filter map scripts...'}
          aria-label="Filter project files"
          className="rpg-well w-full pl-6 pr-6 py-1 text-[9px] text-[#ffe9b3]"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            aria-label="Clear file filter"
            className="absolute right-1.5 text-[#9b8b78] hover:text-[#ffe9b3]"
          >
            <X size={10} />
          </button>
        )}
      </div>

      <div className="rpg-well p-1.5 flex flex-col gap-0.5 max-h-60 overflow-y-auto">
        {treeNodes.length === 0 ? (
          <div className="p-2 text-[9px] text-[#c7baaa] text-center">
            {editGame || trimmedQuery
              ? 'No matching files.'
              : 'No game scripts yet. Click New to add one.'}
          </div>
        ) : (
          renderNodes(treeNodes, 0)
        )}

        {binaryAssetPaths.length > 0 && !trimmedQuery && (
          <div className="border-t border-[#3b2d22] mt-1 pt-1">
            <button
              type="button"
              onClick={() => setShowAssets((v) => !v)}
              className="w-full flex items-center justify-between px-1 py-0.5 text-[8px] text-[#9b8b78] hover:text-[#ffe9b3]"
            >
              <span>Bundled Assets ({binaryAssetPaths.length})</span>
              <span>{showAssets ? 'Hide' : 'Show'}</span>
            </button>
            {showAssets && (
              <div className="pl-2 flex flex-col gap-0.5 mt-0.5">
                {binaryAssetPaths.map((assetPath) => (
                  <div
                    key={assetPath}
                    className="text-[8px] font-mono text-[#8f7d68] truncate py-0.5"
                    title={assetPath}
                  >
                    {assetPath}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
