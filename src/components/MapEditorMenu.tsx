import React from 'react';

interface MapEditorMenuProps {
  onBack: () => void;
}

export const MapEditorMenu: React.FC<MapEditorMenuProps> = ({ onBack }) => (
  <div className="fixed inset-0 z-20 flex items-center justify-center bg-[#0c0910]/75 p-4">
    <section data-gamepad-scope="screen" className="rpg-window w-[520px] max-w-[96vw] p-6 text-center">
      <h1 className="font-rpg-title text-[20px] text-[#fff5db] m-0">MAP EDITOR</h1>
      <p className="text-[13px] text-[#d4c3a2] mt-4">
        The interactive map editor is coming soon.
      </p>
      <p className="text-[11px] text-[#b7ab9a] mt-2 mb-5">
        Current map data is available in <code>src/game/map.json</code>.
      </p>
      <button
        type="button"
        onClick={onBack}
        data-gamepad-default="true"
        data-gamepad-back="true"
        className="rpg-btn px-5 py-2.5 text-[12px]"
      >
        Back to Main Menu
      </button>
    </section>
  </div>
);
