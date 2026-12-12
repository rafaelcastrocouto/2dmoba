import React from 'react';
import { MapData, ProceduralMapObject } from '../../../game/constants';
import {
  EditorMode,
  EditorSnapshot,
  EditorToolId,
  ObjectLayerKey,
  PaletteItem,
  SelectedMapEntity,
} from '../types';

interface ObjectsSvgLayerProps {
  baseMap: MapData;
  snapshot: EditorSnapshot;
  objectLayersVisible: Record<ObjectLayerKey, boolean>;
  activeTool: EditorToolId;
  editorMode: EditorMode;
  selectedEntity: SelectedMapEntity;
  proceduralObjects: ProceduralMapObject[];
  allUnitItems: PaletteItem[];
  tileSpriteUrls: Record<string, string>;
  getEditorSpriteDimensions: (
    spriteKey: string,
    fallback?: { width: number; height: number }
  ) => { width: number; height: number };
  renderMapSprite: (
    spriteKey: string,
    key: string,
    x: number,
    y: number,
    width: number,
    height: number,
    pointerEvents?: React.SVGProps<SVGImageElement>['pointerEvents']
  ) => React.ReactNode;
  isBoxSelected: (source: SelectedMapEntity['source'], id: string | undefined) => boolean;
  onSelectMapObject: (e: React.MouseEvent, entity: SelectedMapEntity) => void;
}

export const ObjectsSvgLayer: React.FC<ObjectsSvgLayerProps> = ({
  baseMap,
  snapshot,
  objectLayersVisible,
  activeTool,
  editorMode,
  selectedEntity,
  proceduralObjects,
  allUnitItems,
  tileSpriteUrls,
  getEditorSpriteDimensions,
  renderMapSprite,
  isBoxSelected,
  onSelectMapObject,
}) => {
  const dragCursorClass =
    editorMode === 'objects' && activeTool === 'select' ? 'cursor-move' : undefined;

  return (
    <>
      <g>
        {(baseMap.obstacles ?? []).map((obs, idx) => {
          if (snapshot.removedObstacleIndices.includes(idx)) return null;
          const isMine = obs.kind === 'goldMine';
          const isBuilding = obs.kind.startsWith('building') || obs.kind === 'forgeBuilding';
          const isVisible =
            isMine || isBuilding ? objectLayersVisible.buildings : objectLayersVisible.props;
          if (!isVisible) return null;
          const obsSelectable = activeTool !== 'select' || editorMode === 'objects';
          const spriteKey =
            obs.kind === 'forgeBuilding'
              ? obs.team === 'red'
                ? 'forgered'
                : 'forgeblue'
              : obs.kind;
          const dimensions = getEditorSpriteDimensions(
            spriteKey,
            obs.kind === 'forgeBuilding' ? { width: 56, height: 68 } : undefined
          );
          return (
            <g
              key={`${obs.kind}-${idx}`}
              className={obsSelectable ? dragCursorClass : undefined}
              pointerEvents={obsSelectable ? undefined : 'none'}
              onClick={(e) =>
                onSelectMapObject(e, {
                  id: String(idx),
                  itemId: spriteKey,
                  source: 'obstacle',
                  title: obs.kind,
                  kind: isMine ? 'Gold Mine' : isBuilding ? 'Structure' : 'Map Prop',
                  behavior: 'Built-in map obstacle',
                  x: Math.round(obs.x),
                  y: Math.round(obs.y),
                  radius: obs.radius,
                  blocksPathfinding: obs.blocksPathfinding,
                  spriteKey,
                })
              }
            >
              {renderMapSprite(
                spriteKey,
                `obstacle-${obs.kind}-${idx}`,
                obs.x,
                obs.y,
                dimensions.width,
                dimensions.height,
                obsSelectable ? 'all' : 'none'
              )}
            </g>
          );
        })}
      </g>

      {objectLayersVisible.neutrals && (
        <g>
          {baseMap.camps.map((camp) => {
            if (snapshot.removedCampIds.includes(camp.id)) return null;
            const spriteKey = `creep_${camp.kind}`;
            const dimensions = getEditorSpriteDimensions(spriteKey);
            const campSelectable = activeTool !== 'select' || editorMode === 'objects';
            return (
              <g
                key={camp.id}
                className={campSelectable ? dragCursorClass : undefined}
                pointerEvents={campSelectable ? undefined : 'none'}
                onClick={(e) =>
                  onSelectMapObject(e, {
                    id: camp.id,
                    itemId: spriteKey,
                    source: 'camp',
                    title: camp.name,
                    kind: `Jungle Camp (${camp.count}× ${camp.kind})`,
                    behavior: 'Built-in neutral camp',
                    x: camp.x,
                    y: camp.y,
                    radius: camp.kind === 'lion' ? 36 : 24,
                    spriteKey,
                  })
                }
              >
                {renderMapSprite(
                  spriteKey,
                  `camp-${camp.id}`,
                  camp.x,
                  camp.y,
                  dimensions.width,
                  dimensions.height,
                  campSelectable ? 'all' : 'none'
                )}
              </g>
            );
          })}
        </g>
      )}

      {objectLayersVisible.buildings && (
        <g>
          {baseMap.buildings.landmarks.map((building, index) => {
            if (snapshot.removedBuildingIndices.includes(index)) return null;
            const isMine = building.kind === 'goldMine';
            const buildingSelectable = activeTool !== 'select' || editorMode === 'objects';
            const spriteKey =
              building.kind === 'forgeBuilding'
                ? building.team === 'red'
                  ? 'forgered'
                  : 'forgeblue'
                : building.kind;
            const dimensions = getEditorSpriteDimensions(
              spriteKey,
              building.kind === 'forgeBuilding' ? { width: 56, height: 68 } : undefined
            );
            return (
              <g
                key={`landmark-${building.kind}-${index}`}
                className={buildingSelectable ? dragCursorClass : undefined}
                pointerEvents={buildingSelectable ? undefined : 'none'}
                onClick={(e) =>
                  onSelectMapObject(e, {
                    id: String(index),
                    itemId: spriteKey,
                    source: 'building',
                    title: building.kind,
                    kind: isMine ? 'Gold Mine' : 'Landmark Building',
                    behavior: 'Built-in map building',
                    x: building.x,
                    y: building.y,
                    radius: building.radius,
                    blocksPathfinding: building.blocksPathfinding,
                    spriteKey,
                  })
                }
              >
                {renderMapSprite(
                  spriteKey,
                  `landmark-${building.kind}-${index}`,
                  building.x,
                  building.y,
                  dimensions.width,
                  dimensions.height,
                  buildingSelectable ? 'all' : 'none'
                )}
              </g>
            );
          })}
          {(['blue', 'red'] as const).map((team) => {
            const fountain = baseMap.buildings.fountains[team];
            const forge = baseMap.buildings.forges[team];
            const tower = baseMap.buildings.towers[team];
            const structureSelectable = activeTool !== 'select' || editorMode === 'objects';
            const structures = [
              {
                id: `fountain-${team}`,
                title: `${team === 'blue' ? 'Blue' : 'Red'} Fountain`,
                kind: 'Citadel Spawn',
                point: fountain,
                spriteKey: `fountain${team}`,
                dimensions: { width: 96, height: 96 },
              },
              {
                id: `forge-${team}`,
                title: `${team === 'blue' ? 'Blue' : 'Red'} Forge`,
                kind: 'Item Shop',
                point: forge,
                spriteKey: `forge${team}`,
                dimensions: { width: 56, height: 68 },
              },
              {
                id: `tower-${team}`,
                title: `${team === 'blue' ? 'Blue' : 'Red'} Tower`,
                kind: 'Defense Turret',
                point: tower,
                spriteKey: `tower${team}`,
                dimensions: { width: 80, height: 120 },
              },
            ];
            return (
              <g key={team}>
                {structures
                  .filter(
                    ({ id, point }) =>
                      !point.deleted && !(snapshot.removedStructureIds ?? []).includes(id)
                  )
                  .map(({ id, title, kind, point, spriteKey, dimensions }) => (
                  <g
                    key={`${spriteKey}-${team}`}
                    className={structureSelectable ? dragCursorClass : undefined}
                    pointerEvents={structureSelectable ? undefined : 'none'}
                    onClick={(e) =>
                      onSelectMapObject(e, {
                        id,
                        itemId: spriteKey,
                        source: 'structure',
                        title,
                        kind,
                        behavior: 'Core base structure',
                        x: point.x,
                        y: point.y,
                        radius: point.radius,
                        team,
                        spriteKey,
                      })
                    }
                  >
                    {renderMapSprite(
                      spriteKey,
                      `${spriteKey}-${team}`,
                      point.x,
                      point.y,
                      dimensions.width,
                      dimensions.height,
                      structureSelectable ? 'all' : 'none'
                    )}
                  </g>
                ))}
              </g>
            );
          })}
        </g>
      )}

      <g>
        {snapshot.placedItems.map((placed) => {
          const visible =
            placed.paletteKind === 'prop'
              ? objectLayersVisible.props
              : placed.paletteKind === 'hero'
                ? objectLayersVisible.heroes
                : placed.paletteKind === 'minion'
                  ? objectLayersVisible.minions
                  : placed.paletteKind === 'building'
                    ? objectLayersVisible.buildings
                    : objectLayersVisible.neutrals;
          if (!visible) return null;
          const placedSelectable = activeTool !== 'select' || editorMode === 'objects';
          const selected = selectedEntity.id === placed.id || isBoxSelected('placed', placed.id);
          return (
            <g
              key={placed.id}
              className={placedSelectable ? dragCursorClass : undefined}
              pointerEvents={placedSelectable ? undefined : 'none'}
              onClick={(e) =>
                onSelectMapObject(e, {
                  id: placed.id,
                  itemId: placed.itemId,
                  source: 'placed',
                  title: placed.label,
                  kind: placed.kindHint,
                  behavior: 'Placed on map',
                  x: placed.x,
                  y: placed.y,
                  radius: placed.radius,
                  team: placed.team,
                  blocksPathfinding: placed.blocksPathfinding,
                  spriteKey: placed.spriteKey,
                })
              }
            >
              {selected && (
                <circle
                  cx={placed.x}
                  cy={placed.y}
                  r={Math.max(20, placed.radius)}
                  fill="none"
                  stroke="#fde047"
                  strokeWidth={7}
                  pointerEvents="none"
                />
              )}
              {renderMapSprite(
                placed.spriteKey,
                `placed-${placed.id}`,
                placed.x,
                placed.y,
                placed.drawSize,
                placed.drawSize,
                placedSelectable ? 'all' : 'none'
              )}
            </g>
          );
        })}
      </g>

      {proceduralObjects.length > 0 && (
        <g pointerEvents="none">
          {proceduralObjects.map((placed) => {
            const item = allUnitItems.find((candidate) => candidate.id === placed.itemId);
            if (!item) return null;
            const visible =
              item.paletteKind === 'hero'
                ? objectLayersVisible.heroes
                : item.paletteKind === 'minion'
                  ? objectLayersVisible.minions
                  : item.paletteKind === 'building'
                    ? objectLayersVisible.buildings
                    : item.paletteKind === 'prop'
                      ? objectLayersVisible.props
                      : objectLayersVisible.neutrals;
            if (!visible) return null;
            const url = tileSpriteUrls[item.spriteKey] ?? tileSpriteUrls[item.id];
            return (
              <g key={placed.id}>
                {url &&
                  renderMapSprite(
                    item.spriteKey,
                    `procedural-${placed.id}`,
                    placed.x,
                    placed.y,
                    item.drawSize,
                    item.drawSize
                  )}
              </g>
            );
          })}
        </g>
      )}
    </>
  );
};
