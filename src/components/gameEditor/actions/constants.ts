import {
  MapActionType,
  MapConditionType,
  MapTriggerType,
  RuleUnitKindFilter,
} from '../../../app/gameActions';

export const TRIGGER_LABELS: Array<[MapTriggerType, string]> = [
  ['map_start', 'Map starts'],
  ['hero_respawn_ready', 'Hero respawn ready'],
  ['interval', 'Every N seconds'],
  ['unit_spawned', 'Unit spawned'],
  ['unit_destroyed', 'Unit destroyed'],
  ['unit_enters_region', 'Unit enters region'],
  ['unit_leaves_region', 'Unit leaves region'],
  ['game_time_reached', 'Game time reached'],
  ['timer_ends', 'Timer ends'],
  ['tick', 'Continuous tick'],
];

export const CONDITION_LABELS: Array<[MapConditionType, string]> = [
  ['always', 'Always'],
  ['team_is', 'Team matches'],
  ['unit_matches', 'Unit matches'],
  ['mine_ready', 'Gold mine ready'],
  ['entity_in_region', 'Unit inside region'],
  ['particle_emitting', 'Particle emitting is...'],
];

export const ACTION_LABELS: Array<[MapActionType, string]> = [
  ['spawn_hero', 'Spawn / respawn hero'],
  ['spawn_minion_wave', 'Spawn minion wave'],
  ['follow_path', 'Follow lane path'],
  ['update_mine_conquest', 'Update mine conquest'],
  ['destroy_unit', 'Destroy unit / object'],
  ['end_match', 'End match (Win / Lose)'],
  ['set_region_tiles', 'Set region tiles'],
  ['show_message', 'Show announcement'],
  ['grant_gold_xp', 'Grant gold & XP'],
  ['start_timer', 'Start countdown timer'],
  ['set_particle_emission', 'Set / toggle particle emission'],
];

export const UNIT_KIND_OPTIONS: Array<[RuleUnitKindFilter, string]> = [
  ['any', 'Any unit'],
  ['hero', 'Hero'],
  ['minion', 'Minion'],
  ['creep', 'Jungle creep'],
  ['tower', 'Citadel tower'],
];
