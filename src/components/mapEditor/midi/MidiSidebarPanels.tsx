import React, { useMemo, useState } from 'react';
import {
  Copy,
  Music,
  Plus,
  Sparkles,
  Star,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { SpriteSheetEntry } from '../../../game/atlas';
import type {
  MapAudioSample,
  MapMidiInstrument,
  MapMidiSong,
  MapSoundtrack,
  MidiQuantizeGrid,
} from '../../../game/constants';
import { getSpriteDataUrl } from '../../../game/sprites';
import { midiToNoteName, QUANTIZE_OPTIONS } from './midiUtils';
import type { ProceduralSongStyle } from './snesPresets';

interface MidiPropertiesSectionProps {
  song: MapMidiSong;
  soundtrack: MapSoundtrack;
  onUpdateSong: (updater: (cur: MapMidiSong) => MapMidiSong) => void;
  onToggleAutoPlayInGame: (autoPlay: boolean) => void;
  onClearSongNotes: () => void;
}

export const MidiPropertiesSection: React.FC<MidiPropertiesSectionProps> = ({
  song,
  soundtrack,
  onUpdateSong,
  onToggleAutoPlayInGame,
  onClearSongNotes,
}) => (
  <div className="rpg-well p-2 flex flex-col gap-1.5 text-[10px]">
    <label className="flex flex-col gap-0.5 text-[9px] text-[#d4c3a2]">
      <span>Song Title</span>
      <input
        type="text"
        value={song.name}
        onChange={(e) => onUpdateSong((cur) => ({ ...cur, name: e.target.value }))}
        className="rpg-well px-1.5 py-1 text-[10px] text-[#fff5db]"
      />
    </label>

    <div className="grid grid-cols-2 gap-1.5 text-[9px] text-[#d4c3a2]">
      <label className="flex flex-col gap-0.5">
        <span>Tempo (BPM)</span>
        <input
          type="number"
          min={40}
          max={240}
          value={song.bpm}
          onChange={(e) =>
            onUpdateSong((cur) => ({
              ...cur,
              bpm: Math.max(40, Math.min(240, Math.round(Number(e.target.value) || 120))),
            }))
          }
          className="rpg-well px-1.5 py-1 text-[10px] font-rpg-num text-[#ffe9b3]"
        />
      </label>
      <label className="flex flex-col gap-0.5">
        <span>Meter</span>
        <select
          value={song.stepsPerBar}
          onChange={(e) =>
            onUpdateSong((cur) => ({
              ...cur,
              stepsPerBar: Number(e.target.value) === 12 ? 12 : 16,
            }))
          }
          className="rpg-well px-1 py-1 text-[10px] text-[#ffe9b3]"
        >
          <option value={16}>4/4 (16 steps)</option>
          <option value={12}>3/4 (12 steps)</option>
        </select>
      </label>
    </div>

    <div className="grid grid-cols-2 gap-1.5 text-[9px] text-[#d4c3a2]">
      <label className="flex flex-col gap-0.5">
        <span>Length (Bars)</span>
        <input
          type="number"
          min={2}
          max={32}
          value={song.totalBars}
          onChange={(e) =>
            onUpdateSong((cur) => ({
              ...cur,
              totalBars: Math.max(2, Math.min(32, Math.round(Number(e.target.value) || 8))),
            }))
          }
          className="rpg-well px-1.5 py-1 text-[10px] font-rpg-num text-[#ffe9b3]"
        />
      </label>
      <div className="flex flex-col justify-end text-right font-rpg-num text-[9px] text-[#c7a76b]">
        <span>Notes: {song.notes.length}</span>
        <span>Tracks: {song.instruments.length}</span>
      </div>
    </div>

    <label className="flex items-center justify-between gap-2 text-[9px] text-[#e6dccb] cursor-pointer pt-1 border-t border-[#3b2d22]">
      <span>Auto-play soundtrack in match</span>
      <input
        type="checkbox"
        checked={soundtrack.autoPlayInGame !== false}
        onChange={(e) => onToggleAutoPlayInGame(e.target.checked)}
        className="rpg-checkbox shrink-0"
      />
    </label>

    <button
      type="button"
      onClick={onClearSongNotes}
      disabled={song.notes.length === 0}
      className="rpg-btn px-2 py-1 text-[9px] text-[#fca5a5] disabled:opacity-45 mt-0.5"
    >
      Clear All Notes in Song
    </button>
  </div>
);

interface MidiSongsBoxProps {
  songs: MapMidiSong[];
  activeSongId: string;
  soundtrackActiveSongId?: string;
  layersIconUrl?: string;
  onSelectSong: (songId: string) => void;
  onSetMapSoundtrackSong: (songId: string) => void;
  onCreateSong: () => void;
  onDuplicateSong: (songId: string) => void;
  onDeleteSong: (songId: string) => void;
  onLoadStarterKondoSong: () => void;
}

export const MidiSongsBox: React.FC<MidiSongsBoxProps> = ({
  songs,
  activeSongId,
  soundtrackActiveSongId,
  layersIconUrl,
  onSelectSong,
  onSetMapSoundtrackSong,
  onCreateSong,
  onDuplicateSong,
  onDeleteSong,
  onLoadStarterKondoSong,
}) => (
  <section className="flex flex-col gap-1.5">
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-1.5 text-[10px] text-[#ffe9b3] tracking-wider">
        {layersIconUrl ? (
          <img src={layersIconUrl} alt="" className="pixel-img w-3.5 h-3.5" />
        ) : (
          <Music size={12} />
        )}
        <span>SONGS ({songs.length})</span>
      </div>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={onCreateSong}
          title="New empty song"
          className="rpg-btn px-1.5 py-0.5 text-[9px] inline-flex items-center gap-0.5"
        >
          <Plus size={10} />
          <span>New</span>
        </button>
        <button
          type="button"
          onClick={onLoadStarterKondoSong}
          title="Add SNES 85 Koji Kondo-inspired starter theme"
          className="rpg-btn rpg-btn-gold px-1.5 py-0.5 text-[9px]"
        >
          85 Theme
        </button>
      </div>
    </div>

    <div className="rpg-well p-1.5 flex flex-col gap-1 max-h-36 overflow-y-auto">
      {songs.map((s) => {
        const isEditing = s.id === activeSongId;
        const isMapMain = s.id === (soundtrackActiveSongId || songs[0]?.id);
        return (
          <div
            key={s.id}
            className={`flex items-center justify-between gap-1 px-1.5 py-1 border ${
              isEditing
                ? 'bg-[#2e2038] border-[#e6b85f]'
                : 'bg-[#1a1320] border-[#3d2f23]'
            }`}
          >
            <button
              type="button"
              onClick={() => onSelectSong(s.id)}
              className="flex-1 min-w-0 text-left truncate text-[10px] text-[#fff5db]"
            >
              {s.name}
            </button>
            <span className="font-rpg-num text-[8px] text-[#b7ab9a] shrink-0">
              {s.bpm}
            </span>
            <button
              type="button"
              onClick={() => onSetMapSoundtrackSong(s.id)}
              title={isMapMain ? 'Active Map Soundtrack' : 'Set as Active Map Soundtrack'}
              className={`rpg-btn w-5 h-5 p-0 flex items-center justify-center shrink-0 ${
                isMapMain ? 'text-[#fde08a] border-[#e6b85f]' : 'opacity-60'
              }`}
            >
              <Star size={10} fill={isMapMain ? '#fde08a' : 'none'} />
            </button>
            <button
              type="button"
              onClick={() => onDuplicateSong(s.id)}
              title="Duplicate song"
              className="rpg-btn w-5 h-5 p-0 flex items-center justify-center shrink-0"
            >
              <Copy size={10} />
            </button>
            {songs.length > 1 && (
              <button
                type="button"
                onClick={() => onDeleteSong(s.id)}
                title="Delete song"
                className="rpg-btn w-5 h-5 p-0 flex items-center justify-center shrink-0 text-[#fca5a5]"
              >
                <Trash2 size={10} />
              </button>
            )}
          </div>
        );
      })}
    </div>
  </section>
);

interface MidiLayerOptionsProps {
  quantize: MidiQuantizeGrid;
  onChangeQuantize: (grid: MidiQuantizeGrid) => void;
  onQuantizeAllNotes: () => void;
  onTransposeSong: (semitones: number) => void;
  onGenerateSong: (style: ProceduralSongStyle) => void;
  onLoadSnesSamplePack: () => void;
}

export const MidiLayerOptions: React.FC<MidiLayerOptionsProps> = ({
  quantize,
  onChangeQuantize,
  onQuantizeAllNotes,
  onTransposeSong,
  onGenerateSong,
  onLoadSnesSamplePack,
}) => (
  <div className="rpg-well p-2 flex flex-col gap-1.5 text-[10px]">
    <div className="flex items-center justify-between gap-1.5">
      <span className="text-[9px] text-[#d4c3a2]">Quantize</span>
      <div className="flex items-center gap-1">
        <select
          value={quantize}
          onChange={(e) => onChangeQuantize(e.target.value as MidiQuantizeGrid)}
          className="rpg-well px-1.5 py-0.5 text-[9px] text-[#ffe9b3]"
        >
          {QUANTIZE_OPTIONS.map((q) => (
            <option key={q.id} value={q.id}>
              {q.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={onQuantizeAllNotes}
          className="rpg-btn px-1.5 py-0.5 text-[9px] whitespace-nowrap"
        >
          Snap
        </button>
      </div>
    </div>

    <div className="flex items-center justify-between gap-1.5">
      <span className="text-[9px] text-[#d4c3a2]">Transpose</span>
      <div className="flex items-center gap-1">
        {[-12, -1, 1, 12].map((delta) => (
          <button
            key={delta}
            type="button"
            onClick={() => onTransposeSong(delta)}
            className="rpg-btn px-1.5 py-0.5 text-[9px] font-rpg-num"
          >
            {delta > 0 ? `+${delta}` : delta}
          </button>
        ))}
      </div>
    </div>

    <div className="flex flex-wrap gap-1 pt-1 border-t border-[#3b2d22]">
      {(['overworld', 'adventure', 'dungeon', 'fanfare'] as ProceduralSongStyle[]).map((st) => (
        <button
          key={st}
          type="button"
          onClick={() => onGenerateSong(st)}
          className="rpg-btn px-1.5 py-0.5 text-[9px] inline-flex items-center gap-0.5 capitalize"
        >
          <Sparkles size={9} />
          <span>{st}</span>
        </button>
      ))}
    </div>

    <button
      type="button"
      onClick={onLoadSnesSamplePack}
      className="rpg-btn rpg-btn-gold px-2 py-1 text-[9px] mt-0.5"
    >
      Ensure SNES 85 Samples Loaded
    </button>
  </div>
);

interface MidiInstrumentsPanelProps {
  song: MapMidiSong;
  audioSamples: MapAudioSample[];
  atlasSprites: SpriteSheetEntry[];
  activeInstrumentId: string;
  onSelectInstrument: (instrumentId: string) => void;
  onAddInstrument: () => void;
  onDeleteInstrument: (instrumentId: string) => void;
  onUpdateInstrument: (
    instrumentId: string,
    patch: Partial<MapMidiInstrument>
  ) => void;
  onAuditionInstrument: (instrumentId: string) => void;
}

export const MidiInstrumentsPanel: React.FC<MidiInstrumentsPanelProps> = ({
  song,
  audioSamples,
  atlasSprites,
  activeInstrumentId,
  onSelectInstrument,
  onAddInstrument,
  onDeleteInstrument,
  onUpdateInstrument,
  onAuditionInstrument,
}) => {
  const [spriteSearch, setSpriteSearch] = useState('');
  const [showSpritePicker, setShowSpritePicker] = useState(false);

  const activeInst =
    song.instruments.find((i) => i.id === activeInstrumentId) ?? song.instruments[0] ?? null;

  const filteredSprites = useMemo(() => {
    const q = spriteSearch.trim().toLowerCase();
    const list = q
      ? atlasSprites.filter(
          (s) =>
            s.key.toLowerCase().includes(q) || s.category.toLowerCase().includes(q)
        )
      : atlasSprites;
    return list.slice(0, 60);
  }, [atlasSprites, spriteSearch]);

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] text-[#ffe9b3] tracking-wider font-bold">
          INSTRUMENTS &amp; SPRITES
        </span>
        <button
          type="button"
          onClick={onAddInstrument}
          className="rpg-btn px-1.5 py-0.5 text-[9px] inline-flex items-center gap-0.5"
        >
          <Plus size={10} />
          <span>Track</span>
        </button>
      </div>

      {/* Track List */}
      <div className="rpg-well p-1.5 flex flex-col gap-1 max-h-40 overflow-y-auto">
        {song.instruments.map((inst) => {
          const active = inst.id === activeInst?.id;
          const spriteUrl = getSpriteDataUrl(inst.spriteKey);
          return (
            <div
              key={inst.id}
              className={`flex items-center gap-1.5 px-1.5 py-1 border ${
                active
                  ? 'bg-[#2c1f36] border-[#e6b85f]'
                  : 'bg-[#1a1320] border-[#3d2f23]'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  onSelectInstrument(inst.id);
                  onAuditionInstrument(inst.id);
                }}
                className="flex-1 min-w-0 flex items-center gap-1.5 text-left"
              >
                <span className="w-4 h-4 flex items-center justify-center shrink-0 bg-[#120d17] border border-[#4d3c2b]">
                  {spriteUrl && (
                    <img
                      src={spriteUrl}
                      alt=""
                      className="pixel-img w-3.5 h-3.5 object-contain"
                    />
                  )}
                </span>
                <span className="truncate text-[10px] text-[#fff5db]">{inst.name}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onUpdateInstrument(inst.id, { muted: !inst.muted })
                }
                title={inst.muted ? 'Unmute track' : 'Mute track'}
                className={`rpg-btn w-5 h-5 p-0 flex items-center justify-center shrink-0 ${
                  inst.muted ? 'text-[#fca5a5]' : ''
                }`}
              >
                {inst.muted ? <VolumeX size={10} /> : <Volume2 size={10} />}
              </button>

              {song.instruments.length > 1 && (
                <button
                  type="button"
                  onClick={() => onDeleteInstrument(inst.id)}
                  title="Remove instrument track"
                  className="rpg-btn w-5 h-5 p-0 flex items-center justify-center shrink-0 text-[#fca5a5]"
                >
                  <Trash2 size={10} />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Selected Instrument Inspector (Sample Link + Sprite Icon Picker) */}
      {activeInst && (
        <div className="rpg-well p-2 flex flex-col gap-1.5 text-[9px] text-[#d4c3a2]">
          <label className="flex flex-col gap-0.5">
            <span>Track Name</span>
            <input
              type="text"
              value={activeInst.name}
              onChange={(e) =>
                onUpdateInstrument(activeInst.id, { name: e.target.value })
              }
              className="rpg-well px-1.5 py-1 text-[10px] text-[#fff5db]"
            />
          </label>

          <label className="flex flex-col gap-0.5">
            <span>Audio Sample Source</span>
            <select
              value={activeInst.sampleId}
              onChange={(e) => {
                const chosen = audioSamples.find((s) => s.id === e.target.value);
                onUpdateInstrument(activeInst.id, {
                  sampleId: e.target.value,
                  baseMidiNote: chosen?.baseMidiNote ?? activeInst.baseMidiNote ?? 60,
                });
              }}
              className="rpg-well px-1.5 py-1 text-[10px] text-[#ffe9b3]"
            >
              {audioSamples.map((smp) => (
                <option key={smp.id} value={smp.id}>
                  {smp.name} ({smp.source === 'recorded' ? 'WebM Rec' : 'Synth'})
                </option>
              ))}
            </select>
          </label>

          {/* Sprite Icon Selector */}
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span>Stamp Sprite Icon</span>
            <button
              type="button"
              onClick={() => setShowSpritePicker((v) => !v)}
              className="rpg-btn px-2 py-1 inline-flex items-center gap-1.5 text-[9px]"
            >
              {getSpriteDataUrl(activeInst.spriteKey) && (
                <img
                  src={getSpriteDataUrl(activeInst.spriteKey)}
                  alt=""
                  className="pixel-img w-3.5 h-3.5 object-contain"
                />
              )}
              <span className="truncate max-w-[110px]">{activeInst.spriteKey}</span>
            </button>
          </div>

          {showSpritePicker && (
            <div className="bg-[#140e19] border border-[#4d3c2b] p-1.5 flex flex-col gap-1.5">
              <input
                type="text"
                value={spriteSearch}
                onChange={(e) => setSpriteSearch(e.target.value)}
                placeholder="Search sprite icon..."
                className="rpg-well px-1.5 py-1 text-[9px] text-[#fff5db]"
              />
              <div className="grid grid-cols-6 gap-1 max-h-32 overflow-y-auto">
                {filteredSprites.map((sp) => {
                  const url = getSpriteDataUrl(sp.key);
                  const chosen = sp.key === activeInst.spriteKey;
                  return (
                    <button
                      key={sp.key}
                      type="button"
                      onClick={() => {
                        onUpdateInstrument(activeInst.id, { spriteKey: sp.key });
                        setShowSpritePicker(false);
                      }}
                      title={sp.key}
                      className={`rpg-btn h-7 p-0.5 flex items-center justify-center ${
                        chosen ? 'rpg-btn-active' : ''
                      }`}
                    >
                      {url && (
                        <img
                          src={url}
                          alt={sp.key}
                          className="pixel-img w-5 h-5 object-contain"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            <label className="flex flex-col gap-0.5">
              <span>Base Note ({midiToNoteName(activeInst.baseMidiNote ?? 60)})</span>
              <input
                type="number"
                min={36}
                max={84}
                value={activeInst.baseMidiNote ?? 60}
                onChange={(e) =>
                  onUpdateInstrument(activeInst.id, {
                    baseMidiNote: Math.max(36, Math.min(84, Math.round(Number(e.target.value) || 60))),
                  })
                }
                className="rpg-well px-1.5 py-0.5 text-[10px] font-rpg-num text-[#ffe9b3]"
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span>Transpose ({activeInst.transpose ?? 0})</span>
              <input
                type="number"
                min={-24}
                max={24}
                value={activeInst.transpose ?? 0}
                onChange={(e) =>
                  onUpdateInstrument(activeInst.id, {
                    transpose: Math.max(-24, Math.min(24, Math.round(Number(e.target.value) || 0))),
                  })
                }
                className="rpg-well px-1.5 py-0.5 text-[10px] font-rpg-num text-[#ffe9b3]"
              />
            </label>
          </div>

          <div>
            <div className="flex justify-between items-center text-[9px] mb-0.5">
              <span>Track Volume</span>
              <span className="font-rpg-num text-[#fde08a]">
                {Math.round((activeInst.volume ?? 0.85) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={150}
              step={5}
              value={Math.round((activeInst.volume ?? 0.85) * 100)}
              onChange={(e) =>
                onUpdateInstrument(activeInst.id, {
                  volume: Number(e.target.value) / 100,
                })
              }
              aria-label="Track Volume"
              className="rpg-slider"
            />
          </div>
        </div>
      )}
    </section>
  );
};
