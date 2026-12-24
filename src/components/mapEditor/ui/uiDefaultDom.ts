import type { MapControlBindings, MapData } from '../../../game/constants/types';
import {
  formatGamepadButton,
  formatKeyLabel,
  normalizeControlBindings,
} from '../../../game/keybindings';
import {
  cloneDomElements,
  UiDomElementDef,
  UiScreenNodeDef,
} from '../../../game/uiFlow';

export interface MapHudBoxDef {
  id: string;
  label: string;
  region:
    | 'top-left'
    | 'top-right'
    | 'bottom-left'
    | 'bottom-right'
    | 'top-center'
    | 'bottom-center';
  lines?: string[];
  buttons?: string[];
}

export interface MapHudContext {
  mapId?: string;
  mapName?: string;
  modeTitle?: string;
  statusText?: string;
  layout: 'hero' | 'command' | 'minimal';
  minimalHud: boolean;
  hideMinimap: boolean;
  hideBottomHud: boolean;
  backdropColor?: string;
  resourceLabels?: {
    gold?: string;
    second?: string;
    third?: string;
  };
  topActions?: string[];
  customBoxes?: MapHudBoxDef[];
}

function isValidHudBoxDef(raw: unknown): raw is MapHudBoxDef {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  const validRegions = new Set([
    'top-left',
    'top-right',
    'bottom-left',
    'bottom-right',
    'top-center',
    'bottom-center',
  ]);
  return (
    typeof obj.id === 'string' &&
    typeof obj.label === 'string' &&
    typeof obj.region === 'string' &&
    validRegions.has(obj.region)
  );
}

export function resolveMapHudContext(
  mapData?: MapData | null,
  inGameScreen?: UiScreenNodeDef | null
): MapHudContext {
  const params = inGameScreen?.params ?? {};
  const dataObj = (mapData?.data ?? {}) as Record<string, unknown>;
  const screenIds = new Set(
    (mapData?.uiFlow?.screens ?? []).map((s) => s.id)
  );

  const explicitLayout = params.hudLayout;
  const explicitMinimal = params.minimalHud === true;
  const minimapDisabledByParam =
    params.hideMinimap === true || params.minimapInteractive === false;

  const hasHeroFlow = screenIds.has('choose_hero') || screenIds.has('shop_drawer');
  const hasCommandFlow =
    screenIds.has('choose_faction') || screenIds.has('choose_stage');

  const coreBuildings = mapData?.buildings;
  const allMobaBuildingsDeleted = Boolean(
    coreBuildings &&
      coreBuildings.fountains?.blue?.deleted &&
      coreBuildings.fountains?.red?.deleted &&
      coreBuildings.forges?.blue?.deleted &&
      coreBuildings.forges?.red?.deleted &&
      coreBuildings.towers?.blue?.deleted &&
      coreBuildings.towers?.red?.deleted
  );

  let layout: MapHudContext['layout'] = 'hero';
  if (
    explicitLayout === 'minimal' ||
    explicitLayout === 'command' ||
    explicitLayout === 'hero'
  ) {
    layout = explicitLayout;
  } else if (explicitMinimal || minimapDisabledByParam) {
    layout = 'minimal';
  } else if (hasCommandFlow || (allMobaBuildingsDeleted && !hasHeroFlow)) {
    layout = 'command';
  } else {
    layout = 'hero';
  }

  const minimalHud =
    params.minimalHud !== undefined
      ? Boolean(params.minimalHud)
      : layout === 'minimal';
  const hideMinimap =
    params.hideMinimap !== undefined
      ? Boolean(params.hideMinimap)
      : minimapDisabledByParam;
  const hideBottomHud =
    params.hideBottomHud !== undefined
      ? Boolean(params.hideBottomHud)
      : layout === 'minimal';

  const backdropColor =
    typeof params.backdropColor === 'string' && params.backdropColor.trim()
      ? params.backdropColor.trim()
      : typeof dataObj.backdropColor === 'string' && dataObj.backdropColor.trim()
        ? dataObj.backdropColor.trim()
        : undefined;

  const modeTitle =
    typeof params.modeTitle === 'string' && params.modeTitle.trim()
      ? params.modeTitle.trim()
      : mapData?.name;

  const statusText =
    typeof params.statusText === 'string' && params.statusText.trim()
      ? params.statusText.trim()
      : undefined;

  const topActions =
    typeof params.topActions === 'string' && params.topActions.trim()
      ? params.topActions
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : undefined;

  const resourceLabels =
    params.resourceGoldLabel || params.resourceSecondLabel || params.resourceThirdLabel
      ? {
          gold:
            typeof params.resourceGoldLabel === 'string'
              ? params.resourceGoldLabel
              : undefined,
          second:
            typeof params.resourceSecondLabel === 'string'
              ? params.resourceSecondLabel
              : undefined,
          third:
            typeof params.resourceThirdLabel === 'string'
              ? params.resourceThirdLabel
              : undefined,
        }
      : undefined;

  const rawBoxes = Array.isArray(dataObj.hudBoxes) ? dataObj.hudBoxes : [];
  const customBoxes = rawBoxes.filter(isValidHudBoxDef).map((box) => ({
    id: box.id,
    label: box.label,
    region: box.region,
    ...(Array.isArray(box.lines)
      ? { lines: box.lines.filter((l): l is string => typeof l === 'string') }
      : {}),
    ...(Array.isArray(box.buttons)
      ? { buttons: box.buttons.filter((b): b is string => typeof b === 'string') }
      : {}),
  }));

  return {
    mapId: mapData?.id,
    mapName: mapData?.name,
    modeTitle,
    statusText,
    layout,
    minimalHud,
    hideMinimap,
    hideBottomHud,
    backdropColor,
    resourceLabels,
    topActions,
    ...(customBoxes.length > 0 ? { customBoxes } : {}),
  };
}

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

function buildCustomHudBoxNodes(boxes: MapHudBoxDef[]): UiDomElementDef[] {
  const regions: Record<MapHudBoxDef['region'], MapHudBoxDef[]> = {
    'top-left': [],
    'top-center': [],
    'top-right': [],
    'bottom-left': [],
    'bottom-center': [],
    'bottom-right': [],
  };
  for (const box of boxes) {
    regions[box.region].push(box);
  }
  const regionClassMap: Record<MapHudBoxDef['region'], string> = {
    'top-left': 'absolute top-2.5 left-2.5 flex flex-col gap-2 pointer-events-auto',
    'top-center': 'absolute top-12 left-1/2 -translate-x-1/2 flex items-center gap-2 pointer-events-auto',
    'top-right': 'absolute top-2.5 right-2.5 flex flex-col gap-2 items-end pointer-events-auto',
    'bottom-left': 'absolute bottom-2.5 left-2.5 flex flex-col gap-2 pointer-events-auto',
    'bottom-center': 'absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-2 pointer-events-auto',
    'bottom-right': 'absolute bottom-2.5 right-2.5 flex flex-col gap-2 items-end pointer-events-auto',
  };

  const out: UiDomElementDef[] = [];
  for (const [region, list] of Object.entries(regions) as Array<
    [MapHudBoxDef['region'], MapHudBoxDef[]]
  >) {
    if (list.length === 0) continue;
    out.push(
      el(`el_hud_region_${region.replace('-', '_')}`, 'div', regionClassMap[region], {
        label: `HUD Region (${region})`,
        children: list.map((box) => {
          const children: UiDomElementDef[] = [
            el(`${box.id}_title`, 'span', 'font-rpg-title text-[9.5px] tracking-wider text-[#ffe9b3]', {
              text: box.label,
            }),
          ];
          if (box.lines && box.lines.length > 0) {
            children.push(
              el(`${box.id}_lines`, 'div', 'flex flex-col gap-0.5 text-[9.5px] font-rpg-num text-[#e6dccb]', {
                children: box.lines.map((line, i) =>
                  el(`${box.id}_line_${i}`, 'span', 'leading-tight', { text: line })
                ),
              })
            );
          }
          if (box.buttons && box.buttons.length > 0) {
            children.push(
              el(`${box.id}_btns`, 'div', 'flex flex-wrap gap-1 pt-0.5', {
                children: box.buttons.map((btnLabel, i) =>
                  el(`${box.id}_btn_${i}`, 'button', 'rpg-btn px-2 py-1 text-[9px] whitespace-nowrap', {
                    text: btnLabel,
                  })
                ),
              })
            );
          }
          return el(
            box.id,
            'section',
            'rpg-window min-w-[126px] max-w-[200px] px-2.5 py-2 flex flex-col gap-1',
            {
              label: `${box.label} Box`,
              children,
            }
          );
        }),
      })
    );
  }
  return out;
}

function createCommandHudDomElements(ctx: MapHudContext): UiDomElementDef[] {
  const goldLbl = ctx.resourceLabels?.gold || 'Gold';
  const secondLbl = ctx.resourceLabels?.second || 'Lumber';
  const thirdLbl = ctx.resourceLabels?.third || 'Supply';
  const topActions = ctx.topActions ?? ['Action'];

  const topChildren: UiDomElementDef[] = [
    el('el_hud_cmd_top_left', 'div', 'rpg-window pointer-events-auto absolute top-2 left-2 max-w-[calc(100%-176px)] px-2.5 py-1.5 flex flex-wrap items-center gap-2', {
      label: 'Resource & Action Bar (Top-Left)',
      children: [
        el('el_hud_btn_pause', 'button', 'rpg-btn inline-flex items-center gap-1 px-2 py-1 text-[10px] whitespace-nowrap shrink-0', {
          label: 'Pause Button',
          text: 'Pause',
          spriteKey: 'ui_icon_pause',
          onClickSignal: 'pause_pressed',
        }),
        el('el_hud_cmd_title', 'span', 'font-rpg-title text-[10.5px] text-[#ffe9b3] whitespace-nowrap', {
          text: ctx.modeTitle || ctx.mapName || 'Command HUD',
        }),
        el('el_hud_cmd_resources', 'div', 'flex items-center gap-1.5 text-[10px] font-rpg-num', {
          label: 'Resources',
          children: [
            el('el_hud_res_gold', 'span', 'rpg-well px-2 py-0.5 text-[#fde08a] whitespace-nowrap', {
              text: `${goldLbl} 240`,
            }),
            el('el_hud_res_second', 'span', 'rpg-well px-2 py-0.5 text-[#86efac] whitespace-nowrap', {
              text: `${secondLbl} 20`,
            }),
            el('el_hud_res_third', 'span', 'rpg-well px-2 py-0.5 text-[#f5ebd1] whitespace-nowrap', {
              text: `${thirdLbl} 1/5`,
            }),
          ],
        }),
        el('el_hud_top_actions', 'div', 'flex items-center gap-1 shrink-0', {
          label: 'Top Actions',
          children: topActions.map((act, i) =>
            el(`el_hud_top_action_${i}`, 'button', 'rpg-btn px-2 py-1 text-[9.5px] whitespace-nowrap shrink-0', {
              text: act,
            })
          ),
        }),
      ],
    }),
  ];

  if (!ctx.hideMinimap) {
    topChildren.push(
      el('el_hud_minimap_wrap', 'div', 'hud-minimap-wrapper pointer-events-auto absolute top-2 right-2 flex flex-col items-center', {
        label: 'Minimap Corner (Top-Right)',
        children: [
          el('el_hud_minimap_box', 'div', 'rpg-window hud-minimap-box h-[124px] p-1 flex items-center justify-center', {
            children: [
              el('el_hud_minimap_canvas', 'div', 'w-[136px] h-[100px] bg-[#2f5729] border border-[#4d3c2b] flex items-center justify-center text-[9px] text-[#d4c3a2]', {
                text: 'Minimap',
              }),
            ],
          }),
          el('el_hud_fps', 'span', 'hud-fps font-rpg-num text-[9px] text-[#fde08a] mt-0.5', {
            text: '60 FPS',
          }),
        ],
      })
    );
  }

  const rootChildren: UiDomElementDef[] = [
    el('el_hud_top_row', 'div', 'absolute top-0 left-0 right-0 z-10 pointer-events-none', {
      label: 'Top HUD Bar',
      children: topChildren,
    }),
  ];

  if (!ctx.hideBottomHud) {
    rootChildren.push(
      el('el_hud_bottom_row', 'div', 'absolute bottom-0 left-0 right-0 z-10 pointer-events-none', {
        label: 'Bottom HUD Bar',
        children: [
          el('el_hud_selection_box', 'div', 'rpg-window pointer-events-auto absolute bottom-2 left-2 w-[310px] max-w-[46%] px-2.5 py-2 flex flex-col gap-1.5', {
            label: 'Selection & Control Groups (Bottom-Left)',
            children: [
              el('el_hud_selection_header', 'div', 'flex items-center justify-between gap-2 border-b border-[#4d3c2b] pb-1', {
                children: [
                  el('el_hud_selection_title', 'span', 'font-rpg-title text-[10.5px] text-[#ffe9b3]', {
                    text: 'Selection Panel',
                  }),
                  el('el_hud_selection_groups', 'span', 'font-rpg-num text-[9px] text-[#c7baaa]', {
                    text: '[1] [2] [3]',
                  }),
                ],
              }),
              el('el_hud_selection_stats', 'div', 'rpg-well px-2 py-1.5 text-[9.5px] text-[#e6dccb]', {
                text: 'Selected unit/structure stats & queue',
              }),
            ],
          }),
          el('el_hud_command_card', 'div', 'rpg-window pointer-events-auto absolute bottom-2 right-2 px-2 py-2 flex flex-col gap-1', {
            label: 'Command Card (Bottom-Right)',
            children: [
              el('el_hud_command_grid', 'div', 'grid grid-cols-3 gap-1', {
                children: [
                  el('el_hud_cmd_slot_0', 'button', 'rpg-btn w-[46px] h-[40px] text-[8.5px]', { text: 'Cmd 1' }),
                  el('el_hud_cmd_slot_1', 'button', 'rpg-btn w-[46px] h-[40px] text-[8.5px]', { text: 'Cmd 2' }),
                  el('el_hud_cmd_slot_2', 'button', 'rpg-btn w-[46px] h-[40px] text-[8.5px]', { text: 'Cmd 3' }),
                  el('el_hud_cmd_slot_3', 'button', 'rpg-btn w-[46px] h-[40px] text-[8.5px]', { text: 'Cmd 4' }),
                  el('el_hud_cmd_slot_4', 'button', 'rpg-btn w-[46px] h-[40px] text-[8.5px]', { text: 'Cmd 5' }),
                  el('el_hud_cmd_slot_5', 'button', 'rpg-btn w-[46px] h-[40px] text-[8.5px]', { text: 'Cmd 6' }),
                ],
              }),
            ],
          }),
        ],
      })
    );
  }

  if (ctx.customBoxes && ctx.customBoxes.length > 0) {
    rootChildren.push(...buildCustomHudBoxNodes(ctx.customBoxes));
  }

  return [
    el('el_hud_root', 'div', 'relative w-full h-full pointer-events-none', {
      label: 'HUD Root Overlay',
      children: rootChildren,
    }),
  ];
}

function createMinimalHudDomElements(ctx: MapHudContext): UiDomElementDef[] {
  const topBarChildren: UiDomElementDef[] = [
    el('el_hud_btn_pause', 'button', 'rpg-btn inline-flex items-center gap-1 px-2 py-1 text-[10px] whitespace-nowrap shrink-0', {
      label: 'Pause Button',
      text: 'Pause',
      spriteKey: 'ui_icon_pause',
      onClickSignal: 'pause_pressed',
    }),
    el('el_hud_min_title', 'span', 'font-rpg-title text-[10.5px] text-[#ffe9b3] whitespace-nowrap', {
      text: ctx.modeTitle || ctx.mapName || 'Game',
    }),
  ];

  if (ctx.statusText) {
    topBarChildren.push(
      el('el_hud_min_status', 'span', 'font-rpg-num text-[10px] text-[#e6dccb] px-1.5 border-l border-[#4d3c2b] whitespace-nowrap', {
        text: ctx.statusText,
      })
    );
  }

  if (ctx.topActions && ctx.topActions.length > 0) {
    topBarChildren.push(
      el('el_hud_top_actions', 'div', 'flex items-center gap-1 shrink-0 pl-1 border-l border-[#4d3c2b]', {
        label: 'Top Actions',
        children: ctx.topActions.map((act, i) =>
          el(`el_hud_top_action_${i}`, 'button', 'rpg-btn px-2 py-0.5 text-[9.5px] whitespace-nowrap shrink-0', {
            text: act,
          })
        ),
      })
    );
  }

  const rootChildren: UiDomElementDef[] = [
    el('el_hud_top_row', 'div', 'absolute top-2 left-1/2 -translate-x-1/2 z-10 pointer-events-none', {
      label: 'Top Minimal HUD Bar',
      children: [
        el('el_hud_min_bar', 'div', 'rpg-window pointer-events-auto px-2.5 py-1 flex items-center gap-2', {
          label: 'Minimal Status Bar',
          children: topBarChildren,
        }),
      ],
    }),
  ];

  if (!ctx.hideMinimap) {
    rootChildren.push(
      el('el_hud_minimap_wrap', 'div', 'hud-minimap-wrapper pointer-events-auto absolute top-2 right-2 flex flex-col items-center', {
        label: 'Minimap Corner (Top-Right)',
        children: [
          el('el_hud_minimap_box', 'div', 'rpg-window hud-minimap-box h-[124px] p-1 flex items-center justify-center', {
            children: [
              el('el_hud_minimap_canvas', 'div', 'w-[136px] h-[100px] bg-[#1e242c] border border-[#4d3c2b] flex items-center justify-center text-[9px] text-[#d4c3a2]', {
                text: 'Minimap',
              }),
            ],
          }),
        ],
      })
    );
  }

  if (ctx.customBoxes && ctx.customBoxes.length > 0) {
    rootChildren.push(...buildCustomHudBoxNodes(ctx.customBoxes));
  }

  return [
    el('el_hud_root', 'div', 'relative w-full h-full pointer-events-none', {
      label: 'HUD Root Overlay',
      children: rootChildren,
    }),
  ];
}

export function createDefaultScreenDomElements(
  screen: UiScreenNodeDef,
  controlBindings?: MapControlBindings,
  mapHudContext?: MapHudContext
): UiDomElementDef[] {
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
                    el('el_map_btn_load', 'button', 'rpg-btn px-3 py-2 text-[11px] whitespace-nowrap inline-flex items-center gap-1.5', {
                      label: 'Load Map Button',
                      text: 'Load',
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
                el('el_map_btn_continue', 'button', 'rpg-btn rpg-btn-gold px-6 py-2.5 text-[12px] disabled:opacity-50', {
                  label: 'Continue Button',
                  text: 'Load Map',
                  onClickSignal: 'map_load',
                }),
              ],
            }),
          ],
        }),
      ];

    case 'choose_hero':
      return [
        el('el_hero_backdrop', 'div', 'fixed inset-0 z-20 flex items-center justify-center bg-[#0c0910]/35 p-4 overflow-y-auto', {
          label: 'Hero Select Backdrop',
          children: [
            el('el_hero_window', 'section', 'rpg-window hero-select-window p-5 flex flex-col overflow-hidden', {
              label: 'Choose Hero Window',
              children: [
                el('el_hero_header', 'header', 'menu-sticky-header shrink-0 sticky top-0 z-10 border-b-2 border-[#4d3c2b] pb-3.5', {
                  label: 'Sticky Header',
                  children: [
                    el('el_hero_header_top', 'div', 'flex flex-wrap items-baseline justify-between gap-2', {
                      label: 'Title Row',
                      children: [
                        el('el_hero_title', 'h1', 'font-rpg-title text-[20px] sm:text-[22px] text-[#fff5db] m-0', {
                          label: 'Screen Title',
                          text: 'CHOOSE YOUR CHAMPION',
                        }),
                        el('el_hero_map_label', 'span', 'text-[10px] text-[#e4ba67] truncate max-w-full', {
                          label: 'Active Map Label',
                          text: 'Map: Olympus Arena',
                        }),
                      ],
                    }),
                    el('el_hero_controls', 'div', 'flex flex-wrap items-center justify-between gap-2.5 mt-3', {
                      label: 'Controls Row',
                      children: [
                        el('el_hero_diff_row', 'div', 'flex items-center gap-1.5 flex-wrap', {
                          label: 'Difficulty Row',
                          children: [
                            el('el_hero_diff_label', 'span', 'text-[10px] text-[#c7baaa] mr-0.5', {
                              text: 'AI:',
                            }),
                            el('el_hero_diff_acolyte', 'button', 'rpg-btn px-2.5 py-1.5 text-[11px] whitespace-nowrap shrink-0', {
                              text: 'Acolyte',
                              onClickSignal: 'difficulty_changed',
                            }),
                            el('el_hero_diff_champion', 'button', 'rpg-btn rpg-btn-active px-2.5 py-1.5 text-[11px] whitespace-nowrap shrink-0', {
                              text: 'Champion',
                              onClickSignal: 'difficulty_changed',
                            }),
                            el('el_hero_diff_titan', 'button', 'rpg-btn px-2.5 py-1.5 text-[11px] whitespace-nowrap shrink-0', {
                              text: 'Titan',
                              onClickSignal: 'difficulty_changed',
                            }),
                          ],
                        }),
                        el('el_hero_nav_row', 'div', 'flex items-center gap-2', {
                          label: 'Nav Actions',
                          children: [
                            el('el_hero_btn_fullscreen', 'button', 'hero-select-fullscreen-toggle rpg-btn px-3 py-2 text-[11px] whitespace-nowrap shrink-0', {
                              text: 'Fullscreen',
                            }),
                            el('el_hero_btn_back', 'button', 'rpg-btn px-3 py-2 text-[11px] whitespace-nowrap shrink-0', {
                              text: 'Back',
                              onClickSignal: 'back_pressed',
                            }),
                            el('el_hero_btn_start', 'button', 'rpg-btn rpg-btn-gold px-6 py-2.5 text-[12px] whitespace-nowrap shrink-0', {
                              text: 'Start Match',
                              onClickSignal: 'start_match_pressed',
                            }),
                          ],
                        }),
                      ],
                    }),
                  ],
                }),
                el('el_hero_body', 'div', 'flex-1 min-h-0 overflow-y-auto pt-4 pr-1', {
                  label: 'Scrollable Roster Body',
                  children: [
                    el('el_hero_map_summary', 'div', 'rpg-panel p-2.5 mb-3 flex items-center gap-3', {
                      label: 'Map Summary Card',
                      children: [
                        el('el_hero_map_thumb', 'img', 'rpg-well w-24 h-[72px] sm:w-32 sm:h-20 shrink-0 bg-[#4f7328] object-contain pixel-img p-1', {
                          label: 'Map Preview',
                          spriteKey: 'ui_icon_map',
                        }),
                        el('el_hero_map_meta', 'div', 'min-w-0 flex-1', {
                          children: [
                            el('el_hero_map_name', 'h2', 'text-[13px] text-[#ffe9b3] m-0 truncate', {
                              text: 'Olympus Single Lane',
                            }),
                            el('el_hero_map_desc', 'p', 'text-[10px] text-[#c7baaa] my-1', {
                              text: 'Classic 3v3 single-lane mythic arena.',
                            }),
                            el('el_hero_map_stats', 'div', 'font-rpg-num text-[9px] text-[#d6cab7] flex flex-wrap gap-x-3 gap-y-0.5', {
                              text: '68×50 Tiles · 2 Towers · 4 Camps',
                            }),
                          ],
                        }),
                      ],
                    }),
                    el('el_hero_quick_grid', 'div', 'grid grid-cols-4 gap-2 mb-3', {
                      label: 'Quick Hero Strip',
                      children: [
                        el('el_hero_quick_heracles', 'button', 'rpg-btn rpg-btn-active p-2 flex flex-col items-center gap-1.5 text-center', {
                          text: 'Heracles',
                          spriteKey: 'portrait_heracles',
                          onClickSignal: 'hero_selected',
                        }),
                        el('el_hero_quick_artemis', 'button', 'rpg-btn p-2 flex flex-col items-center gap-1.5 text-center', {
                          text: 'Artemis',
                          spriteKey: 'portrait_artemis',
                          onClickSignal: 'hero_selected',
                        }),
                        el('el_hero_quick_hades', 'button', 'rpg-btn p-2 flex flex-col items-center gap-1.5 text-center', {
                          text: 'Hades',
                          spriteKey: 'portrait_hades',
                          onClickSignal: 'hero_selected',
                        }),
                        el('el_hero_quick_dionysus', 'button', 'rpg-btn p-2 flex flex-col items-center gap-1.5 text-center', {
                          text: 'Dionysus',
                          spriteKey: 'portrait_dionysus',
                          onClickSignal: 'hero_selected',
                        }),
                      ],
                    }),
                    el('el_hero_cards', 'div', 'grid grid-cols-1 md:grid-cols-2 gap-3.5', {
                      label: 'Hero Detail Cards',
                      children: [
                        el('el_hero_card_heracles', 'div', 'rpg-btn hero-card rpg-btn-active p-3.5 text-left flex flex-col gap-3', {
                          label: 'Heracles Detail Card',
                          children: [
                            el('el_hero_card_heracles_head', 'div', 'flex items-center gap-3', {
                              children: [
                                el('el_hero_card_heracles_portrait_box', 'div', 'rpg-well w-[68px] h-[68px] flex items-center justify-center shrink-0', {
                                  children: [
                                    el('el_hero_card_heracles_img', 'img', 'pixel-img w-[56px] h-[56px] object-contain', {
                                      spriteKey: 'portrait_heracles',
                                    }),
                                  ],
                                }),
                                el('el_hero_card_heracles_info', 'div', 'min-w-0 flex-1', {
                                  children: [
                                    el('el_hero_card_heracles_name', 'div', 'text-[14px] text-[#fff4d4] font-bold', {
                                      text: 'HERACLES · STR',
                                    }),
                                    el('el_hero_card_heracles_role', 'div', 'text-[10px] text-[#e4ba67] mt-0.5', {
                                      text: 'Melee Vanguard',
                                    }),
                                    el('el_hero_card_heracles_stats', 'div', 'font-rpg-num text-[9px] text-[#d6cab7] mt-1.5', {
                                      text: 'HP 720  AD 64  ARM 8',
                                    }),
                                  ],
                                }),
                              ],
                            }),
                            el('el_hero_card_heracles_passive', 'div', 'rpg-well px-2.5 py-2 text-[9px] leading-snug text-[#f1e5c8]', {
                              text: 'Passive: Lionheart — Gains bonus armor and regeneration near enemies.',
                            }),
                          ],
                        }),
                        el('el_hero_card_artemis', 'div', 'rpg-btn hero-card p-3.5 text-left flex flex-col gap-3', {
                          label: 'Artemis Detail Card',
                          children: [
                            el('el_hero_card_artemis_head', 'div', 'flex items-center gap-3', {
                              children: [
                                el('el_hero_card_artemis_portrait_box', 'div', 'rpg-well w-[68px] h-[68px] flex items-center justify-center shrink-0', {
                                  children: [
                                    el('el_hero_card_artemis_img', 'img', 'pixel-img w-[56px] h-[56px] object-contain', {
                                      spriteKey: 'portrait_artemis',
                                    }),
                                  ],
                                }),
                                el('el_hero_card_artemis_info', 'div', 'min-w-0 flex-1', {
                                  children: [
                                    el('el_hero_card_artemis_name', 'div', 'text-[14px] text-[#fff4d4] font-bold', {
                                      text: 'ARTEMIS · AGI',
                                    }),
                                    el('el_hero_card_artemis_role', 'div', 'text-[10px] text-[#e4ba67] mt-0.5', {
                                      text: 'Precision Marksman',
                                    }),
                                    el('el_hero_card_artemis_stats', 'div', 'font-rpg-num text-[9px] text-[#d6cab7] mt-1.5', {
                                      text: 'HP 560  AD 62  ARM 4',
                                    }),
                                  ],
                                }),
                              ],
                            }),
                            el('el_hero_card_artemis_passive', 'div', 'rpg-well px-2.5 py-2 text-[9px] leading-snug text-[#f1e5c8]', {
                              text: 'Passive: Moonbow — Every third strike deals bonus critical damage.',
                            }),
                          ],
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ];

    case 'choose_faction':
      return [
        el('el_faction_backdrop', 'div', 'fixed inset-0 z-20 flex items-center justify-center bg-[#0c0910]/35 p-4 overflow-y-auto', {
          label: 'Faction Select Backdrop',
          children: [
            el('el_faction_window', 'section', 'rpg-window hero-select-window p-5 flex flex-col overflow-hidden', {
              label: 'Choose Faction Window',
              children: [
                el('el_faction_header', 'header', 'menu-sticky-header shrink-0 sticky top-0 z-10 border-b-2 border-[#4d3c2b] pb-3.5', {
                  label: 'Sticky Header',
                  children: [
                    el('el_faction_header_top', 'div', 'flex flex-wrap items-baseline justify-between gap-2', {
                      label: 'Title Row',
                      children: [
                        el('el_faction_title', 'h1', 'font-rpg-title text-[20px] sm:text-[22px] text-[#fff5db] m-0', {
                          label: 'Screen Title',
                          text: 'CHOOSE YOUR FACTION',
                        }),
                        el('el_faction_map_label', 'span', 'text-[10px] text-[#e4ba67] truncate max-w-full', {
                          label: 'Active Map Label',
                          text: 'Map: Crown & Crypt RTS',
                        }),
                      ],
                    }),
                    el('el_faction_controls', 'div', 'flex flex-wrap items-center justify-between gap-2.5 mt-3', {
                      label: 'Controls Row',
                      children: [
                        el('el_faction_diff_row', 'div', 'flex items-center gap-1.5 flex-wrap', {
                          label: 'Difficulty Row',
                          children: [
                            el('el_faction_diff_label', 'span', 'text-[10px] text-[#c7baaa] mr-0.5', {
                              text: 'AI:',
                            }),
                            el('el_faction_diff_acolyte', 'button', 'rpg-btn px-2.5 py-1.5 text-[11px] whitespace-nowrap shrink-0', {
                              text: 'Acolyte',
                              onClickSignal: 'difficulty_changed',
                            }),
                            el('el_faction_diff_champion', 'button', 'rpg-btn rpg-btn-active px-2.5 py-1.5 text-[11px] whitespace-nowrap shrink-0', {
                              text: 'Champion',
                              onClickSignal: 'difficulty_changed',
                            }),
                            el('el_faction_diff_titan', 'button', 'rpg-btn px-2.5 py-1.5 text-[11px] whitespace-nowrap shrink-0', {
                              text: 'Titan',
                              onClickSignal: 'difficulty_changed',
                            }),
                          ],
                        }),
                        el('el_faction_nav_row', 'div', 'flex items-center gap-2', {
                          label: 'Nav Actions',
                          children: [
                            el('el_faction_btn_fullscreen', 'button', 'hero-select-fullscreen-toggle rpg-btn px-3 py-2 text-[11px] whitespace-nowrap shrink-0', {
                              text: 'Fullscreen',
                            }),
                            el('el_faction_btn_back', 'button', 'rpg-btn px-3 py-2 text-[11px] whitespace-nowrap shrink-0', {
                              text: 'Back',
                              onClickSignal: 'back_pressed',
                            }),
                            el('el_faction_btn_start', 'button', 'rpg-btn rpg-btn-gold px-6 py-2.5 text-[12px] whitespace-nowrap shrink-0', {
                              text: 'Start Match',
                              onClickSignal: 'start_match_pressed',
                            }),
                          ],
                        }),
                      ],
                    }),
                  ],
                }),
                el('el_faction_body', 'div', 'flex-1 min-h-0 overflow-y-auto pt-4 pr-1', {
                  label: 'Scrollable Faction Body',
                  children: [
                    el('el_faction_map_summary', 'div', 'rpg-panel p-2.5 mb-3 flex items-center gap-3', {
                      label: 'Map Summary Card',
                      children: [
                        el('el_faction_map_thumb', 'img', 'rpg-well w-24 h-[72px] sm:w-32 sm:h-20 shrink-0 bg-[#4f7328] object-contain pixel-img p-1', {
                          label: 'Map Preview',
                          spriteKey: 'bld_castle_hall',
                        }),
                        el('el_faction_map_meta', 'div', 'min-w-0 flex-1', {
                          children: [
                            el('el_faction_map_name', 'h2', 'text-[13px] text-[#ffe9b3] m-0 truncate', {
                              text: 'Crown & Crypt RTS',
                            }),
                            el('el_faction_map_desc', 'p', 'text-[10px] text-[#c7baaa] my-1', {
                              text: 'Human City vs. Undead Necropolis RTS skirmish.',
                            }),
                          ],
                        }),
                      ],
                    }),
                    el('el_faction_quick_grid', 'div', 'grid grid-cols-2 gap-2 mb-3', {
                      label: 'Quick Faction Strip',
                      children: [
                        el('el_faction_quick_human', 'button', 'rpg-btn rpg-btn-active p-2 flex flex-col items-center gap-1.5 text-center', {
                          text: 'Human City',
                          spriteKey: 'bld_castle_hall',
                          onClickSignal: 'faction_selected',
                        }),
                        el('el_faction_quick_undead', 'button', 'rpg-btn p-2 flex flex-col items-center gap-1.5 text-center', {
                          text: 'Undead Necropolis',
                          spriteKey: 'bld_necro_hall',
                          onClickSignal: 'faction_selected',
                        }),
                      ],
                    }),
                    el('el_faction_cards', 'div', 'grid grid-cols-1 md:grid-cols-2 gap-4', {
                      label: 'Faction Detail Cards',
                      children: [
                        el('el_faction_card_human', 'div', 'hero-card selected p-3.5 text-left flex flex-col gap-3', {
                          label: 'Human City Card',
                          children: [
                            el('el_faction_card_human_name', 'div', 'text-[16px] text-[#ffe9b3] font-bold', {
                              text: 'Human City',
                            }),
                            el('el_faction_card_human_desc', 'div', 'rpg-well px-2.5 py-2 text-[11px] leading-snug text-[#d6cab7]', {
                              text: 'Disciplined kingdom of Pikemen, Marksmen, and Crusader Knights.',
                            }),
                          ],
                        }),
                        el('el_faction_card_undead', 'div', 'hero-card p-3.5 text-left flex flex-col gap-3', {
                          label: 'Undead Necropolis Card',
                          children: [
                            el('el_faction_card_undead_name', 'div', 'text-[16px] text-[#ffe9b3] font-bold', {
                              text: 'Undead Necropolis',
                            }),
                            el('el_faction_card_undead_desc', 'div', 'rpg-well px-2.5 py-2 text-[11px] leading-snug text-[#d6cab7]', {
                              text: 'Relentless legion of Skeleton Warriors, Bone Liches, and Dread Knights.',
                            }),
                          ],
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ];

    case 'choose_chess_mode':
      return [
        el('el_chess_backdrop', 'div', 'fixed inset-0 z-20 flex items-center justify-center bg-[#140c07]/75 p-4', {
          label: 'Chess Setup Backdrop',
          children: [
            el('el_chess_window', 'section', 'w-full max-w-[740px] rounded-lg border-2 border-[#b8893c] bg-[#2a1a11] p-6 flex flex-col gap-5', {
              label: 'Chess Setup Window',
              children: [
                el('el_chess_header', 'header', 'flex items-start justify-between gap-3 border-b border-[#6e4c2e] pb-3', {
                  children: [
                    el('el_chess_title', 'h1', 'font-rpg-title text-[24px] text-[#f5e7cb] m-0', {
                      label: 'Screen Title',
                      text: 'Carved Oak Chess',
                    }),
                    el('el_chess_btn_back', 'button', 'rpg-btn px-3.5 py-2 text-[12px] whitespace-nowrap shrink-0', {
                      label: 'Back Button',
                      text: 'Back',
                      onClickSignal: 'back_pressed',
                    }),
                  ],
                }),
                el('el_chess_start', 'button', 'rpg-btn rpg-btn-gold w-full py-3 text-[13px] whitespace-nowrap', {
                  label: 'Start Match Button',
                  text: 'Start Match',
                  onClickSignal: 'start_match_pressed',
                }),
              ],
            }),
          ],
        }),
      ];

    case 'choose_map_mode':
      return [
        el('el_mapmode_backdrop', 'div', 'fixed inset-0 z-20 flex items-center justify-center bg-[#101319]/80 p-4', {
          label: 'Map Setup Backdrop',
          children: [
            el('el_mapmode_window', 'section', 'w-full max-w-[520px] rounded-lg border-2 border-[#58606e] bg-[#1b2028] p-6 flex flex-col gap-4', {
              label: 'Map Setup Window',
              children: [
                el('el_mapmode_header', 'header', 'flex items-center justify-between gap-3 border-b border-[#343b46] pb-3', {
                  children: [
                    el('el_mapmode_title', 'h1', 'font-rpg-title text-[22px] text-[#f0ece1] m-0', {
                      label: 'Screen Title',
                      text: 'Map Setup',
                    }),
                    el('el_mapmode_actions', 'div', 'flex items-center gap-2', {
                      children: [
                        el('el_mapmode_btn_back', 'button', 'rpg-btn px-3 py-2 text-[12px] whitespace-nowrap shrink-0', {
                          label: 'Back Button',
                          text: 'Back',
                          onClickSignal: 'back_pressed',
                        }),
                        el('el_mapmode_btn_start', 'button', 'rpg-btn rpg-btn-gold px-4 py-2 text-[12px] whitespace-nowrap shrink-0', {
                          label: 'Start Button',
                          text: 'Start',
                          onClickSignal: 'start_match_pressed',
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ];

    case 'choose_stage':
      return [
        el('el_stage_backdrop', 'div', 'fixed inset-0 z-20 flex items-start sm:items-center justify-center bg-[#0c0910]/45 p-2.5 sm:p-5 overflow-y-auto', {
          label: 'Stage Select Backdrop',
          children: [
            el('el_stage_window', 'section', 'rpg-window w-full max-w-[1060px] max-h-[calc(100dvh-20px)] sm:max-h-[calc(100dvh-32px)] p-3 sm:p-5 flex flex-col gap-3 sm:gap-4 overflow-hidden', {
              label: 'Choose Stage Window',
              children: [
                el('el_stage_header', 'header', 'shrink-0 border-b border-[#4d3c2b] pb-2.5 sm:pb-3 flex flex-col gap-2', {
                  label: 'Sticky Header',
                  children: [
                    el('el_stage_header_top', 'div', 'flex flex-wrap items-baseline justify-between gap-2', {
                      children: [
                        el('el_stage_title', 'h1', 'font-rpg-title text-[19px] sm:text-[24px] text-[#fff5db] m-0', {
                          label: 'Screen Title',
                          text: 'Choose Stage',
                        }),
                        el('el_stage_header_meta', 'div', 'flex flex-wrap items-center gap-2 text-[11px] text-[#cbbda4] font-rpg-num tabular-nums', {
                          children: [
                            el('el_stage_map_label', 'span', 'text-[#cbbda4]', {
                              label: 'Map Name',
                              text: 'Sunlit Kingdom Pass',
                            }),
                            el('el_stage_stars_label', 'span', 'text-[#fde08a]', {
                              label: 'Total Stars',
                              text: 'Stars 0/15',
                            }),
                            el('el_stage_btn_reset', 'button', 'rpg-btn px-2 py-0.5 text-[10px] whitespace-nowrap shrink-0 text-[#cbbda4]', {
                              label: 'Reset Progress Button',
                              text: 'Reset Progress',
                            }),
                          ],
                        }),
                      ],
                    }),
                    el('el_stage_controls', 'div', 'flex flex-wrap items-center justify-between gap-2', {
                      children: [
                        el('el_stage_diff_row', 'div', 'flex items-center gap-1.5 flex-wrap', {
                          children: [
                            el('el_stage_diff_acolyte', 'button', 'rpg-btn px-2.5 sm:px-3 py-1.5 text-[11px] whitespace-nowrap shrink-0', {
                              text: 'Acolyte',
                              onClickSignal: 'difficulty_changed',
                            }),
                            el('el_stage_diff_champion', 'button', 'rpg-btn rpg-btn-active px-2.5 sm:px-3 py-1.5 text-[11px] whitespace-nowrap shrink-0', {
                              text: 'Champion',
                              onClickSignal: 'difficulty_changed',
                            }),
                            el('el_stage_diff_titan', 'button', 'rpg-btn px-2.5 sm:px-3 py-1.5 text-[11px] whitespace-nowrap shrink-0', {
                              text: 'Titan',
                              onClickSignal: 'difficulty_changed',
                            }),
                          ],
                        }),
                        el('el_stage_nav_row', 'div', 'flex items-center gap-2 shrink-0', {
                          children: [
                            el('el_stage_btn_back', 'button', 'rpg-btn px-2.5 sm:px-3 py-1.5 text-[11px] whitespace-nowrap shrink-0', {
                              label: 'Back Button',
                              text: 'Back',
                              onClickSignal: 'back_pressed',
                            }),
                            el('el_stage_btn_start', 'button', 'rpg-btn rpg-btn-gold px-3.5 sm:px-5 py-1.5 text-[11px] whitespace-nowrap shrink-0', {
                              label: 'Start Stage Button',
                              text: 'Start Stage 1',
                              onClickSignal: 'start_match_pressed',
                            }),
                          ],
                        }),
                      ],
                    }),
                  ],
                }),
                el('el_stage_body', 'div', 'flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-[minmax(0,1.55fr)_minmax(290px,1fr)] gap-3 sm:gap-4 overflow-y-auto pr-0.5', {
                  label: 'Stage Select Body',
                  children: [
                    el('el_stage_map_canvas', 'div', 'relative shrink-0 rounded-sm border border-[#4d3c2b] bg-[#365f29] p-4 flex flex-wrap items-center justify-around gap-3 min-h-[210px] sm:min-h-[280px] lg:min-h-[340px]', {
                      label: 'Winding Valley Stage Map',
                      children: [
                        el('el_stage_node_1', 'button', 'rpg-btn rpg-btn-gold w-10 h-10 rounded-full p-0 text-[13px] font-rpg-title', {
                          label: 'Stage 1 Node',
                          text: '1',
                          onClickSignal: 'stage_selected',
                        }),
                        el('el_stage_node_2', 'button', 'rpg-btn w-10 h-10 rounded-full p-0 text-[13px] font-rpg-title', {
                          label: 'Stage 2 Node',
                          text: '2',
                          onClickSignal: 'stage_selected',
                        }),
                        el('el_stage_node_3', 'button', 'rpg-btn w-10 h-10 rounded-full p-0 text-[13px] font-rpg-title', {
                          label: 'Stage 3 Node',
                          text: '3',
                          onClickSignal: 'stage_selected',
                        }),
                        el('el_stage_node_4', 'button', 'rpg-btn w-10 h-10 rounded-full p-0 text-[13px] font-rpg-title', {
                          label: 'Stage 4 Node',
                          text: '4',
                          onClickSignal: 'stage_selected',
                        }),
                        el('el_stage_node_5', 'button', 'rpg-btn w-10 h-10 rounded-full p-0 text-[13px] font-rpg-title border-[#e4ba67] bg-[#8f2923]', {
                          label: 'Stage 5 Boss Node',
                          text: '5',
                          onClickSignal: 'stage_selected',
                        }),
                      ],
                    }),
                    el('el_stage_briefing', 'div', 'rpg-panel shrink-0 lg:shrink lg:min-h-0 p-3.5 sm:p-4 flex flex-col justify-between gap-3', {
                      label: 'Stage Briefing Panel',
                      children: [
                        el('el_stage_briefing_header', 'div', 'flex flex-col gap-1', {
                          children: [
                            el('el_stage_briefing_kicker', 'span', 'text-[11px] text-[#cbbda4] font-rpg-num', {
                              text: 'Stage 1 of 5',
                            }),
                            el('el_stage_briefing_title', 'h2', 'font-rpg-title text-[19px] text-[#ffe9b3] m-0', {
                              text: 'Outpost Road',
                            }),
                            el('el_stage_briefing_meta', 'span', 'text-[11px] text-[#d6c8b2] font-rpg-num', {
                              text: '1 Lane (Center) · 5 Waves · 240g',
                            }),
                            el('el_stage_briefing_summary', 'p', 'text-[12px] leading-relaxed text-[#e3d7c3] m-0 pt-2 border-t border-[#4d3c2b]', {
                              text: 'Hold the main limestone road against early Goblin scouts and Bandit raiders.',
                            }),
                          ],
                        }),
                        el('el_stage_creeps_list', 'div', 'border-t border-[#4d3c2b] pt-2 text-[11px] text-[#f5ebd1]', {
                          label: 'Invading Creeps Roster',
                          text: 'Goblin Scout (60 HP) · Bandit Footman (125 HP)',
                        }),
                        el('el_stage_briefing_footer', 'div', 'flex items-center justify-between border-t border-[#4d3c2b] pt-2.5', {
                          children: [
                            el('el_stage_best_record', 'span', 'text-[11px] font-rpg-num text-[#fde08a]', {
                              text: 'Best Record: Not cleared',
                            }),
                          ],
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ];

    case 'load_menu':
      return [
        el('el_load_window', 'section', 'rpg-window w-[860px] max-w-[96vw] max-h-[92vh] p-5 flex flex-col gap-4 mx-auto', {
          label: 'Load Game Window',
          children: [
            el('el_load_header', 'header', 'flex items-center justify-between gap-3 border-b-2 border-[#4d3c2b] pb-3', {
              label: 'Header',
              children: [
                el('el_load_title', 'h1', 'font-rpg-title text-[20px] sm:text-[22px] text-[#fff5db] m-0', {
                  text: 'LOAD GAME',
                }),
                el('el_load_header_btns', 'div', 'flex items-center gap-2', {
                  children: [
                    el('el_load_btn_import', 'button', 'rpg-btn px-3 py-2 text-[11px] whitespace-nowrap shrink-0', {
                      text: 'Import (.json)',
                    }),
                    el('el_load_btn_back', 'button', 'rpg-btn px-3.5 py-2 text-[11px] whitespace-nowrap shrink-0', {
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

    case 'in_game': {
      if (mapHudContext?.layout === 'minimal') {
        return createMinimalHudDomElements(mapHudContext);
      }
      if (mapHudContext?.layout === 'command') {
        return createCommandHudDomElements(mapHudContext);
      }
      return [
        el('el_hud_root', 'div', 'relative w-full h-full pointer-events-none', {
          label: 'HUD Root Overlay',
          children: [
            el('el_hud_top_row', 'div', 'absolute top-0 left-0 right-0 z-10 pointer-events-none', {
              label: 'Top HUD Bar',
              children: [
                el('el_hud_status_box', 'div', 'rpg-window hud-status-box pointer-events-auto absolute h-[124px] px-2.5 py-2 flex items-center gap-2.5 shrink-0 hud-corner-top-left', {
                  label: 'Hero Status Box (Top-Left)',
                  children: [
                    el('el_hud_portrait_col', 'div', 'hud-portrait-col flex flex-col items-center gap-1 shrink-0', {
                      children: [
                        el('el_hud_portrait_box', 'div', 'rpg-well hud-portrait-box w-[72px] h-[72px] flex items-center justify-center relative shrink-0', {
                          children: [
                            el('el_hud_portrait_img', 'img', 'pixel-img hud-portrait-img w-[60px] h-[60px] object-contain', {
                              spriteKey: 'portrait_heracles',
                            }),
                          ],
                        }),
                        el('el_hud_gold_row', 'div', 'flex items-center gap-1 text-[10px] text-[#ffe17c] font-rpg-num', {
                          children: [
                            el('el_hud_gold_icon', 'img', 'pixel-img w-3 h-3', {
                              spriteKey: 'goldCoin',
                            }),
                            el('el_hud_gold_val', 'span', 'text-[#ffe17c]', { text: '850' }),
                          ],
                        }),
                      ],
                    }),
                    el('el_hud_status_details', 'div', 'hud-status-details flex-1 min-w-0 flex flex-col gap-1', {
                      children: [
                        el('el_hud_status_top', 'div', 'flex items-center justify-between gap-2', {
                          children: [
                            el('el_hud_clock', 'span', 'hud-clock font-rpg-num text-[10px] text-[#fae39c] font-bold', {
                              text: '02:45 · Lv 6',
                            }),
                            el('el_hud_top_buttons', 'div', 'flex items-center gap-1 shrink-0', {
                              children: [
                                el('el_hud_btn_pause', 'button', 'rpg-btn inline-flex items-center gap-1 px-2 py-1 text-[10px] whitespace-nowrap shrink-0', {
                                  label: 'Pause Button',
                                  text: 'Pause',
                                  spriteKey: 'ui_icon_pause',
                                  onClickSignal: 'pause_pressed',
                                }),
                                el('el_hud_btn_shop', 'button', 'rpg-btn inline-flex items-center gap-1 px-2 py-1 text-[10px] whitespace-nowrap shrink-0', {
                                  label: 'Shop Button',
                                  text: 'Shop (B)',
                                  spriteKey: 'ui_icon_shop',
                                  onClickSignal: 'shop_toggled',
                                }),
                              ],
                            }),
                          ],
                        }),
                        el('el_hud_kda', 'div', 'hud-status-stats text-[9px] text-[#e5dcc6] font-rpg-num truncate', {
                          text: 'K/D/A 2/0/1 · CS 14 · AD 64 · ARM 8',
                        }),
                        el('el_hud_hp_row', 'div', 'flex items-center gap-1.5', {
                          children: [
                            el('el_hud_hp_badge', 'img', 'pixel-img w-3.5 h-3.5 shrink-0', {
                              spriteKey: 'ui_badge_hp',
                            }),
                            el('el_hud_hp_track', 'div', 'rpg-bar-track hud-hp-track flex-1 h-[15px] relative overflow-hidden', {
                              children: [
                                el('el_hud_hp_fill', 'div', 'hud-bar-hp h-full w-[94%]', {
                                  label: 'HP Fill',
                                }),
                                el('el_hud_hp_text', 'span', 'font-rpg-num absolute inset-0 flex items-center justify-center text-[8.5px] text-[#fff6df] font-bold', {
                                  text: '680 / 720',
                                }),
                              ],
                            }),
                          ],
                        }),
                        el('el_hud_mp_row', 'div', 'flex items-center gap-1.5', {
                          children: [
                            el('el_hud_mp_badge', 'img', 'pixel-img w-3.5 h-3.5 shrink-0', {
                              spriteKey: 'ui_badge_mp',
                            }),
                            el('el_hud_mp_track', 'div', 'rpg-bar-track hud-mp-track flex-1 h-[13px] relative overflow-hidden', {
                              children: [
                                el('el_hud_mp_fill', 'div', 'hud-bar-mp h-full w-[86%]', {
                                  label: 'MP Fill',
                                }),
                                el('el_hud_mp_text', 'span', 'font-rpg-num absolute inset-0 flex items-center justify-center text-[8px] text-[#eef6ff] font-bold', {
                                  text: '310 / 360',
                                }),
                              ],
                            }),
                          ],
                        }),
                      ],
                    }),
                  ],
                }),
                el('el_hud_minimap_wrap', 'div', 'hud-minimap-wrapper pointer-events-auto absolute flex flex-col items-center hud-corner-top-right', {
                  label: 'Minimap Corner (Top-Right)',
                  children: [
                    el('el_hud_minimap_box', 'div', 'rpg-window hud-minimap-box h-[124px] p-1 flex items-center justify-center', {
                      children: [
                        el('el_hud_minimap_canvas', 'div', 'w-[136px] h-[100px] bg-[#2f5729] border border-[#4d3c2b] flex items-center justify-center text-[9px] text-[#d4c3a2]', {
                          text: 'Minimap',
                        }),
                      ],
                    }),
                    el('el_hud_fps', 'span', 'hud-fps font-rpg-num text-[9px] text-[#fde08a] mt-0.5', {
                      text: '60 FPS',
                    }),
                  ],
                }),
              ],
            }),
            el('el_hud_bottom_row', 'div', 'absolute bottom-0 left-0 right-0 z-10 pointer-events-none', {
              label: 'Bottom HUD Bar',
              children: [
                el('el_hud_skills_box', 'div', 'rpg-window hud-skill-box pointer-events-auto absolute px-2 py-1.5 flex flex-col items-start gap-1.5 hud-corner-bottom-left', {
                  label: 'Skills & Items Box (Bottom-Left)',
                  children: [
                    el('el_hud_items_row', 'div', 'flex items-center gap-1 min-h-[20px]', {
                      children: [
                        el('el_hud_items_empty', 'span', 'text-[8px] text-[#b4a796]', {
                          text: 'No Items',
                        }),
                      ],
                    }),
                    el('el_hud_skill_grid', 'div', 'hud-skill-grid grid grid-cols-4 gap-1', {
                      children: [
                        el('el_hud_skill_q', 'button', 'skill-btn rpg-btn flex flex-col items-center justify-center p-0.5 relative', {
                          text: 'Q',
                          spriteKey: 'skill_heracles_q',
                        }),
                        el('el_hud_skill_w', 'button', 'skill-btn rpg-btn flex flex-col items-center justify-center p-0.5 relative', {
                          text: 'W',
                          spriteKey: 'skill_heracles_w',
                        }),
                        el('el_hud_skill_e', 'button', 'skill-btn rpg-btn flex flex-col items-center justify-center p-0.5 relative', {
                          text: 'E',
                          spriteKey: 'skill_heracles_e',
                        }),
                        el('el_hud_skill_r', 'button', 'skill-btn rpg-btn rpg-btn-gold flex flex-col items-center justify-center p-0.5 relative', {
                          text: 'R',
                          spriteKey: 'skill_heracles_r',
                        }),
                      ],
                    }),
                  ],
                }),
                el('el_hud_utility_box', 'div', 'rpg-window hud-mobile-box pointer-events-auto absolute px-2.5 py-2 flex items-center gap-2 hud-corner-bottom-right', {
                  label: 'Controls & Actions (Bottom-Right)',
                  children: [
                    el('el_hud_actions_col', 'div', 'flex flex-col items-end gap-1.5', {
                      children: [
                        el('el_hud_buffs_row', 'div', 'text-[8px] text-[#b4a796]', {
                          text: 'No Buffs',
                        }),
                        el('el_hud_action_btns', 'div', 'flex items-center gap-1.5', {
                          children: [
                            el('el_hud_btn_recall', 'button', 'rpg-btn w-[46px] h-[46px] p-0 flex items-center justify-center', {
                              label: 'Recall',
                              spriteKey: 'ui_icon_recall',
                              onClickSignal: 'recall_pressed',
                            }),
                            el('el_hud_btn_attack', 'button', 'rpg-btn w-[46px] h-[46px] p-0 flex items-center justify-center', {
                              label: 'Attack',
                              spriteKey: 'ui_icon_attack',
                              onClickSignal: 'attack_pressed',
                            }),
                            el('el_hud_btn_stop', 'button', 'rpg-btn w-[46px] h-[46px] p-0 flex items-center justify-center', {
                              label: 'Stop',
                              spriteKey: 'ui_icon_stop',
                              onClickSignal: 'stop_pressed',
                            }),
                          ],
                        }),
                      ],
                    }),
                    el('el_hud_joystick', 'div', 'rpg-joystick-pad w-[76px] h-[76px] relative shrink-0', {
                      label: 'Move Stick',
                      children: [
                        el('el_hud_joystick_ring', 'div', 'rpg-joystick-ring absolute inset-1.5 rounded-full', {}),
                        el('el_hud_joystick_knob', 'div', 'rpg-joystick-knob w-7 h-7 rounded-full absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2', {}),
                      ],
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ];
    }

    case 'shop_drawer':
      return [
        el('el_shop_window', 'section', 'rpg-window hud-shop-drawer fixed left-2 top-3 z-30 w-[336px] max-w-[calc(100%-16px)] flex flex-col p-3', {
          label: 'Olympian Forge Drawer',
          children: [
            el('el_shop_header', 'header', 'flex items-center justify-between border-b-2 border-[#4c3d32] pb-2 shrink-0', {
              children: [
                el('el_shop_title', 'h2', 'text-[12px] text-[#ffe9b3] font-bold', {
                  text: 'Olympian Forge',
                }),
                el('el_shop_btn_close', 'button', 'rpg-btn px-2 py-0.5 text-[10px] whitespace-nowrap shrink-0', {
                  text: 'Close',
                  onClickSignal: 'close_pressed',
                }),
              ],
            }),
            el('el_shop_quick_label', 'div', 'mt-2 text-[9px] text-[#d5c5a7]', {
              text: 'Quick Buy (4 items)',
            }),
            el('el_shop_quick_grid', 'div', 'hud-shop-quick-grid grid grid-cols-4 gap-1 mt-1.5 shrink-0', {
              children: [
                el('el_shop_quick_1', 'button', 'rpg-btn p-1 flex flex-col items-center gap-0.5 text-[8px]', {
                  text: '450g',
                  spriteKey: 'item_blade',
                  onClickSignal: 'item_bought',
                }),
                el('el_shop_quick_2', 'button', 'rpg-btn p-1 flex flex-col items-center gap-0.5 text-[8px]', {
                  text: '350g',
                  spriteKey: 'item_boots',
                  onClickSignal: 'item_bought',
                }),
                el('el_shop_quick_3', 'button', 'rpg-btn p-1 flex flex-col items-center gap-0.5 text-[8px]', {
                  text: '400g',
                  spriteKey: 'item_shield',
                  onClickSignal: 'item_bought',
                }),
                el('el_shop_quick_4', 'button', 'rpg-btn p-1 flex flex-col items-center gap-0.5 text-[8px]', {
                  text: '500g',
                  spriteKey: 'item_scroll',
                  onClickSignal: 'item_bought',
                }),
              ],
            }),
            el('el_shop_items', 'div', 'flex flex-col gap-1.5 mt-2', {
              children: [
                el('el_shop_item_1', 'button', 'rpg-btn w-full p-2 flex items-center justify-between text-left text-[10px]', {
                  text: 'Blade of Zeus · +25 AD (450g)',
                  spriteKey: 'item_blade',
                  onClickSignal: 'item_bought',
                }),
                el('el_shop_item_2', 'button', 'rpg-btn w-full p-2 flex items-center justify-between text-left text-[10px]', {
                  text: 'Hermes Greaves · +35 Spd (350g)',
                  spriteKey: 'item_boots',
                  onClickSignal: 'item_bought',
                }),
              ],
            }),
            el('el_shop_inv_label', 'div', 'mt-2.5 pt-2 border-t border-[#4c3d32] text-[9px] text-[#d5c5a7]', {
              text: 'Your Inventory (0/4)',
            }),
            el('el_shop_inv_grid', 'div', 'grid grid-cols-4 gap-1 mt-1', {
              children: [
                el('el_shop_slot_1', 'div', 'rpg-well hud-shop-inventory-slot h-[54px] flex items-center justify-center text-[8px] text-[#8f8376]', { text: 'Empty' }),
                el('el_shop_slot_2', 'div', 'rpg-well hud-shop-inventory-slot h-[54px] flex items-center justify-center text-[8px] text-[#8f8376]', { text: 'Empty' }),
                el('el_shop_slot_3', 'div', 'rpg-well hud-shop-inventory-slot h-[54px] flex items-center justify-center text-[8px] text-[#8f8376]', { text: 'Empty' }),
                el('el_shop_slot_4', 'div', 'rpg-well hud-shop-inventory-slot h-[54px] flex items-center justify-center text-[8px] text-[#8f8376]', { text: 'Empty' }),
              ],
            }),
          ],
        }),
      ];

    case 'buyback_banner':
      return [
        el('el_buyback_wrap', 'div', 'fixed top-[138px] left-1/2 -translate-x-1/2 z-20 pointer-events-auto', {
          label: 'Buyback Banner Position',
          children: [
            el('el_buyback_box', 'section', 'rpg-window px-5 py-2.5 text-center flex flex-col items-center gap-2 min-w-[220px]', {
              label: 'Buyback Banner',
              children: [
                el('el_buyback_title', 'h2', 'font-rpg-title text-[12px] text-[#fca5a5]', {
                  text: 'FALLEN IN BATTLE',
                }),
                el('el_buyback_timer', 'p', 'font-rpg-num text-[11px] text-[#f3ead3] m-0', {
                  text: 'Respawning in 12s',
                }),
                el('el_buyback_btn', 'button', 'rpg-btn rpg-btn-gold inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[11px] font-rpg-num whitespace-nowrap', {
                  text: 'Buyback (135g)',
                  spriteKey: 'goldCoin',
                  onClickSignal: 'buyback_pressed',
                }),
              ],
            }),
          ],
        }),
      ];

    case 'pause_modal':
      return [
        el('el_pause_backdrop', 'div', 'fixed inset-0 z-30 flex items-center justify-center bg-[#0c0910]/75 p-4', {
          label: 'Pause Modal Backdrop',
          children: [
            el('el_pause_window', 'section', 'rpg-window pause-menu-window w-[420px] max-w-full p-6 text-center', {
              label: 'Pause Modal',
              children: [
                el('el_pause_title', 'h2', 'font-rpg-title text-[16px] text-[#ffe9b3] m-0', {
                  text: 'MATCH PAUSED',
                }),
                el('el_pause_subtitle', 'p', 'text-[10px] text-[#c7baaa] mt-2', {
                  text: 'Olympus Single Lane · Tactical Pause',
                }),
                el('el_pause_actions', 'div', 'flex flex-col gap-2.5 mt-5', {
                  label: 'Pause Buttons',
                  children: [
                    el('el_pause_btn_resume', 'button', 'rpg-btn rpg-btn-gold py-2.5 text-[12px]', {
                      text: 'Resume Match',
                      onClickSignal: 'resume_pressed',
                    }),
                    el('el_pause_btn_save', 'button', 'rpg-btn py-2.5 text-[12px]', {
                      text: 'Save Game',
                      onClickSignal: 'save_pressed',
                    }),
                    el('el_pause_btn_options', 'button', 'rpg-btn py-2.5 text-[12px]', {
                      text: 'Options',
                      onClickSignal: 'options_pressed',
                    }),
                    el('el_pause_btn_restart', 'button', 'rpg-btn py-2.5 text-[12px]', {
                      text: 'Restart Match',
                      onClickSignal: 'restart_pressed',
                    }),
                    el('el_pause_btn_hero', 'button', 'rpg-btn py-2.5 text-[12px]', {
                      text: 'Hero Selection',
                      onClickSignal: 'change_hero_pressed',
                    }),
                    el('el_pause_btn_editor', 'button', 'rpg-btn py-2.5 text-[12px]', {
                      text: 'Back to Editor',
                      onClickSignal: 'back_to_editor_pressed',
                    }),
                    el('el_pause_btn_menu', 'button', 'rpg-btn py-2.5 text-[12px]', {
                      text: 'Main Menu',
                      onClickSignal: 'main_menu_pressed',
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ];

    case 'game_over_modal':
      return [
        el('el_gameover_backdrop', 'div', 'fixed inset-0 z-30 flex items-center justify-center bg-[#0c0910]/75 p-4', {
          label: 'Game Over Backdrop',
          children: [
            el('el_gameover_window', 'section', 'rpg-window w-[440px] p-6 text-center', {
              label: 'Game Over Modal',
              children: [
                el('el_gameover_reason', 'p', 'text-[11px] text-[#e4ba67] m-0', {
                  text: 'Enemy Ancient Fortress Destroyed!',
                }),
                el('el_gameover_title', 'h2', 'font-rpg-title text-[22px] mt-2.5 mb-0 text-[#fff5db]', {
                  text: 'VICTORY',
                }),
                el('el_gameover_stats', 'div', 'grid grid-cols-2 gap-2.5 mt-4 text-left font-rpg-num text-[10px]', {
                  label: 'Match Summary Grid',
                  children: [
                    el('el_gameover_stat_time', 'div', 'rpg-well p-2.5', { text: 'Duration: 12:34' }),
                    el('el_gameover_stat_kda', 'div', 'rpg-well p-2.5', { text: 'K/D/A: 8/2/5' }),
                    el('el_gameover_stat_gold', 'div', 'rpg-well p-2.5', { text: 'Gold: 4200g' }),
                    el('el_gameover_stat_level', 'div', 'rpg-well p-2.5', { text: 'Level: 14' }),
                  ],
                }),
                el('el_gameover_actions', 'div', 'flex flex-wrap gap-2.5 mt-5', {
                  label: 'Result Actions',
                  children: [
                    el('el_gameover_btn_again', 'button', 'rpg-btn rpg-btn-gold flex-1 py-2.5 text-[12px] whitespace-nowrap', {
                      text: 'Play Again',
                      onClickSignal: 'play_again_pressed',
                    }),
                    el('el_gameover_btn_hero', 'button', 'rpg-btn flex-1 py-2.5 text-[12px] whitespace-nowrap', {
                      text: 'Change Hero',
                      onClickSignal: 'change_hero_pressed',
                    }),
                    el('el_gameover_btn_menu', 'button', 'rpg-btn w-full py-2 text-[11px] whitespace-nowrap', {
                      text: 'Main Menu',
                      onClickSignal: 'main_menu_pressed',
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ];

    case 'options_modal': {
      const customOpts = Array.isArray(screen.customOptions) ? screen.customOptions : [];
      const normControls = normalizeControlBindings(controlBindings);
      const customOptionNodes: UiDomElementDef[] =
        customOpts.length > 0
          ? customOpts.map((opt) =>
              el(
                `el_options_custom_${opt.id}`,
                'div',
                'bg-[#1b1321] border border-[#4d3c2b] px-2.5 py-2 flex items-center justify-between gap-2 text-[10px]',
                {
                  label: `Map Option: ${opt.label}`,
                  children: [
                    el(
                      `el_options_custom_${opt.id}_lbl`,
                      'span',
                      'text-[#e6dccb] font-semibold truncate',
                      {
                        label: `${opt.label} Label`,
                        text: opt.label || opt.id,
                      }
                    ),
                    el(
                      `el_options_custom_${opt.id}_input`,
                      'input',
                      'rpg-well px-2 py-0.5 text-[10px] text-[#fde08a] w-28 text-right',
                      {
                        label: `${opt.label} Value`,
                        text: String(opt.defaultValue ?? ''),
                      }
                    ),
                  ],
                }
              )
            )
          : [
              el('el_options_custom_empty', 'p', 'text-[10px] text-[#9b8f7e] m-0', {
                text: 'Add custom map options in the inspector to display editable labels and inputs here.',
              }),
            ];
      const keyboardNodes: UiDomElementDef[] = normControls.keyboard.map((item) =>
        el(
          `el_options_kb_${item.action}`,
          'div',
          'flex items-center justify-between gap-2 text-[10px]',
          {
            label: `Key: ${item.label}`,
            children: [
              el(`el_options_kb_${item.action}_lbl`, 'span', 'text-[#e6dccb] truncate', {
                label: `${item.label} Label`,
                text: item.label,
              }),
              el(
                `el_options_kb_${item.action}_key`,
                'span',
                'rpg-btn min-w-[68px] px-2 py-0.5 text-[9.5px] font-rpg-num text-center shrink-0',
                {
                  label: `${item.label} Key`,
                  text: formatKeyLabel(item.defaultKey),
                }
              ),
            ],
          }
        )
      );
      const gamepadNodes: UiDomElementDef[] = normControls.gamepad.map((item) =>
        el(
          `el_options_gp_${item.action}`,
          'div',
          'flex items-center justify-between gap-2 text-[10px]',
          {
            label: `Gamepad: ${item.label}`,
            children: [
              el(`el_options_gp_${item.action}_lbl`, 'span', 'text-[#e6dccb] truncate', {
                label: `${item.label} Label`,
                text: item.label,
              }),
              el(
                `el_options_gp_${item.action}_btn`,
                'span',
                'rpg-btn min-w-[92px] px-2 py-0.5 text-[9.5px] font-rpg-num text-center shrink-0',
                {
                  label: `${item.label} Button`,
                  text: formatGamepadButton(item.defaultButton),
                }
              ),
            ],
          }
        )
      );
      return [
        el('el_options_window', 'section', 'rpg-window w-[820px] max-w-[96vw] max-h-[92vh] overflow-y-auto p-5 flex flex-col gap-3.5 mx-auto', {
          label: 'Options Modal',
          children: [
            el('el_options_header', 'header', 'menu-sticky-header shrink-0 sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#4d3c2b] pb-3', {
              children: [
                el('el_options_header_titles', 'div', 'flex flex-col', {
                  children: [
                    el('el_options_subtitle', 'p', 'text-[10px] tracking-widest text-[#c7a76b] m-0', {
                      text: 'THEME · AUDIO · LAYOUT · KEYBOARD · JOYSTICK',
                    }),
                    el('el_options_title', 'h2', 'font-rpg-title text-[18px] text-[#fff5db] mt-1 mb-0', {
                      text: 'OPTIONS',
                    }),
                  ],
                }),
                el('el_options_header_btns', 'div', 'flex items-center gap-2', {
                  children: [
                    el('el_options_btn_theme', 'button', 'rpg-btn px-2.5 py-2 text-[11px] whitespace-nowrap shrink-0', {
                      label: 'Dark / Light Toggle',
                      text: 'Dark',
                    }),
                    el('el_options_btn_reset', 'button', 'rpg-btn px-3 py-2 text-[11px] whitespace-nowrap shrink-0', {
                      label: 'Reset Defaults',
                      text: 'Reset Defaults',
                    }),
                    el('el_options_btn_done', 'button', 'rpg-btn rpg-btn-gold px-4 py-2 text-[11px] whitespace-nowrap shrink-0', {
                      label: 'Back / Done Button',
                      text: 'Done',
                      onClickSignal: 'close_pressed',
                    }),
                  ],
                }),
              ],
            }),
            el('el_options_audio_well', 'div', 'rpg-well p-3 flex flex-col gap-2', {
              label: 'Audio Section',
              children: [
                el('el_options_audio_lbl', 'span', 'text-[11px] font-bold text-[#e4ba67]', {
                  text: 'Sound & Volume',
                }),
                el('el_options_master_lbl', 'span', 'text-[10px] text-[#e6dccb]', {
                  label: 'Master Volume Label',
                  text: 'Master Volume',
                }),
                el('el_options_master_input', 'input', 'rpg-well px-2 py-1 text-[10px] text-[#ffe9b3] w-full', {
                  label: 'Master Volume Input',
                  text: '85',
                }),
                el('el_options_sfx_lbl', 'span', 'text-[10px] text-[#e6dccb]', {
                  label: 'SFX Volume Label',
                  text: 'SFX Volume',
                }),
                el('el_options_sfx_input', 'input', 'rpg-well px-2 py-1 text-[10px] text-[#ffe9b3] w-full', {
                  label: 'SFX Volume Input',
                  text: '85',
                }),
                el('el_options_music_lbl', 'span', 'text-[10px] text-[#e6dccb]', {
                  label: 'Music Volume Label',
                  text: 'Music Volume',
                }),
                el('el_options_music_input', 'input', 'rpg-well px-2 py-1 text-[10px] text-[#ffe9b3] w-full', {
                  label: 'Music Volume Input',
                  text: '65',
                }),
              ],
            }),
            el('el_options_layout_well', 'div', 'rpg-well p-3 flex flex-col gap-1.5', {
              label: 'HUD Layout Section',
              children: [
                el('el_options_layout_lbl', 'span', 'text-[11px] font-bold text-[#e4ba67]', {
                  text: 'Interface & Gameplay',
                }),
                el('el_options_layout_desc', 'p', 'text-[10px] text-[#c7baaa] m-0', {
                  text: 'Swap Top/Bottom Corners · Camera Pan Speed · Screen Edge Pan',
                }),
              ],
            }),
            el('el_options_custom_well', 'div', 'rpg-well p-3 flex flex-col gap-1.5', {
              label: 'Map Options Section',
              children: [
                el('el_options_custom_lbl', 'span', 'text-[11px] font-bold text-[#e4ba67]', {
                  text: `Map Options (${customOpts.length})`,
                }),
                ...customOptionNodes,
              ],
            }),
            el('el_options_keys_well', 'div', 'rpg-well p-3 flex flex-col gap-2', {
              label: 'Map Keyboard & Gamepad Bindings',
              children: [
                el('el_options_keys_lbl', 'span', 'text-[11px] font-bold text-[#e4ba67]', {
                  text: 'Keyboard & Joystick Bindings (Per Map)',
                }),
                el('el_options_keys_desc', 'p', 'text-[10px] text-[#c7baaa] m-0', {
                  text: 'Edit binding labels and default keys in the Map Controls inspector. Players can rebind them in-game.',
                }),
                el('el_options_kb_grid', 'div', 'grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 pt-1 border-t border-[#4d3c2b]/60', {
                  label: 'Keyboard Bindings',
                  children: keyboardNodes,
                }),
                el('el_options_gp_grid', 'div', 'grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 pt-1 border-t border-[#4d3c2b]/60', {
                  label: 'Joystick Bindings',
                  children: gamepadNodes,
                }),
              ],
            }),
          ],
        }),
      ];
    }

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

function collectElementIds(list: UiDomElementDef[], ids: Set<string>): void {
  for (const item of list) {
    ids.add(item.id);
    if (item.children && item.children.length > 0) {
      collectElementIds(item.children, ids);
    }
  }
}

function collectMissingElementsRecursive(
  defaults: UiDomElementDef[],
  existingIds: Set<string>,
  currentTree: UiDomElementDef[],
  insertUnderParent: (parentId: string | null, node: UiDomElementDef) => void,
  parentId: string | null
): number {
  let added = 0;
  for (const def of defaults) {
    if (!existingIds.has(def.id)) {
      const copy = cloneDomElements([def])?.[0];
      if (copy) {
        insertUnderParent(existingIds.has(parentId ?? '') ? parentId : null, copy);
        collectElementIds([copy], existingIds);
        added += 1;
      }
      continue;
    }
    if (def.children && def.children.length > 0) {
      added += collectMissingElementsRecursive(
        def.children,
        existingIds,
        currentTree,
        insertUnderParent,
        def.id
      );
    }
  }
  return added;
}

function appendChildById(
  list: UiDomElementDef[],
  parentId: string,
  child: UiDomElementDef
): boolean {
  for (const item of list) {
    if (item.id === parentId) {
      item.children = [...(item.children ?? []), child];
      return true;
    }
    if (item.children && appendChildById(item.children, parentId, child)) {
      return true;
    }
  }
  return false;
}

export function mergeMissingDefaultDomElements(
  screen: UiScreenNodeDef,
  controlBindings?: MapControlBindings,
  mapHudContext?: MapHudContext
): { elements: UiDomElementDef[]; addedCount: number } {
  const defaults = createDefaultScreenDomElements(screen, controlBindings, mapHudContext);
  if (!screen.elements || screen.elements.length === 0) {
    return { elements: defaults, addedCount: 0 };
  }
  const current = cloneDomElements(screen.elements) ?? [];
  const existingIds = new Set<string>();
  collectElementIds(current, existingIds);
  const addedCount = collectMissingElementsRecursive(
    defaults,
    existingIds,
    current,
    (parentId, node) => {
      if (parentId && appendChildById(current, parentId, node)) return;
      if (current[0] && ['div', 'section', 'header'].includes(current[0].tag)) {
        current[0].children = [...(current[0].children ?? []), node];
      } else {
        current.push(node);
      }
    },
    null
  );
  return { elements: current, addedCount };
}

export function countMissingDefaultDomElements(
  screen: UiScreenNodeDef,
  controlBindings?: MapControlBindings,
  mapHudContext?: MapHudContext
): number {
  if (!screen.elements || screen.elements.length === 0) return 0;
  return mergeMissingDefaultDomElements(screen, controlBindings, mapHudContext).addedCount;
}

export function getEffectiveScreenDomElements(
  screen: UiScreenNodeDef,
  controlBindings?: MapControlBindings,
  mapHudContext?: MapHudContext
): UiDomElementDef[] {
  if (screen.elements && screen.elements.length > 0) {
    return cloneDomElements(screen.elements) ?? [];
  }
  return createDefaultScreenDomElements(screen, controlBindings, mapHudContext);
}
