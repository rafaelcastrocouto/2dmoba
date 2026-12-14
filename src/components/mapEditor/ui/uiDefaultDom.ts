import {
  cloneDomElements,
  UiDomElementDef,
  UiScreenNodeDef,
} from '../../../game/uiFlow';

function el(
  id: string,
  tag: UiDomElementDef['tag'],
  className: string,
  opts?: Partial<Omit<UiDomElementDef, 'id' | 'tag' | 'className'>>
): UiDomElementDef {
  return {
    id,
    tag,
    className,
    visible: true,
    ...opts,
  };
}

export function createDefaultScreenDomElements(screen: UiScreenNodeDef): UiDomElementDef[] {
  switch (screen.id) {
    case 'start_menu':
      return [
        el(
          'el_start_window',
          'section',
          'start-menu-window relative flex flex-col items-center justify-center gap-5 text-center overflow-hidden mx-auto',
          {
            label: 'Start Menu Window',
            children: [
              el('el_start_socials', 'div', 'absolute top-2.5 right-2.5 z-10 flex items-center gap-2', {
                label: 'Social Links',
                children: [
                  el('el_start_github', 'a', 'rpg-btn p-1.5 inline-flex items-center justify-center', {
                    label: 'GitHub Link',
                    spriteKey: 'ui_icon_github',
                    href: 'https://github.com/rafaelcastrocouto/2dmoba',
                  }),
                  el('el_start_discord', 'a', 'rpg-btn p-1.5 inline-flex items-center justify-center', {
                    label: 'Discord Link',
                    spriteKey: 'ui_icon_discord',
                    href: 'https://discord.gg/a4TwjAR',
                  }),
                ],
              }),
              el('el_start_brand', 'div', 'start-menu-brand flex flex-col items-center', {
                label: 'Brand Block',
                children: [
                  el(
                    'el_start_title',
                    'h1',
                    'font-rpg-title text-[36px] tracking-[3px] text-[#ffe9b3] m-0 drop-shadow-[0_3px_2px_rgba(12,9,16,0.95)]',
                    {
                      label: 'Title Heading',
                      text: '2DMOBA',
                    }
                  ),
                  el(
                    'el_start_tagline',
                    'p',
                    'start-menu-tagline text-[11px] tracking-wider text-[#efe2c6] mt-2 mb-0 drop-shadow-[0_2px_2px_rgba(12,9,16,0.95)]',
                    {
                      label: 'Tagline',
                      text: 'Build you own 2D browser game.',
                    }
                  ),
                ],
              }),
              el(
                'el_start_actions',
                'div',
                'start-menu-actions flex flex-col items-center justify-center gap-2.5 w-full max-w-[260px]',
                {
                  label: 'Action Buttons',
                  children: [
                    el(
                      'el_start_btn_new_game',
                      'button',
                      'start-menu-action rpg-btn rpg-btn-gold w-full px-6 py-3 text-[13px] whitespace-nowrap',
                      {
                        label: 'New Game Button',
                        text: 'New Game',
                        onClickSignal: 'new_game_pressed',
                      }
                    ),
                    el(
                      'el_start_btn_quick_play',
                      'button',
                      'start-menu-action rpg-btn w-full px-5 py-3 text-[12px] whitespace-nowrap',
                      {
                        label: 'Quick Play Button',
                        text: 'Quick Play',
                        onClickSignal: 'quick_play_pressed',
                      }
                    ),
                    el(
                      'el_start_btn_load_game',
                      'button',
                      'start-menu-action rpg-btn w-full px-5 py-3 text-[12px] whitespace-nowrap',
                      {
                        label: 'Load Game Button',
                        text: 'Load Game',
                        onClickSignal: 'load_game_pressed',
                      }
                    ),
                    el(
                      'el_start_btn_map_editor',
                      'button',
                      'start-menu-action rpg-btn w-full px-5 py-3 text-[12px] whitespace-nowrap',
                      {
                        label: 'Map Editor Button',
                        text: 'Map Editor',
                        onClickSignal: 'map_editor_pressed',
                      }
                    ),
                    el(
                      'el_start_btn_options',
                      'button',
                      'start-menu-action rpg-btn w-full px-5 py-3 text-[12px] whitespace-nowrap',
                      {
                        label: 'Options Button',
                        text: 'Options',
                        onClickSignal: 'options_pressed',
                      }
                    ),
                  ],
                }
              ),
            ],
          }
        ),
      ];

    case 'choose_map':
      return [
        el('el_map_window', 'section', 'rpg-window w-[760px] max-w-full p-5 flex flex-col gap-4 mx-auto', {
          label: 'Choose Map Window',
          children: [
            el('el_map_header', 'header', 'flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#4d3c2b] pb-3', {
              label: 'Header',
              children: [
                el('el_map_header_titles', 'div', 'flex flex-col', {
                  label: 'Title Group',
                  children: [
                    el('el_map_title', 'h1', 'font-rpg-title text-[20px] text-[#fff5db] m-0', {
                      label: 'Screen Title',
                      text: 'CHOOSE A MAP',
                    }),
                    el('el_map_subtitle', 'p', 'text-[11px] text-[#c7baaa] mt-1 mb-0', {
                      label: 'Subtitle',
                      text: 'Select a battlefield before choosing your champion.',
                    }),
                  ],
                }),
                el('el_map_header_actions', 'div', 'flex items-center gap-2', {
                  label: 'Header Buttons',
                  children: [
                    el('el_map_btn_load', 'button', 'rpg-btn px-3 py-2 text-[11px] whitespace-nowrap', {
                      label: 'Load Map Button',
                      text: 'Load Map',
                      onClickSignal: 'import_pressed',
                    }),
                    el('el_map_btn_back', 'button', 'rpg-btn px-3 py-2 text-[11px] whitespace-nowrap', {
                      label: 'Back Button',
                      text: 'Back',
                      onClickSignal: 'back_pressed',
                    }),
                  ],
                }),
              ],
            }),
            el('el_map_cards_grid', 'div', 'grid grid-cols-1 sm:grid-cols-2 gap-3', {
              label: 'Maps Grid',
              children: [
                el('el_map_card_1', 'button', 'rpg-btn rpg-btn-active flex flex-col gap-2 p-3 text-left', {
                  label: 'Default Map Card',
                  text: 'Olympus Single Lane · Built-in',
                  onClickSignal: 'map_selected',
                }),
                el('el_map_card_2', 'button', 'rpg-btn flex flex-col gap-2 p-3 text-left', {
                  label: 'Empty Map Card',
                  text: 'Blank Sandbox · Built-in',
                  onClickSignal: 'map_selected',
                }),
              ],
            }),
            el('el_map_footer', 'div', 'flex items-center justify-end gap-2 pt-2 border-t border-[#4d3c2b]', {
              label: 'Footer',
              children: [
                el('el_map_btn_continue', 'button', 'rpg-btn rpg-btn-gold px-5 py-2.5 text-[12px] whitespace-nowrap', {
                  label: 'Continue Button',
                  text: 'Continue to Heroes',
                  onClickSignal: 'continue_pressed',
                }),
              ],
            }),
          ],
        }),
      ];

    case 'choose_hero':
      return [
        el('el_hero_window', 'section', 'rpg-window w-[780px] max-w-full p-5 flex flex-col gap-4 mx-auto', {
          label: 'Choose Hero Window',
          children: [
            el('el_hero_header', 'header', 'flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#4d3c2b] pb-3', {
              label: 'Header',
              children: [
                el('el_hero_title', 'h1', 'font-rpg-title text-[20px] text-[#fff5db] m-0', {
                  label: 'Screen Title',
                  text: 'CHOOSE YOUR CHAMPION',
                }),
                el('el_hero_map_label', 'span', 'text-[10px] text-[#e4ba67]', {
                  label: 'Active Map Label',
                  text: 'Map: Olympus Arena',
                }),
              ],
            }),
            el('el_hero_controls', 'div', 'flex flex-wrap items-center justify-between gap-2', {
              label: 'Controls Row',
              children: [
                el('el_hero_diff_row', 'div', 'flex items-center gap-1.5', {
                  label: 'Difficulty Row',
                  children: [
                    el('el_hero_diff_acolyte', 'button', 'rpg-btn px-2.5 py-1.5 text-[11px]', {
                      text: 'Acolyte',
                      onClickSignal: 'difficulty_changed',
                    }),
                    el('el_hero_diff_champion', 'button', 'rpg-btn rpg-btn-active px-2.5 py-1.5 text-[11px]', {
                      text: 'Champion',
                      onClickSignal: 'difficulty_changed',
                    }),
                    el('el_hero_diff_titan', 'button', 'rpg-btn px-2.5 py-1.5 text-[11px]', {
                      text: 'Titan',
                      onClickSignal: 'difficulty_changed',
                    }),
                  ],
                }),
                el('el_hero_nav_row', 'div', 'flex items-center gap-2', {
                  label: 'Nav Actions',
                  children: [
                    el('el_hero_btn_back', 'button', 'rpg-btn px-3 py-1.5 text-[11px]', {
                      text: 'Back',
                      onClickSignal: 'back_pressed',
                    }),
                    el('el_hero_btn_start', 'button', 'rpg-btn rpg-btn-gold px-5 py-1.5 text-[12px]', {
                      text: 'Start Match',
                      onClickSignal: 'start_match_pressed',
                    }),
                  ],
                }),
              ],
            }),
            el('el_hero_cards', 'div', 'grid grid-cols-2 gap-2.5', {
              label: 'Hero Roster',
              children: [
                el('el_hero_card_heracles', 'button', 'rpg-btn rpg-btn-active p-3 text-left flex items-center gap-2', {
                  text: 'Heracles · Strength Fighter',
                  spriteKey: 'portrait_heracles',
                  onClickSignal: 'hero_selected',
                }),
                el('el_hero_card_artemis', 'button', 'rpg-btn p-3 text-left flex items-center gap-2', {
                  text: 'Artemis · Precision Archer',
                  spriteKey: 'portrait_artemis',
                  onClickSignal: 'hero_selected',
                }),
                el('el_hero_card_hades', 'button', 'rpg-btn p-3 text-left flex items-center gap-2', {
                  text: 'Hades · Underworld Mage',
                  spriteKey: 'portrait_hades',
                  onClickSignal: 'hero_selected',
                }),
                el('el_hero_card_dionysus', 'button', 'rpg-btn p-3 text-left flex items-center gap-2', {
                  text: 'Dionysus · Arcane Trickster',
                  spriteKey: 'portrait_dionysus',
                  onClickSignal: 'hero_selected',
                }),
              ],
            }),
          ],
        }),
      ];

    case 'load_menu':
      return [
        el('el_load_window', 'section', 'rpg-window w-[720px] max-w-full p-5 flex flex-col gap-4 mx-auto', {
          label: 'Load Game Window',
          children: [
            el('el_load_header', 'header', 'flex items-center justify-between gap-3 border-b-2 border-[#4d3c2b] pb-3', {
              label: 'Header',
              children: [
                el('el_load_title', 'h1', 'font-rpg-title text-[20px] text-[#fff5db] m-0', {
                  text: 'LOAD SAVED MATCH',
                }),
                el('el_load_header_btns', 'div', 'flex items-center gap-2', {
                  children: [
                    el('el_load_btn_import', 'button', 'rpg-btn px-3 py-1.5 text-[11px]', {
                      text: 'Import JSON',
                    }),
                    el('el_load_btn_back', 'button', 'rpg-btn px-3 py-1.5 text-[11px]', {
                      text: 'Back',
                      onClickSignal: 'back_pressed',
                    }),
                  ],
                }),
              ],
            }),
            el('el_load_list', 'div', 'rpg-well p-3 flex flex-col gap-2', {
              label: 'Saved Matches List',
              children: [
                el('el_load_row_sample', 'button', 'rpg-btn w-full p-2.5 flex items-center justify-between text-left', {
                  text: 'Save #1 · Heracles · 04:12',
                  onClickSignal: 'load_save_pressed',
                }),
              ],
            }),
          ],
        }),
      ];

    case 'in_game':
      return [
        el('el_hud_root', 'div', 'w-full h-full flex flex-col justify-between gap-6 p-2', {
          label: 'HUD Overlay Container',
          children: [
            el('el_hud_top_row', 'div', 'flex items-start justify-between gap-3 w-full', {
              label: 'Top HUD Row',
              children: [
                el('el_hud_status_box', 'div', 'rpg-window p-2.5 w-[270px] flex flex-col gap-1.5', {
                  label: 'Hero Status Box',
                  children: [
                    el('el_hud_clock', 'span', 'font-rpg-num text-[10px] text-[#fae39c] font-bold', {
                      text: '02:45 · Lv 6 · 850g',
                    }),
                    el('el_hud_hp_bar', 'div', 'rpg-bar-track px-2 py-0.5 text-[10px] text-[#f5ebd1] bg-[#7f1d1d]', {
                      text: 'HP 680 / 720',
                    }),
                    el('el_hud_mp_bar', 'div', 'rpg-bar-track px-2 py-0.5 text-[10px] text-[#f5ebd1] bg-[#1e3a8a]', {
                      text: 'MP 310 / 360',
                    }),
                  ],
                }),
                el('el_hud_minimap_box', 'div', 'rpg-window p-2 flex flex-col items-center gap-1.5', {
                  label: 'Minimap Corner',
                  children: [
                    el('el_hud_minimap_canvas', 'div', 'w-[136px] h-[90px] bg-[#2f5729] border border-[#4d3c2b] flex items-center justify-center text-[9px] text-[#d4c3a2]', {
                      text: 'Minimap Viewport',
                    }),
                    el('el_hud_fps', 'span', 'font-rpg-num text-[9px] text-[#fde08a]', {
                      text: '30 FPS',
                    }),
                  ],
                }),
              ],
            }),
            el('el_hud_bottom_row', 'div', 'flex items-end justify-between gap-3 w-full', {
              label: 'Bottom Action Bar',
              children: [
                el('el_hud_skills_box', 'div', 'rpg-window p-2 flex items-center gap-1.5', {
                  label: 'Skills Row',
                  children: [
                    el('el_hud_skill_q', 'button', 'rpg-btn px-2.5 py-2 text-[10px]', { text: 'Q' }),
                    el('el_hud_skill_w', 'button', 'rpg-btn px-2.5 py-2 text-[10px]', { text: 'W' }),
                    el('el_hud_skill_e', 'button', 'rpg-btn px-2.5 py-2 text-[10px]', { text: 'E' }),
                    el('el_hud_skill_r', 'button', 'rpg-btn rpg-btn-gold px-2.5 py-2 text-[10px]', { text: 'R' }),
                  ],
                }),
                el('el_hud_utility_box', 'div', 'rpg-window p-2 flex items-center gap-1.5', {
                  label: 'Utility Buttons',
                  children: [
                    el('el_hud_btn_shop', 'button', 'rpg-btn px-2.5 py-1.5 text-[10px]', {
                      text: 'Shop',
                      onClickSignal: 'shop_toggled',
                    }),
                    el('el_hud_btn_options', 'button', 'rpg-btn px-2.5 py-1.5 text-[10px]', {
                      text: 'Options',
                      onClickSignal: 'options_pressed',
                    }),
                    el('el_hud_btn_pause', 'button', 'rpg-btn px-2.5 py-1.5 text-[10px]', {
                      text: 'Pause',
                      onClickSignal: 'pause_pressed',
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ];

    case 'shop_drawer':
      return [
        el('el_shop_window', 'section', 'rpg-window w-[360px] max-w-full p-3.5 flex flex-col gap-3 mx-auto', {
          label: 'Olympian Forge Drawer',
          children: [
            el('el_shop_header', 'header', 'flex items-center justify-between border-b-2 border-[#4c3d32] pb-2', {
              children: [
                el('el_shop_title', 'h2', 'text-[13px] text-[#ffe9b3] font-bold m-0', {
                  text: 'Olympian Forge',
                }),
                el('el_shop_btn_close', 'button', 'rpg-btn px-2 py-0.5 text-[10px]', {
                  text: 'Close',
                  onClickSignal: 'close_pressed',
                }),
              ],
            }),
            el('el_shop_items', 'div', 'flex flex-col gap-1.5', {
              children: [
                el('el_shop_item_1', 'button', 'rpg-btn w-full p-2 flex items-center justify-between text-left', {
                  text: 'Blade of Zeus · +25 AD (450g)',
                  onClickSignal: 'item_bought',
                }),
                el('el_shop_item_2', 'button', 'rpg-btn w-full p-2 flex items-center justify-between text-left', {
                  text: 'Hermes Greaves · +35 Spd (350g)',
                  onClickSignal: 'item_bought',
                }),
              ],
            }),
          ],
        }),
      ];

    case 'buyback_banner':
      return [
        el('el_buyback_box', 'section', 'rpg-window px-5 py-3 text-center flex flex-col items-center gap-2 min-w-[240px] mx-auto', {
          label: 'Buyback Banner',
          children: [
            el('el_buyback_title', 'h2', 'font-rpg-title text-[13px] text-[#fca5a5] m-0', {
              text: 'FALLEN IN BATTLE',
            }),
            el('el_buyback_timer', 'p', 'font-rpg-num text-[12px] text-[#f3ead3] m-0', {
              text: 'Respawning in 12s',
            }),
            el('el_buyback_btn', 'button', 'rpg-btn rpg-btn-gold px-4 py-1.5 text-[11px] font-rpg-num', {
              text: 'Buyback (135g)',
              onClickSignal: 'buyback_pressed',
            }),
          ],
        }),
      ];

    case 'pause_modal':
      return [
        el('el_pause_window', 'section', 'rpg-window w-[340px] max-w-full p-5 flex flex-col items-center gap-3 text-center mx-auto', {
          label: 'Pause Modal',
          children: [
            el('el_pause_title', 'h2', 'font-rpg-title text-[18px] text-[#fff5db] m-0', {
              text: 'MATCH PAUSED',
            }),
            el('el_pause_btn_resume', 'button', 'rpg-btn rpg-btn-gold w-full py-2 text-[12px]', {
              text: 'Resume Match',
              onClickSignal: 'resume_pressed',
            }),
            el('el_pause_btn_restart', 'button', 'rpg-btn w-full py-2 text-[11px]', {
              text: 'Restart Match',
              onClickSignal: 'restart_pressed',
            }),
            el('el_pause_btn_save', 'button', 'rpg-btn w-full py-2 text-[11px]', {
              text: 'Save Match',
              onClickSignal: 'save_pressed',
            }),
            el('el_pause_btn_options', 'button', 'rpg-btn w-full py-2 text-[11px]', {
              text: 'Options',
              onClickSignal: 'options_pressed',
            }),
            el('el_pause_btn_menu', 'button', 'rpg-btn w-full py-2 text-[11px]', {
              text: 'Main Menu',
              onClickSignal: 'main_menu_pressed',
            }),
          ],
        }),
      ];

    case 'game_over_modal':
      return [
        el('el_gameover_window', 'section', 'rpg-window w-[360px] max-w-full p-5 flex flex-col items-center gap-3 text-center mx-auto', {
          label: 'Game Over Modal',
          children: [
            el('el_gameover_title', 'h2', 'font-rpg-title text-[20px] text-[#fde08a] m-0', {
              text: 'VICTORY',
            }),
            el('el_gameover_reason', 'p', 'text-[11px] text-[#d4c3a2] m-0', {
              text: 'Enemy Ancient Fortress Destroyed!',
            }),
            el('el_gameover_btn_again', 'button', 'rpg-btn rpg-btn-gold w-full py-2.5 text-[12px]', {
              text: 'Play Again',
              onClickSignal: 'play_again_pressed',
            }),
            el('el_gameover_btn_hero', 'button', 'rpg-btn w-full py-2 text-[11px]', {
              text: 'Change Hero',
              onClickSignal: 'change_hero_pressed',
            }),
            el('el_gameover_btn_menu', 'button', 'rpg-btn w-full py-2 text-[11px]', {
              text: 'Main Menu',
              onClickSignal: 'main_menu_pressed',
            }),
          ],
        }),
      ];

    case 'options_modal':
      return [
        el('el_options_window', 'section', 'rpg-window w-[680px] max-w-full p-5 flex flex-col gap-3.5 mx-auto', {
          label: 'Options Modal',
          children: [
            el('el_options_header', 'header', 'flex items-center justify-between border-b-2 border-[#4d3c2b] pb-3', {
              children: [
                el('el_options_title', 'h2', 'font-rpg-title text-[18px] text-[#fff5db] m-0', {
                  text: 'OPTIONS',
                }),
                el('el_options_btn_done', 'button', 'rpg-btn rpg-btn-gold px-4 py-2 text-[11px]', {
                  text: 'Done',
                  onClickSignal: 'close_pressed',
                }),
              ],
            }),
            el('el_options_audio_well', 'div', 'rpg-well p-3 flex flex-col gap-2', {
              label: 'Audio Section',
              children: [
                el('el_options_audio_lbl', 'span', 'text-[11px] font-bold text-[#e4ba67]', {
                  text: 'Sound & Volume',
                }),
                el('el_options_master_input', 'input', 'rpg-slider', {
                  text: '85',
                }),
                el('el_options_music_input', 'input', 'rpg-slider', {
                  text: '65',
                }),
              ],
            }),
          ],
        }),
      ];

    case 'gamepad_simulator':
      return [
        el('el_gp_window', 'section', 'rpg-window w-[320px] max-w-full p-3 flex flex-col gap-2 mx-auto', {
          label: 'Gamepad Simulator',
          children: [
            el('el_gp_header', 'header', 'flex items-center justify-between border-b border-[#4d3c2b] pb-1.5', {
              children: [
                el('el_gp_title', 'span', 'text-[11px] text-[#ffe9b3] font-bold', {
                  text: 'VIRTUAL GAMEPAD',
                }),
                el('el_gp_btn_close', 'button', 'rpg-btn px-2 py-0.5 text-[9px]', {
                  text: 'Disable',
                  onClickSignal: 'simulator_disabled',
                }),
              ],
            }),
            el('el_gp_buttons', 'div', 'grid grid-cols-4 gap-1.5 pt-1', {
              children: [
                el('el_gp_a', 'button', 'rpg-btn py-2 text-[10px] text-[#86efac]', { text: 'A', onClickSignal: 'button_pressed' }),
                el('el_gp_b', 'button', 'rpg-btn py-2 text-[10px] text-[#fca5a5]', { text: 'B', onClickSignal: 'button_pressed' }),
                el('el_gp_x', 'button', 'rpg-btn py-2 text-[10px] text-[#7dd3fc]', { text: 'X', onClickSignal: 'button_pressed' }),
                el('el_gp_y', 'button', 'rpg-btn py-2 text-[10px] text-[#fde08a]', { text: 'Y', onClickSignal: 'button_pressed' }),
              ],
            }),
          ],
        }),
      ];

    case 'map_editor':
      return [
        el('el_editor_shell', 'section', 'rpg-window w-full max-w-[780px] p-3 flex flex-col gap-2.5 mx-auto', {
          label: 'Map Editor Shell',
          children: [
            el('el_editor_header', 'header', 'flex flex-wrap items-center justify-between gap-2 border-b border-[#4d3c2b] pb-2', {
              children: [
                el('el_editor_title', 'h2', 'font-rpg-title text-[16px] text-[#fff5db] m-0', {
                  text: 'MAP EDITOR',
                }),
                el('el_editor_actions', 'div', 'flex items-center gap-1.5', {
                  children: [
                    el('el_editor_btn_open', 'button', 'rpg-btn px-2.5 py-1 text-[10px]', {
                      text: 'Open',
                      onClickSignal: 'open_map_pressed',
                    }),
                    el('el_editor_btn_save', 'button', 'rpg-btn px-2.5 py-1 text-[10px]', {
                      text: 'Save',
                      onClickSignal: 'save_map_pressed',
                    }),
                    el('el_editor_btn_test', 'button', 'rpg-btn rpg-btn-gold px-3 py-1 text-[10px]', {
                      text: 'Play Test',
                      onClickSignal: 'test_map_pressed',
                    }),
                    el('el_editor_btn_back', 'button', 'rpg-btn px-2.5 py-1 text-[10px]', {
                      text: 'Back',
                      onClickSignal: 'back_pressed',
                    }),
                  ],
                }),
              ],
            }),
            el('el_editor_body', 'div', 'rpg-well p-4 text-center text-[11px] text-[#c7baaa]', {
              text: '10-Mode Map & Content Creation Workspace',
            }),
          ],
        }),
      ];

    default:
      return [
        el(`${screen.id}_root`, 'section', 'rpg-window w-[480px] max-w-full p-5 flex flex-col gap-3 mx-auto', {
          label: `${screen.label} Container`,
          children: [
            el(`${screen.id}_header`, 'header', 'flex items-center justify-between gap-2 border-b border-[#4d3c2b] pb-2', {
              label: 'Header',
              children: [
                el(`${screen.id}_title`, 'h2', 'font-rpg-title text-[16px] text-[#fff5db] m-0', {
                  label: 'Title',
                  text: screen.label.toUpperCase(),
                }),
                el(`${screen.id}_close_btn`, 'button', 'rpg-btn px-2.5 py-1 text-[10px]', {
                  label: 'Close Button',
                  text: 'Close',
                  onClickSignal: screen.signals[screen.signals.length - 1] ?? screen.signals[0],
                }),
              ],
            }),
            el(`${screen.id}_desc`, 'p', 'text-[11px] text-[#d4c3a2] m-0', {
              label: 'Description',
              text: `${screen.componentName} (${screen.category})`,
            }),
            el(`${screen.id}_actions`, 'div', 'flex flex-wrap items-center gap-2 pt-1', {
              label: 'Primary Actions',
              children: [
                el(`${screen.id}_primary_btn`, 'button', 'rpg-btn rpg-btn-gold px-4 py-2 text-[11px]', {
                  label: 'Primary Action',
                  text: 'Confirm',
                  onClickSignal: screen.signals[0],
                }),
              ],
            }),
          ],
        }),
      ];
  }
}

export function getEffectiveScreenDomElements(screen: UiScreenNodeDef): UiDomElementDef[] {
  if (screen.elements && screen.elements.length > 0) {
    return cloneDomElements(screen.elements) ?? [];
  }
  return createDefaultScreenDomElements(screen);
}
