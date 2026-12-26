import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Plus, Trash2 } from 'lucide-react';

export type JsonValueType = 'string' | 'number' | 'boolean' | 'null' | 'object' | 'array';

export function detectJsonType(value: unknown): JsonValueType {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'string') return 'string';
  if (typeof value === 'number') return 'number';
  if (typeof value === 'boolean') return 'boolean';
  return 'object';
}

export function createDefaultJsonValue(type: JsonValueType): unknown {
  switch (type) {
    case 'number':
      return 0;
    case 'boolean':
      return false;
    case 'null':
      return null;
    case 'object':
      return {};
    case 'array':
      return [];
    default:
      return '';
  }
}

function cloneShapeDefault(sample: unknown): unknown {
  if (sample === null) return null;
  if (Array.isArray(sample)) return [];
  if (typeof sample === 'string') return '';
  if (typeof sample === 'number') return 0;
  if (typeof sample === 'boolean') return false;
  if (typeof sample === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(sample as Record<string, unknown>)) {
      out[k] = cloneShapeDefault(v);
    }
    return out;
  }
  return '';
}

function isPrimitive(value: unknown): boolean {
  return (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  );
}

function formatSummary(value: unknown): string {
  if (Array.isArray(value)) {
    return `${value.length} ${value.length === 1 ? 'item' : 'items'}`;
  }
  if (value && typeof value === 'object') {
    const keys = Object.keys(value as Record<string, unknown>);
    if (keys.length === 0) return 'empty';
    const preview = keys.slice(0, 3).join(', ');
    return `${keys.length} ${keys.length === 1 ? 'field' : 'fields'}${preview ? ` · ${preview}${keys.length > 3 ? '…' : ''}` : ''}`;
  }
  return '';
}

interface JsonValueEditorProps {
  value: unknown;
  onChange: (next: unknown) => void;
  depth?: number;
  label?: string;
}

export const JsonValueEditor: React.FC<JsonValueEditorProps> = ({
  value,
  onChange,
  depth = 0,
  label,
}) => {
  const valueType = detectJsonType(value);
  const [expanded, setExpanded] = useState<boolean>(depth < 1);
  const [addKey, setAddKey] = useState('');
  const [addType, setAddType] = useState<JsonValueType>('string');
  const [addError, setAddError] = useState<string | null>(null);
  const [showAddRow, setShowAddRow] = useState(false);

  if (valueType === 'string') {
    return (
      <input
        type="text"
        aria-label={label ?? 'text value'}
        value={value as string}
        onChange={(e) => onChange(e.target.value)}
        className="rpg-well w-full min-w-0 px-2 py-1 text-[10px] text-[#fff5db] font-mono"
      />
    );
  }

  if (valueType === 'number') {
    return (
      <input
        type="number"
        aria-label={label ?? 'number value'}
        step="any"
        value={Number.isFinite(value as number) ? (value as number) : 0}
        onChange={(e) => {
          const parsed = Number(e.target.value);
          if (Number.isFinite(parsed)) onChange(parsed);
        }}
        className="rpg-well font-rpg-num w-full min-w-0 px-2 py-1 text-[10px] text-[#ffe9b3]"
      />
    );
  }

  if (valueType === 'boolean') {
    const checked = Boolean(value);
    return (
      <label className="inline-flex items-center gap-2 text-[9px] text-[#ffe9b3] cursor-pointer py-0.5">
        <input
          type="checkbox"
          aria-label={label ?? 'boolean value'}
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="rpg-checkbox"
        />
        <span>{checked ? 'true' : 'false'}</span>
      </label>
    );
  }

  if (valueType === 'null') {
    return (
      <div className="flex items-center gap-2 text-[9px] text-[#9b8b77] italic">
        <span>null</span>
        <select
          aria-label={`Change type for ${label ?? 'value'}`}
          value="null"
          onChange={(e) => onChange(createDefaultJsonValue(e.target.value as JsonValueType))}
          className="rpg-well px-1.5 py-0.5 text-[9px] text-[#ffe9b3] not-italic"
        >
          <option value="null">null</option>
          <option value="string">string</option>
          <option value="number">number</option>
          <option value="boolean">boolean</option>
          <option value="object">object</option>
          <option value="array">array</option>
        </select>
      </div>
    );
  }

  if (valueType === 'array') {
    const arr = value as unknown[];
    const handleUpdateItem = (idx: number, nextItem: unknown) => {
      const next = arr.slice();
      next[idx] = nextItem;
      onChange(next);
    };
    const handleRemoveItem = (idx: number) => {
      onChange(arr.filter((_, i) => i !== idx));
    };
    const handleAddItem = (typeOverride?: JsonValueType) => {
      const nextItem =
        typeOverride === undefined && arr.length > 0
          ? cloneShapeDefault(arr[arr.length - 1])
          : createDefaultJsonValue(typeOverride ?? addType);
      onChange([...arr, nextItem]);
      setExpanded(true);
      setShowAddRow(false);
    };

    return (
      <div className="flex flex-col gap-1.5 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="flex items-center gap-1 text-[9px] text-[#d4c3a2] hover:text-[#fff5db] min-w-0 text-left"
          >
            {expanded ? (
              <ChevronDown size={11} className="shrink-0 text-[#e6b85f]" />
            ) : (
              <ChevronRight size={11} className="shrink-0 text-[#e6b85f]" />
            )}
            <span className="truncate font-mono">{formatSummary(arr)}</span>
          </button>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (arr.length > 0) {
                  handleAddItem();
                } else {
                  setExpanded(true);
                  setShowAddRow((v) => !v);
                }
              }}
              className="rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-0.5"
            >
              <Plus size={10} />
              <span>Add</span>
            </button>
            {arr.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setExpanded(true);
                  setShowAddRow((v) => !v);
                }}
                aria-label="Choose new item type"
                className="rpg-btn px-1.5 py-0.5 text-[8px] text-[#d4c3a2]"
              >
                …
              </button>
            )}
          </div>
        </div>

        {expanded && (
          <div className="flex flex-col gap-1.5 pl-2 border-l border-[#4d3c2b]/80">
            {arr.map((item, idx) => {
              const prim = isPrimitive(item);
              return (
                <div
                  key={idx}
                  className={
                    prim
                      ? 'flex items-center gap-1.5 min-w-0'
                      : 'rounded border border-[#3f3124] bg-[#1b131e]/70 p-1.5 flex flex-col gap-1 min-w-0'
                  }
                >
                  {prim ? (
                    <>
                      <span className="font-mono text-[8px] text-[#9b8b77] w-6 shrink-0">
                        #{idx}
                      </span>
                      <div className="flex-1 min-w-0">
                        <JsonValueEditor
                          value={item}
                          depth={depth + 1}
                          label={`${label ?? 'item'} #${idx}`}
                          onChange={(nextItem) => handleUpdateItem(idx, nextItem)}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(idx)}
                        aria-label={`Remove item ${idx}`}
                        className="rpg-btn w-6 h-6 flex items-center justify-center text-[#fca5a5] shrink-0"
                      >
                        <Trash2 size={10} />
                      </button>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[8px] text-[#e6b85f]">
                          Item #{idx}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(idx)}
                          aria-label={`Remove item ${idx}`}
                          className="rpg-btn w-5 h-5 flex items-center justify-center text-[#fca5a5] shrink-0"
                        >
                          <Trash2 size={10} />
                        </button>
                      </div>
                      <JsonValueEditor
                        value={item}
                        depth={depth + 1}
                        label={`${label ?? 'item'} #${idx}`}
                        onChange={(nextItem) => handleUpdateItem(idx, nextItem)}
                      />
                    </>
                  )}
                </div>
              );
            })}

            {arr.length === 0 && (
              <div className="text-[8px] text-[#9b8b77] italic py-0.5">No items</div>
            )}

            {showAddRow && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <select
                  aria-label="New array item type"
                  value={addType}
                  onChange={(e) => setAddType(e.target.value as JsonValueType)}
                  className="rpg-well px-1.5 py-0.5 text-[9px] text-[#ffe9b3]"
                >
                  <option value="string">string</option>
                  <option value="number">number</option>
                  <option value="boolean">boolean</option>
                  <option value="object">object</option>
                  <option value="array">array</option>
                  <option value="null">null</option>
                </select>
                <button
                  type="button"
                  onClick={() => handleAddItem(addType)}
                  className="rpg-btn px-2 py-0.5 text-[8px] inline-flex items-center gap-0.5"
                >
                  <Plus size={10} />
                  <span>Add {addType}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // Object
  const obj = value as Record<string, unknown>;
  const entries = Object.entries(obj);

  const handleUpdateField = (key: string, nextVal: unknown) => {
    onChange({ ...obj, [key]: nextVal });
  };

  const handleRemoveField = (key: string) => {
    const next = { ...obj };
    delete next[key];
    onChange(next);
  };

  const handleAddField = () => {
    const key = addKey.trim();
    if (!key) {
      setAddError('Enter a field name.');
      return;
    }
    if (Object.prototype.hasOwnProperty.call(obj, key)) {
      setAddError(`"${key}" already exists.`);
      return;
    }
    onChange({ ...obj, [key]: createDefaultJsonValue(addType) });
    setAddKey('');
    setAddError(null);
    setShowAddRow(false);
    setExpanded(true);
  };

  return (
    <div className="flex flex-col gap-1.5 min-w-0">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-1 text-[9px] text-[#d4c3a2] hover:text-[#fff5db] min-w-0 text-left"
        >
          {expanded ? (
            <ChevronDown size={11} className="shrink-0 text-[#e6b85f]" />
          ) : (
            <ChevronRight size={11} className="shrink-0 text-[#e6b85f]" />
          )}
          <span className="truncate font-mono">{formatSummary(obj)}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setExpanded(true);
            setShowAddRow((v) => !v);
            setAddError(null);
          }}
          className="rpg-btn px-1.5 py-0.5 text-[8px] inline-flex items-center gap-0.5 shrink-0"
        >
          <Plus size={10} />
          <span>Add</span>
        </button>
      </div>

      {expanded && (
        <div className="flex flex-col gap-1.5 pl-2 border-l border-[#4d3c2b]/80">
          {entries.map(([k, v]) => {
            const prim = isPrimitive(v);
            return (
              <div
                key={k}
                className={
                  prim
                    ? 'grid grid-cols-[minmax(80px,140px)_1fr_auto] items-center gap-1.5 min-w-0'
                    : 'rounded border border-[#3f3124] bg-[#1b131e]/70 p-1.5 flex flex-col gap-1 min-w-0'
                }
              >
                {prim ? (
                  <>
                    <span
                      title={k}
                      className="font-mono text-[9px] text-[#d4c3a2] truncate"
                    >
                      {k}
                    </span>
                    <div className="min-w-0">
                      <JsonValueEditor
                        value={v}
                        depth={depth + 1}
                        label={k}
                        onChange={(nextVal) => handleUpdateField(k, nextVal)}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveField(k)}
                      aria-label={`Remove ${k}`}
                      className="rpg-btn w-6 h-6 flex items-center justify-center text-[#fca5a5] shrink-0"
                    >
                      <Trash2 size={10} />
                    </button>
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        title={k}
                        className="font-mono text-[9px] text-[#ffe9b3] truncate"
                      >
                        {k}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveField(k)}
                        aria-label={`Remove ${k}`}
                        className="rpg-btn w-5 h-5 flex items-center justify-center text-[#fca5a5] shrink-0"
                      >
                        <Trash2 size={10} />
                      </button>
                    </div>
                    <JsonValueEditor
                      value={v}
                      depth={depth + 1}
                      label={k}
                      onChange={(nextVal) => handleUpdateField(k, nextVal)}
                    />
                  </>
                )}
              </div>
            );
          })}

          {entries.length === 0 && (
            <div className="text-[8px] text-[#9b8b77] italic py-0.5">No fields</div>
          )}

          {showAddRow && (
            <div className="flex flex-col gap-1 pt-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  type="text"
                  placeholder="fieldName"
                  value={addKey}
                  onChange={(e) => {
                    setAddKey(e.target.value);
                    setAddError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddField();
                    }
                  }}
                  className="rpg-well flex-1 min-w-[110px] px-2 py-0.5 text-[9px] text-[#fff5db] font-mono"
                />
                <select
                  aria-label="New field type"
                  value={addType}
                  onChange={(e) => setAddType(e.target.value as JsonValueType)}
                  className="rpg-well px-1.5 py-0.5 text-[9px] text-[#ffe9b3]"
                >
                  <option value="string">string</option>
                  <option value="number">number</option>
                  <option value="boolean">boolean</option>
                  <option value="object">object</option>
                  <option value="array">array</option>
                  <option value="null">null</option>
                </select>
                <button
                  type="button"
                  onClick={handleAddField}
                  className="rpg-btn px-2 py-0.5 text-[8px] inline-flex items-center gap-0.5 shrink-0"
                >
                  <Plus size={10} />
                  <span>Add</span>
                </button>
              </div>
              {addError && <span className="text-[8px] text-[#fca5a5]">{addError}</span>}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
