import React from 'react';
import {
  AutotileSetDef,
  packSpritesFixedGrid,
  SpriteCategory,
  SpriteCollectionManifest,
  SpriteSheetEntry,
} from '../../../game/atlas';
import { MapMirrorAxis } from '../../../game/constants';
import { getSpriteDataUrl } from '../../../game/sprites';
import {
  exportSpriteCollectionSheet,
  getCanvasPixelCoords,
  ImageBox,
  InspectedPixel,
  normalizeHexColor,
  rgbToHex,
} from '../paint';
import {
  EditorToolId,
  ImageSpriteLayer,
  mirrorGridCell,
} from '../types';
import { ImageUndoEntry } from './types';

interface UseImageEditorActionsParams {
  activeCollection: 'map' | 'game';
  activeTool: EditorToolId;
  imageColor: string;
  mirrorSymmetry: boolean;
  mirrorAxis: MapMirrorAxis;
  imageReady: boolean;
  selectedImageSprite: SpriteSheetEntry | undefined;
  selectedImageSpriteKeys: string[];
  imageWorkspaceKey: string;
  currentImageLayers: ImageSpriteLayer[];
  imageLayerStacks: Record<string, ImageSpriteLayer[]>;
  customSprites: Record<string, string>;
  atlasManifest: SpriteCollectionManifest;
  autotileSets: AutotileSetDef[];
  selectedPixelArea: ImageBox | null;
  imageSelectionBox: ImageBox | null;
  imageCanvasRef: React.MutableRefObject<HTMLCanvasElement | null>;
  imageStrokeDirtyRef: React.MutableRefObject<boolean>;
  latestCustomSpritesRef: React.MutableRefObject<Record<string, string>>;
  latestSelectedSpriteKeysRef: React.MutableRefObject<string[]>;
  imageSelectionDragRef: React.MutableRefObject<{ x: number; y: number } | null>;
  setActiveTool: React.Dispatch<React.SetStateAction<EditorToolId>>;
  setImageColor: React.Dispatch<React.SetStateAction<string>>;
  setImageColorInput: React.Dispatch<React.SetStateAction<string>>;
  setImagePaletteColors: React.Dispatch<React.SetStateAction<string[]>>;
  setHoverImagePixel: React.Dispatch<React.SetStateAction<{ x: number; y: number } | null>>;
  setInspectedPixel: React.Dispatch<React.SetStateAction<InspectedPixel | null>>;
  setImageSelectionBox: React.Dispatch<React.SetStateAction<ImageBox | null>>;
  setSelectedPixelArea: React.Dispatch<React.SetStateAction<ImageBox | null>>;
  setImageUndoStack: React.Dispatch<React.SetStateAction<ImageUndoEntry[]>>;
  setImageRedoStack: React.Dispatch<React.SetStateAction<ImageUndoEntry[]>>;
  setCustomSprites: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  setImageReloadNonce: React.Dispatch<React.SetStateAction<number>>;
  setImageWorkspaceKey: React.Dispatch<React.SetStateAction<string>>;
  setActiveImageLayerIds: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  setSelectedImageSpriteKey: React.Dispatch<React.SetStateAction<string>>;
  setSelectedImageSpriteKeys: React.Dispatch<React.SetStateAction<string[]>>;
  setImageLayerStacks: React.Dispatch<React.SetStateAction<Record<string, ImageSpriteLayer[]>>>;
  setAtlasManifest: React.Dispatch<React.SetStateAction<SpriteCollectionManifest>>;
  setStatusMessage: React.Dispatch<React.SetStateAction<string>>;
  onStartTouchPan?: (
    clientX: number,
    clientY: number,
    pointerId: number,
    targetEl?: HTMLElement | null,
    onTapWithoutPan?: () => void
  ) => void;
  handleCreateCollectionSprite: (spec: {
    key: string;
    category: SpriteCategory | string;
    w: number;
    h: number;
  }) => { ok: boolean; error?: string };
  handleDeleteCollectionSprite: (key: string) => void;
}

export function useImageEditorActions(params: UseImageEditorActionsParams) {
  const {
    activeCollection,
    activeTool,
    imageColor,
    mirrorSymmetry,
    mirrorAxis,
    imageReady,
    selectedImageSprite,
    selectedImageSpriteKeys,
    imageWorkspaceKey,
    currentImageLayers,
    imageLayerStacks,
    customSprites,
    atlasManifest,
    autotileSets,
    selectedPixelArea,
    imageSelectionBox,
    imageCanvasRef,
    imageStrokeDirtyRef,
    latestCustomSpritesRef,
    latestSelectedSpriteKeysRef,
    imageSelectionDragRef,
    setActiveTool,
    setImageColor,
    setImageColorInput,
    setImagePaletteColors,
    setHoverImagePixel,
    setInspectedPixel,
    setImageSelectionBox,
    setSelectedPixelArea,
    setImageUndoStack,
    setImageRedoStack,
    setCustomSprites,
    setImageReloadNonce,
    setImageWorkspaceKey,
    setActiveImageLayerIds,
    setSelectedImageSpriteKey,
    setSelectedImageSpriteKeys,
    setImageLayerStacks,
    setAtlasManifest,
    setStatusMessage,
    onStartTouchPan,
    handleCreateCollectionSprite,
    handleDeleteCollectionSprite,
  } = params;

  const selectPaletteColor = (hex: string, switchToBrush = true) => {
    const normalized = normalizeHexColor(hex) ?? hex.toLowerCase();
    setImageColor(normalized);
    setImageColorInput(normalized);
    if (switchToBrush && activeTool !== 'brush') {
      setActiveTool('brush');
    }
  };

  const handleAddPaletteColor = (rawHex: string) => {
    const normalized = normalizeHexColor(rawHex);
    if (!normalized) return;
    setImagePaletteColors((curr) => (curr.includes(normalized) ? curr : [...curr, normalized]));
    selectPaletteColor(normalized, false);
    setStatusMessage(`Added ${normalized.toUpperCase()} to color palette.`);
  };

  const handleRemovePaletteColor = (hex: string) => {
    const normalized = (normalizeHexColor(hex) ?? hex).toLowerCase();
    setImagePaletteColors((curr) => curr.filter((c) => c.toLowerCase() !== normalized));
    setStatusMessage(`Removed ${normalized.toUpperCase()} from color palette.`);
  };

  const pickImageColorAt = (
    canvas: HTMLCanvasElement,
    x: number,
    y: number,
    switchToBrush: boolean
  ) => {
    const context = canvas.getContext('2d');
    if (!context) return;
    const [r, g, b, alpha] = context.getImageData(x, y, 1, 1).data;
    const hex = rgbToHex(r, g, b);
    setInspectedPixel({ x, y, color: hex, alpha });
    if (alpha > 0) {
      selectPaletteColor(hex, switchToBrush);
      setStatusMessage(`Picked ${hex.toUpperCase()} at pixel (${x}, ${y}).`);
    } else {
      setStatusMessage(`Transparent pixel at (${x}, ${y}) — nothing picked.`);
    }
  };

  const commitImageEdit = (statusText?: string) => {
    const canvas = imageCanvasRef.current;
    if (!canvas || !selectedImageSprite || !imageReady) return null;
    try {
      const prevCustomSprites = { ...latestCustomSpritesRef.current };
      const dataUrl = canvas.toDataURL('image/png');
      imageStrokeDirtyRef.current = false;
      const nextCustomSprites = { ...prevCustomSprites, [selectedImageSprite.key]: dataUrl };
      if (prevCustomSprites[selectedImageSprite.key] !== dataUrl) {
        setImageUndoStack((prev) => [
          ...prev.slice(-29),
          {
            spriteKey: selectedImageSprite.key,
            selectedSpriteKeys: [...latestSelectedSpriteKeysRef.current],
            customSprites: prevCustomSprites,
          },
        ]);
        setImageRedoStack([]);
      }
      latestCustomSpritesRef.current = nextCustomSprites;
      setCustomSprites(nextCustomSprites);
      setStatusMessage(statusText ?? `Auto-saved "${selectedImageSprite.key}" to map.`);
      return dataUrl;
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      setStatusMessage(`Could not save sprite "${selectedImageSprite.key}": ${reason}`);
      return null;
    }
  };

  const floodFillImageCanvasAt = (
    canvas: HTMLCanvasElement,
    startX: number,
    startY: number
  ) => {
    const context = canvas.getContext('2d');
    if (!context || !selectedImageSprite) return;
    const normalized = normalizeHexColor(imageColor) ?? '#ffffff';
    const fr = parseInt(normalized.slice(1, 3), 16);
    const fg = parseInt(normalized.slice(3, 5), 16);
    const fb = parseInt(normalized.slice(5, 7), 16);
    const fa = 255;

    const w = canvas.width;
    const h = canvas.height;
    const imgData = context.getImageData(0, 0, w, h);
    const data = imgData.data;

    const floodSeed = (sx: number, sy: number): number => {
      if (sx < 0 || sy < 0 || sx >= w || sy >= h) return 0;
      const baseIdx = (sy * w + sx) * 4;
      const tr = data[baseIdx];
      const tg = data[baseIdx + 1];
      const tb = data[baseIdx + 2];
      const ta = data[baseIdx + 3];
      if (tr === fr && tg === fg && tb === fb && ta === fa) return 0;

      const visited = new Uint8Array(w * h);
      const queue = [sy * w + sx];
      visited[sy * w + sx] = 1;
      let head = 0;
      let filled = 0;

      while (head < queue.length) {
        const pos = queue[head++];
        const idx = pos * 4;
        if (
          data[idx] !== tr ||
          data[idx + 1] !== tg ||
          data[idx + 2] !== tb ||
          data[idx + 3] !== ta
        ) {
          continue;
        }
        data[idx] = fr;
        data[idx + 1] = fg;
        data[idx + 2] = fb;
        data[idx + 3] = fa;
        filled++;

        const px = pos % w;
        const py = (pos - px) / w;
        if (px > 0 && !visited[pos - 1]) {
          visited[pos - 1] = 1;
          queue.push(pos - 1);
        }
        if (px + 1 < w && !visited[pos + 1]) {
          visited[pos + 1] = 1;
          queue.push(pos + 1);
        }
        if (py > 0 && !visited[pos - w]) {
          visited[pos - w] = 1;
          queue.push(pos - w);
        }
        if (py + 1 < h && !visited[pos + w]) {
          visited[pos + w] = 1;
          queue.push(pos + w);
        }
      }
      return filled;
    };

    let filledCount = floodSeed(startX, startY);
    if (mirrorSymmetry) {
      const mirrored = mirrorGridCell(startX, startY, w, h, mirrorAxis);
      if (mirrored.col !== startX || mirrored.row !== startY) {
        filledCount += floodSeed(mirrored.col, mirrored.row);
      }
    }

    if (filledCount === 0) {
      setStatusMessage('Connected pixels already match selected color.');
      return;
    }

    context.putImageData(imgData, 0, 0);
    imageStrokeDirtyRef.current = true;
    commitImageEdit(
      `Filled ${filledCount} pixel${filledCount === 1 ? '' : 's'} with ${normalized.toUpperCase()}${
        mirrorSymmetry ? ' (+ mirrored)' : ''
      } in "${selectedImageSprite.key}".`
    );
  };

  const applyImageToolAt = (
    event: React.PointerEvent<HTMLCanvasElement>,
    isPointerDown: boolean
  ) => {
    if (!selectedImageSprite || !imageReady) return;
    const { canvas, x, y } = getCanvasPixelCoords(event);
    setHoverImagePixel({ x, y });
    if (activeTool === 'select' || activeTool === 'eyedropper' || activeTool === 'fill') return;
    const isPressed = isPointerDown || (event.buttons & 1) !== 0;
    if (!isPressed) return;
    const context = canvas.getContext('2d');
    if (!context) {
      setStatusMessage('Could not edit sprite: canvas rendering is unavailable.');
      return;
    }

    if (activeTool === 'eraser') {
      context.clearRect(x, y, 1, 1);
      if (mirrorSymmetry) {
        const mirrored = mirrorGridCell(x, y, canvas.width, canvas.height, mirrorAxis);
        context.clearRect(mirrored.col, mirrored.row, 1, 1);
      }
    } else {
      context.fillStyle = imageColor;
      context.fillRect(x, y, 1, 1);
      if (mirrorSymmetry) {
        const mirrored = mirrorGridCell(x, y, canvas.width, canvas.height, mirrorAxis);
        context.fillRect(mirrored.col, mirrored.row, 1, 1);
      }
    }
    imageStrokeDirtyRef.current = true;
    event.preventDefault();
  };

  const handleImagePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!selectedImageSprite || !imageReady) return;
    if (event.button === 2 && activeTool === 'brush') {
      const { canvas, x, y } = getCanvasPixelCoords(event);
      setHoverImagePixel({ x, y });
      pickImageColorAt(canvas, x, y, false);
      event.preventDefault();
      return;
    }
    if (event.button !== 0) return;
    if (activeTool === 'eyedropper') {
      const { canvas, x, y } = getCanvasPixelCoords(event);
      setHoverImagePixel({ x, y });
      pickImageColorAt(canvas, x, y, true);
      event.preventDefault();
      return;
    }
    if (activeTool === 'fill') {
      const { canvas, x, y } = getCanvasPixelCoords(event);
      setHoverImagePixel({ x, y });
      floodFillImageCanvasAt(canvas, x, y);
      event.preventDefault();
      return;
    }
    if (activeTool === 'select') {
      const { canvas, x, y } = getCanvasPixelCoords(event);
      setHoverImagePixel({ x, y });
      if (event.pointerType === 'touch' && onStartTouchPan) {
        onStartTouchPan(event.clientX, event.clientY, event.pointerId, undefined, () => {
          setSelectedPixelArea(null);
          pickImageColorAt(canvas, x, y, false);
        });
        return;
      }
      event.currentTarget.setPointerCapture(event.pointerId);
      imageSelectionDragRef.current = { x, y };
      setImageSelectionBox({ x1: x, y1: y, x2: x, y2: y });
      setSelectedPixelArea(null);
      event.preventDefault();
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    applyImageToolAt(event, true);
  };

  const handleImagePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (activeTool === 'select' || activeTool === 'eyedropper' || activeTool === 'fill') {
      if (!selectedImageSprite || !imageReady) return;
      const { x, y } = getCanvasPixelCoords(event);
      setHoverImagePixel({ x, y });
      const start = activeTool === 'select' ? imageSelectionDragRef.current : null;
      if (start) {
        setImageSelectionBox({ x1: start.x, y1: start.y, x2: x, y2: y });
      }
      return;
    }
    applyImageToolAt(event, false);
  };

  const handleImagePointerUp = (event?: React.PointerEvent<HTMLCanvasElement>) => {
    if (event && event.button !== 0) return;
    if (activeTool === 'select' && imageSelectionDragRef.current) {
      const start = imageSelectionDragRef.current;
      imageSelectionDragRef.current = null;
      const end =
        event && selectedImageSprite && imageReady
          ? getCanvasPixelCoords(event)
          : {
              x: imageSelectionBox?.x2 ?? start.x,
              y: imageSelectionBox?.y2 ?? start.y,
            };
      setImageSelectionBox(null);
      const x1 = Math.min(start.x, end.x);
      const x2 = Math.max(start.x, end.x);
      const y1 = Math.min(start.y, end.y);
      const y2 = Math.max(start.y, end.y);
      if (x1 === x2 && y1 === y2) {
        setSelectedPixelArea(null);
        const canvas = imageCanvasRef.current;
        const context = canvas?.getContext('2d');
        if (context) {
          const [r, g, b, alpha] = context.getImageData(x1, y1, 1, 1).data;
          const hex = rgbToHex(r, g, b);
          setInspectedPixel({ x: x1, y: y1, color: hex, alpha });
          if (alpha > 0) {
            selectPaletteColor(hex, false);
            setStatusMessage(`Picked ${hex} at pixel (${x1}, ${y1}).`);
          } else {
            setStatusMessage(`Selected transparent pixel (${x1}, ${y1}).`);
          }
        }
      } else {
        setSelectedPixelArea({ x1, y1, x2, y2 });
        setStatusMessage(`Selected pixel area: ${x2 - x1 + 1} × ${y2 - y1 + 1}.`);
      }
      return;
    }
    if (imageStrokeDirtyRef.current) {
      commitImageEdit();
    }
  };

  const applyPixelArea = (clear: boolean) => {
    const canvas = imageCanvasRef.current;
    if (!canvas || !selectedImageSprite || !imageReady || !selectedPixelArea) return;
    const context = canvas.getContext('2d');
    if (!context) {
      setStatusMessage('Could not edit sprite: canvas rendering is unavailable.');
      return;
    }
    const w = selectedPixelArea.x2 - selectedPixelArea.x1 + 1;
    const h = selectedPixelArea.y2 - selectedPixelArea.y1 + 1;
    if (clear) {
      context.clearRect(selectedPixelArea.x1, selectedPixelArea.y1, w, h);
    } else {
      context.fillStyle = imageColor;
      context.fillRect(selectedPixelArea.x1, selectedPixelArea.y1, w, h);
    }
    if (mirrorSymmetry) {
      if (!clear) context.fillStyle = imageColor;
      for (let py = selectedPixelArea.y1; py <= selectedPixelArea.y2; py++) {
        for (let px = selectedPixelArea.x1; px <= selectedPixelArea.x2; px++) {
          const mirrored = mirrorGridCell(px, py, canvas.width, canvas.height, mirrorAxis);
          if (clear) context.clearRect(mirrored.col, mirrored.row, 1, 1);
          else context.fillRect(mirrored.col, mirrored.row, 1, 1);
        }
      }
    }
    commitImageEdit(
      `${clear ? 'Cleared' : `Filled with ${imageColor.toUpperCase()}`} ${w} × ${h} px${
        mirrorSymmetry ? ' (+ mirrored)' : ''
      } in "${selectedImageSprite.key}" and saved to map.`
    );
  };

  const handleClearImageSprite = () => {
    const targetKeys =
      selectedImageSpriteKeys.length > 0
        ? selectedImageSpriteKeys
        : selectedImageSprite
          ? [selectedImageSprite.key]
          : [];
    if (targetKeys.length === 0) return;

    if (targetKeys.length === 1 && selectedImageSprite?.key === targetKeys[0]) {
      const canvas = imageCanvasRef.current;
      if (!canvas || !imageReady) return;
      const context = canvas.getContext('2d');
      if (!context) {
        setStatusMessage('Could not clear sprite: canvas rendering is unavailable.');
        return;
      }
      context.clearRect(0, 0, canvas.width, canvas.height);
      commitImageEdit(`Cleared "${selectedImageSprite.key}" and saved to map.`);
      return;
    }

    const prevCustomSprites = { ...latestCustomSpritesRef.current };
    const nextCustomSprites = { ...prevCustomSprites };
    let clearedCount = 0;
    for (const key of targetKeys) {
      const sp = atlasManifest.sprites.find((s) => s.key === key);
      if (!sp) continue;
      const off = document.createElement('canvas');
      off.width = sp.w;
      off.height = sp.h;
      nextCustomSprites[key] = off.toDataURL('image/png');
      clearedCount++;
    }
    if (clearedCount === 0) return;
    setImageUndoStack((prev) => [
      ...prev.slice(-29),
      {
        spriteKey: selectedImageSprite?.key ?? targetKeys[0],
        selectedSpriteKeys: [...targetKeys],
        customSprites: prevCustomSprites,
      },
    ]);
    setImageRedoStack([]);
    latestCustomSpritesRef.current = nextCustomSprites;
    setCustomSprites(nextCustomSprites);
    setImageReloadNonce((n) => n + 1);
    setStatusMessage(`Cleared ${clearedCount} selected sprites.`);
  };

  const handleRevertImageSprite = () => {
    const targetKeys =
      selectedImageSpriteKeys.length > 0
        ? selectedImageSpriteKeys
        : selectedImageSprite
          ? [selectedImageSprite.key]
          : [];
    const editableKeys = targetKeys.filter((k) => Boolean(latestCustomSpritesRef.current[k]));
    if (editableKeys.length === 0) return;
    const prevCustomSprites = { ...latestCustomSpritesRef.current };
    const nextCustomSprites = { ...prevCustomSprites };
    for (const key of editableKeys) {
      delete nextCustomSprites[key];
    }
    setImageUndoStack((prev) => [
      ...prev.slice(-29),
      {
        spriteKey: selectedImageSprite?.key ?? editableKeys[0],
        selectedSpriteKeys: [...targetKeys],
        customSprites: prevCustomSprites,
      },
    ]);
    setImageRedoStack([]);
    latestCustomSpritesRef.current = nextCustomSprites;
    setCustomSprites(nextCustomSprites);
    setImageReloadNonce((n) => n + 1);
    setStatusMessage(
      editableKeys.length === 1
        ? `Reverted "${editableKeys[0]}" to default sprite.`
        : `Reverted ${editableKeys.length} selected sprites to defaults.`
    );
  };

  const handleFlipBatchHorizontal = async () => {
    const targetKeys =
      selectedImageSpriteKeys.length > 0
        ? selectedImageSpriteKeys
        : selectedImageSprite
          ? [selectedImageSprite.key]
          : [];
    if (targetKeys.length === 0) return;
    if (imageStrokeDirtyRef.current) commitImageEdit();

    const prevCustomSprites = { ...latestCustomSpritesRef.current };
    const nextCustomSprites = { ...prevCustomSprites };
    let flippedCount = 0;

    for (const key of targetKeys) {
      const sp = atlasManifest.sprites.find((s) => s.key === key);
      if (!sp) continue;
      const src = prevCustomSprites[key] ?? getSpriteDataUrl(key);
      if (!src) continue;
      const img = await new Promise<HTMLImageElement | null>((resolve) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => resolve(null);
        el.src = src;
      });
      if (!img) continue;
      const cv = document.createElement('canvas');
      cv.width = sp.w;
      cv.height = sp.h;
      const ctx = cv.getContext('2d');
      if (!ctx) continue;
      ctx.imageSmoothingEnabled = false;
      ctx.translate(sp.w, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(img, 0, 0, sp.w, sp.h);
      nextCustomSprites[key] = cv.toDataURL('image/png');
      flippedCount++;
    }

    if (flippedCount === 0) return;
    setImageUndoStack((prev) => [
      ...prev.slice(-29),
      {
        spriteKey: selectedImageSprite?.key ?? targetKeys[0],
        selectedSpriteKeys: [...targetKeys],
        customSprites: prevCustomSprites,
      },
    ]);
    setImageRedoStack([]);
    latestCustomSpritesRef.current = nextCustomSprites;
    setCustomSprites(nextCustomSprites);
    setImageReloadNonce((n) => n + 1);
    setStatusMessage(
      flippedCount === 1
        ? `Flipped "${targetKeys[0]}" horizontally.`
        : `Flipped ${flippedCount} selected sprites horizontally.`
    );
  };

  const handleExportImage = () => {
    if (!selectedImageSprite || !imageReady) return;
    const dataUrl = imageStrokeDirtyRef.current
      ? commitImageEdit()
      : imageCanvasRef.current?.toDataURL('image/png') ??
        customSprites[selectedImageSprite.key] ??
        getSpriteDataUrl(selectedImageSprite.key);
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${selectedImageSprite.key}.png`;
    link.click();
    setStatusMessage(`Exported ${selectedImageSprite.key}.png.`);
  };

  const handleExportSpriteCollection = async () => {
    const currentSprite = imageStrokeDirtyRef.current ? commitImageEdit() : null;
    const overrides =
      currentSprite && selectedImageSprite
        ? { ...customSprites, [selectedImageSprite.key]: currentSprite }
        : { ...customSprites };
    const result = await exportSpriteCollectionSheet({
      manifest: atlasManifest,
      overrides,
      drawGuides: true,
    });
    if (result.ok === false) {
      setStatusMessage(`Could not export the sprite collection: ${result.reason}`);
      return;
    }
    const fileName =
      activeCollection === 'game' ? 'game-sprite-collection.png' : 'empty-sprite-collection.png';
    const link = document.createElement('a');
    link.href = result.dataUrl;
    link.download = fileName;
    link.click();
    setStatusMessage(`Exported ${fileName} with fixed-grid layout.`);
  };

  const handleExportSelectedSheet = async () => {
    const targetKeys = new Set(
      selectedImageSpriteKeys.length > 0
        ? selectedImageSpriteKeys
        : selectedImageSprite
          ? [selectedImageSprite.key]
          : []
    );
    const chosen = atlasManifest.sprites.filter((s) => targetKeys.has(s.key));
    if (chosen.length === 0) return;
    const currentSprite = imageStrokeDirtyRef.current ? commitImageEdit() : null;
    const overrides =
      currentSprite && selectedImageSprite
        ? { ...customSprites, [selectedImageSprite.key]: currentSprite }
        : { ...customSprites };
    const packed = packSpritesFixedGrid(
      chosen.map((s) => ({
        key: s.key,
        category: s.category,
        w: s.w,
        h: s.h,
        autotileGroup: s.autotileGroup,
        autotileSlot: s.autotileSlot,
      })),
      {
        ...atlasManifest.grid,
        cols: Math.min(atlasManifest.grid.cols, Math.max(1, chosen.length)),
      },
      autotileSets
    );
    const result = await exportSpriteCollectionSheet({
      manifest: packed,
      overrides,
      drawGuides: true,
    });
    if (result.ok === false) {
      setStatusMessage(`Could not export selected sprites sheet: ${result.reason}`);
      return;
    }
    const link = document.createElement('a');
    link.href = result.dataUrl;
    link.download = `selected-sprites-${chosen.length}.png`;
    link.click();
    setStatusMessage(`Exported selected ${chosen.length} sprites to PNG sheet.`);
  };

  const focusSingleCollectionSprite = (key: string) => {
    const ownerEntry = Object.entries(imageLayerStacks).find(([, stack]) =>
      stack.some((layer) => layer.spriteKey === key)
    );
    if (ownerEntry) {
      const [rootKey, stack] = ownerEntry;
      const targetLayer = stack.find((layer) => layer.spriteKey === key);
      setImageWorkspaceKey(rootKey);
      if (targetLayer) {
        setActiveImageLayerIds((curr) => ({ ...curr, [rootKey]: targetLayer.id }));
      }
    } else {
      setImageWorkspaceKey(key);
    }
    setSelectedImageSpriteKey(key);
  };

  const handleSetSelectedSpriteKeys = (keys: string[], activeKey?: string) => {
    const valid = Array.from(new Set(keys)).filter((k) =>
      atlasManifest.sprites.some((s) => s.key === k)
    );
    if (valid.length === 0) return;
    const primary = activeKey && valid.includes(activeKey) ? activeKey : valid[0];
    setSelectedImageSpriteKeys(valid);
    focusSingleCollectionSprite(primary);
    setStatusMessage(
      valid.length > 1
        ? `Selected ${valid.length} sprites (active: "${primary}").`
        : `Selected sprite "${primary}".`
    );
  };

  const handleSelectCollectionSprite = (
    key: string,
    opts?: { toggle?: boolean; range?: boolean; orderedKeys?: string[] }
  ) => {
    const allOrder =
      opts?.orderedKeys && opts.orderedKeys.length > 0
        ? opts.orderedKeys
        : atlasManifest.sprites.map((s) => s.key);

    if (opts?.range && selectedImageSprite && allOrder.includes(key)) {
      const anchorIdx = allOrder.indexOf(selectedImageSprite.key);
      const targetIdx = allOrder.indexOf(key);
      if (anchorIdx !== -1 && targetIdx !== -1) {
        const start = Math.min(anchorIdx, targetIdx);
        const end = Math.max(anchorIdx, targetIdx);
        const rangeKeys = allOrder.slice(start, end + 1);
        const merged = Array.from(new Set([...selectedImageSpriteKeys, ...rangeKeys]));
        setSelectedImageSpriteKeys(merged);
        focusSingleCollectionSprite(key);
        setStatusMessage(`Selected ${merged.length} sprites (active: "${key}").`);
        return;
      }
    }

    if (opts?.toggle) {
      const current = new Set(selectedImageSpriteKeys);
      if (selectedImageSprite?.key) current.add(selectedImageSprite.key);
      if (current.has(key)) {
        if (current.size > 1) {
          current.delete(key);
          const nextArr = Array.from(current);
          setSelectedImageSpriteKeys(nextArr);
          if (selectedImageSprite?.key === key) {
            focusSingleCollectionSprite(nextArr[0]);
          }
          setStatusMessage(`${nextArr.length} sprite${nextArr.length === 1 ? '' : 's'} selected.`);
        }
      } else {
        current.add(key);
        const nextArr = Array.from(current);
        setSelectedImageSpriteKeys(nextArr);
        focusSingleCollectionSprite(key);
        setStatusMessage(`Selected ${nextArr.length} sprites (active: "${key}").`);
      }
      return;
    }

    setSelectedImageSpriteKeys([key]);
    focusSingleCollectionSprite(key);
  };

  const handleSelectImageLayer = (layerId: string) => {
    if (imageStrokeDirtyRef.current) commitImageEdit();
    const layer = currentImageLayers.find((l) => l.id === layerId);
    if (!layer) return;
    setActiveImageLayerIds((curr) => ({ ...curr, [imageWorkspaceKey]: layerId }));
    setSelectedImageSpriteKey(layer.spriteKey);
    setStatusMessage(`Active layer: "${layer.spriteKey}".`);
  };

  const handleAddImageLayer = () => {
    if (imageStrokeDirtyRef.current) commitImageEdit();
    const rootSprite =
      atlasManifest.sprites.find((s) => s.key === imageWorkspaceKey) ?? selectedImageSprite;
    if (!rootSprite) return;
    let index = currentImageLayers.length;
    let candidate = `${imageWorkspaceKey}_layer_${index}`;
    while (atlasManifest.sprites.some((s) => s.key === candidate)) {
      index++;
      candidate = `${imageWorkspaceKey}_layer_${index}`;
    }
    const created = handleCreateCollectionSprite({
      key: candidate,
      category: rootSprite.category,
      w: rootSprite.w,
      h: rootSprite.h,
    });
    if (!created.ok) {
      setStatusMessage(created.error ?? 'Could not create layer sprite.');
      return;
    }
    const newLayer: ImageSpriteLayer = {
      id: `layer-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      spriteKey: candidate,
      visible: true,
      opacity: 1,
    };
    const nextStack = [...currentImageLayers, newLayer];
    setImageLayerStacks((curr) => ({ ...curr, [imageWorkspaceKey]: nextStack }));
    setActiveImageLayerIds((curr) => ({ ...curr, [imageWorkspaceKey]: newLayer.id }));
    setSelectedImageSpriteKey(candidate);
    setStatusMessage(`Added sprite layer "${candidate}".`);
  };

  const handleToggleImageLayerVisibility = (layerId: string) => {
    const nextStack = currentImageLayers.map((l) =>
      l.id === layerId ? { ...l, visible: !l.visible } : l
    );
    setImageLayerStacks((curr) => ({ ...curr, [imageWorkspaceKey]: nextStack }));
  };

  const handleRenameImageLayer = (layerId: string, name: string) => {
    const nextStack = currentImageLayers.map((l) =>
      l.id === layerId ? { ...l, name } : l
    );
    setImageLayerStacks((curr) => ({ ...curr, [imageWorkspaceKey]: nextStack }));
  };

  const handleChangeImageLayerOpacity = (layerId: string, opacity: number) => {
    const clamped = Math.max(0.1, Math.min(1, opacity));
    const nextStack = currentImageLayers.map((l) =>
      l.id === layerId ? { ...l, opacity: clamped } : l
    );
    setImageLayerStacks((curr) => ({ ...curr, [imageWorkspaceKey]: nextStack }));
  };

  const handleMoveImageLayer = (layerId: string, direction: 'up' | 'down') => {
    const idx = currentImageLayers.findIndex((l) => l.id === layerId);
    if (idx < 0) return;
    const swapIdx = direction === 'up' ? idx + 1 : idx - 1;
    if (swapIdx < 0 || swapIdx >= currentImageLayers.length) return;
    const nextStack = [...currentImageLayers];
    const [item] = nextStack.splice(idx, 1);
    nextStack.splice(swapIdx, 0, item);
    setImageLayerStacks((curr) => ({ ...curr, [imageWorkspaceKey]: nextStack }));
    setStatusMessage(`Moved layer "${item.spriteKey}" ${direction}.`);
  };

  const handleDeleteImageLayer = (layerId: string) => {
    if (currentImageLayers.length <= 1) return;
    const target = currentImageLayers.find((l) => l.id === layerId);
    if (!target) return;
    const remaining = currentImageLayers.filter((l) => l.id !== layerId);
    setImageLayerStacks((curr) => ({ ...curr, [imageWorkspaceKey]: remaining }));
    const nextActive = remaining[remaining.length - 1];
    if (nextActive) {
      setActiveImageLayerIds((curr) => ({ ...curr, [imageWorkspaceKey]: nextActive.id }));
      setSelectedImageSpriteKey(nextActive.spriteKey);
    }
    if (target.spriteKey !== imageWorkspaceKey && atlasManifest.sprites.length > 1) {
      handleDeleteCollectionSprite(target.spriteKey);
    }
    setStatusMessage(`Deleted sprite layer "${target.spriteKey}".`);
  };

  const handleMergeVisibleImageLayers = async () => {
    if (currentImageLayers.length <= 1) return;
    if (imageStrokeDirtyRef.current) commitImageEdit();
    const rootSprite =
      atlasManifest.sprites.find((s) => s.key === imageWorkspaceKey) ?? selectedImageSprite;
    if (!rootSprite) return;
    const baseLayer = currentImageLayers[0];
    const canvas = document.createElement('canvas');
    canvas.width = rootSprite.w;
    canvas.height = rootSprite.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;

    for (const layer of currentImageLayers) {
      if (!layer.visible) continue;
      const src =
        latestCustomSpritesRef.current[layer.spriteKey] ?? getSpriteDataUrl(layer.spriteKey);
      if (!src) continue;
      const img = await new Promise<HTMLImageElement | null>((resolve) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => resolve(null);
        el.src = src;
      });
      if (!img) continue;
      ctx.save();
      ctx.globalAlpha = layer.opacity;
      ctx.drawImage(img, 0, 0, rootSprite.w, rootSprite.h);
      ctx.restore();
    }

    const mergedUrl = canvas.toDataURL('image/png');
    const prevCustomSprites = { ...latestCustomSpritesRef.current };
    const nextCustomSprites = { ...prevCustomSprites, [baseLayer.spriteKey]: mergedUrl };
    const mergedAwayKeys = new Set(currentImageLayers.slice(1).map((l) => l.spriteKey));
    for (const k of mergedAwayKeys) {
      delete nextCustomSprites[k];
    }
    latestCustomSpritesRef.current = nextCustomSprites;
    setCustomSprites(nextCustomSprites);
    const remainingSprites = atlasManifest.sprites.filter(
      (s) => s.key === baseLayer.spriteKey || !mergedAwayKeys.has(s.key)
    );
    setAtlasManifest(
      packSpritesFixedGrid(
        remainingSprites.map((s) => ({
          key: s.key,
          category: s.category,
          w: s.w,
          h: s.h,
          autotileGroup: s.autotileGroup,
          autotileSlot: s.autotileSlot,
        })),
        atlasManifest.grid,
        autotileSets
      )
    );
    setImageLayerStacks((curr) => ({
      ...curr,
      [imageWorkspaceKey]: [{ ...baseLayer, visible: true, opacity: 1 }],
    }));
    setActiveImageLayerIds((curr) => ({ ...curr, [imageWorkspaceKey]: baseLayer.id }));
    setSelectedImageSpriteKey(baseLayer.spriteKey);
    setImageReloadNonce((n) => n + 1);
    setStatusMessage(`Merged visible layers into "${baseLayer.spriteKey}".`);
  };

  return {
    selectPaletteColor,
    handleAddPaletteColor,
    handleRemovePaletteColor,
    commitImageEdit,
    handleImagePointerDown,
    handleImagePointerMove,
    handleImagePointerUp,
    applyPixelArea,
    handleClearImageSprite,
    handleRevertImageSprite,
    handleFlipBatchHorizontal,
    handleExportImage,
    handleExportSpriteCollection,
    handleExportSelectedSheet,
    handleSelectCollectionSprite,
    handleSetSelectedSpriteKeys,
    handleSelectImageLayer,
    handleAddImageLayer,
    handleToggleImageLayerVisibility,
    handleRenameImageLayer,
    handleChangeImageLayerOpacity,
    handleMoveImageLayer,
    handleDeleteImageLayer,
    handleMergeVisibleImageLayers,
  };
}
