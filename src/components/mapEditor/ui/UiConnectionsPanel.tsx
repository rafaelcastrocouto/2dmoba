import React, { useMemo, useState } from 'react';
import { Lock, Radio, Trash2 } from 'lucide-react';
import {
  describeUiScreenTransition,
  getUiScreenScope,
  isUiBoundaryConnectionLockedFromDelete,
  UiScreenNodeDef,
  UiScreenScope,
  UiSignalConnection,
  UiSignalEmissionRecord,
} from '../../../game/uiFlow';

interface UiConnectionsPanelProps {
  connections: UiSignalConnection[];
  allScreens?: UiScreenNodeDef[];
  editGame?: boolean;
  selectedConnectionId: string | null;
  selectedScreenId: string | null;
  signalLog: UiSignalEmissionRecord[];
  onSelectConnection: (connId: string) => void;
  onToggleConnectionEnabled: (connId: string) => void;
  onDeleteConnection: (connId: string) => void;
  onClearLog: () => void;
}

export const UiConnectionsPanel: React.FC<UiConnectionsPanelProps> = ({
  connections,
  allScreens,
  editGame = false,
  selectedConnectionId,
  selectedScreenId,
  signalLog,
  onSelectConnection,
  onToggleConnectionEnabled,
  onDeleteConnection,
  onClearLog,
}) => {
  const [filterText, setFilterText] = useState('');

  const scopeById = useMemo(() => {
    const map = new Map<string, UiScreenScope>();
    for (const s of allScreens ?? []) {
      map.set(s.id, getUiScreenScope(s));
    }
    return map;
  }, [allScreens]);

  const filtered = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return connections.filter((c) => {
      if (q) {
        const hay = `${c.sourceId} ${c.signal} ${c.targetId} ${c.method}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [connections, filterText]);

  return (
    <div className="flex flex-col gap-3">
      <section className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] text-[#ffe9b3] tracking-wider">
            SIGNAL CONNECTIONS ({filtered.length})
          </span>
        </div>

        <input
          type="text"
          placeholder="Filter screen, signal, method..."
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
          className="rpg-well px-2 py-1 text-[9px] text-[#ffe9b3]"
        />

        <div className="rpg-well p-1 flex flex-col gap-1 max-h-56 overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="p-2 text-[9px] text-[#94a3b8] text-center">
              No signal connections match filter.
            </div>
          ) : (
            filtered.map((c) => {
              const isSelected = selectedConnectionId === c.id;
              const isRelatedScreen =
                Boolean(selectedScreenId) &&
                (c.sourceId === selectedScreenId || c.targetId === selectedScreenId);
              const deleteLocked = isUiBoundaryConnectionLockedFromDelete(
                c,
                editGame,
                scopeById.size > 0 ? scopeById : undefined
              );
              return (
                <div
                  key={c.id}
                  onClick={() => onSelectConnection(c.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectConnection(c.id);
                    }
                  }}
                  className={`rpg-btn px-1.5 py-1 flex items-center justify-between gap-1 text-left ${
                    isSelected
                      ? 'rpg-btn-active'
                      : isRelatedScreen
                        ? 'border-[#f59e0b]'
                        : ''
                  } ${!c.enabled ? 'opacity-50' : ''}`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleConnectionEnabled(c.id);
                      }}
                      title={c.enabled ? 'Disable connection' : 'Enable connection'}
                      className={`w-2.5 h-2.5 rounded-full shrink-0 border ${
                        c.enabled
                          ? 'bg-[#4ade80] border-[#166534]'
                          : 'bg-[#3f3f46] border-[#71717a]'
                      }`}
                    />
                    <div className="min-w-0 font-mono">
                      <div className="text-[8.5px] text-[#fde68a] truncate">
                        {c.sourceId}.{c.signal}()
                      </div>
                      <div className="text-[8px] text-[#7dd3fc] truncate">
                        → {c.targetId}.{c.method}()
                      </div>
                      {c.transition && c.transition.type !== 'none' && (
                        <div className="text-[7.5px] text-[#86efac] truncate">
                          ✦ {describeUiScreenTransition(c.transition)}
                        </div>
                      )}
                    </div>
                  </div>
                  {deleteLocked ? (
                    <span
                      title="Game boundary connection locked while Edit Game is off"
                      className="p-0.5 text-[#f59e0b] shrink-0"
                    >
                      <Lock size={10} />
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteConnection(c.id);
                      }}
                      title="Delete connection"
                      className="p-0.5 text-[#9ca3af] hover:text-[#fca5a5] shrink-0"
                    >
                      <Trash2 size={10} />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>

      <section className="border-t border-[#4d3c2b] pt-2.5 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 text-[10px] text-[#ffe9b3] tracking-wider">
            <Radio size={12} className="text-[#4ade80]" />
            <span>SIGNAL LOG ({signalLog.length})</span>
          </div>
          {signalLog.length > 0 && (
            <button
              type="button"
              onClick={onClearLog}
              className="rpg-btn px-1.5 py-0.5 text-[8px]"
            >
              Clear
            </button>
          )}
        </div>
        <div className="rpg-well p-1.5 flex flex-col gap-1 max-h-36 overflow-y-auto font-mono text-[8px]">
          {signalLog.length === 0 ? (
            <div className="text-[#94a3b8] text-center py-1.5">
              Use Emit or navigate game menus to observe live signals.
            </div>
          ) : (
            signalLog.map((rec) => (
              <div key={rec.id} className="border-b border-[#2b2230] pb-0.5 last:border-b-0">
                <div className="flex justify-between gap-1 text-[#fde68a]">
                  <span className="truncate">
                    {rec.sourceId}.{rec.signal}()
                  </span>
                  <span className="text-[#7dd3fc] shrink-0">{rec.matchedConnections} hit</span>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};
