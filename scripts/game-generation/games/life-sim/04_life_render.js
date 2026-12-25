// Sunny Life — 04_life_render.js
// Upgraded 16-bit SNES/Genesis renderer: multi-layered parallax sky with sunbeams,
// isometric Sunny Town hub, side-by-side horizontal room sliding, wall decor,
// layered outfits/accessories/hats/held items, doorway chevrons, and pagination dots.
(function () {
  var NS = (globalThis.__lifeSim = globalThis.__lifeSim || {});

  function drawParallaxSky(ctx, w, h, time, topCol, botCol, isIndoor) {
    var grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, topCol);
    grad.addColorStop(1, botCol);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Warm golden sun with soft pulsing halo (outdoor town)
    if (!isIndoor) {
      var sunX = w * 0.82;
      var sunY = h * 0.16;
      var pulse = 1 + Math.sin(time * 1.6) * 0.05;
      ctx.fillStyle = 'rgba(255, 240, 140, 0.22)';
      ctx.beginPath();
      ctx.arc(sunX, sunY, Math.min(w, h) * 0.11 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff5b5';
      ctx.beginPath();
      ctx.arc(sunX, sunY, Math.min(w, h) * 0.055, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fffdf7';
      ctx.beginPath();
      ctx.arc(sunX, sunY, Math.min(w, h) * 0.036, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle 16-bit sky dither stripes
    ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
    var bandH = isIndoor ? 8 : 12;
    for (var y = Math.floor(h * 0.24); y < Math.floor(h * 0.62); y += bandH * 2) {
      ctx.fillRect(0, y, w, bandH);
    }

    // Drifting clouds (slow parallax layer)
    var cloudCount = isIndoor ? 3 : 7;
    ctx.fillStyle = 'rgba(255, 252, 244, 0.92)';
    for (var i = 0; i < cloudCount; i++) {
      var speed = 7 + (i % 3) * 4;
      var cw = (isIndoor ? 46 : 92) + (i % 2) * 30;
      var ch = Math.round(cw * 0.34);
      var cx = ((i * (w / cloudCount) + time * speed) % (w + cw * 1.5)) - cw * 0.75;
      var cy = h * (isIndoor ? 0.16 + (i % 2) * 0.18 : 0.07 + (i % 3) * 0.055);
      ctx.fillRect(Math.round(cx), Math.round(cy + ch * 0.35), Math.round(cw), Math.round(ch * 0.65));
      ctx.fillRect(Math.round(cx + cw * 0.18), Math.round(cy), Math.round(cw * 0.42), Math.round(ch * 0.6));
      ctx.fillRect(Math.round(cx + cw * 0.5), Math.round(cy + ch * 0.15), Math.round(cw * 0.34), Math.round(ch * 0.5));
    }

    if (isIndoor) return;

    // Distant mountain range silhouette
    ctx.fillStyle = '#8ec9ba';
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (var mx = 0; mx <= w + 60; mx += 60) {
      var my = h * 0.34 + Math.sin(mx * 0.0042 + 0.6) * 34 + Math.cos(mx * 0.009) * 16;
      ctx.lineTo(mx, my);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Far pastel hills parallax
    ctx.fillStyle = '#9fd8a8';
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (var x = 0; x <= w + 40; x += 40) {
      var hy = h * 0.42 + Math.sin((x + time * 5) * 0.0065) * 22 + Math.cos(x * 0.013) * 12;
      ctx.lineTo(x, hy);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Mid-ground rolling meadow hills with SNES rim
    ctx.fillStyle = '#73c183';
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (var x2 = 0; x2 <= w + 32; x2 += 32) {
      var hy2 = h * 0.50 + Math.sin((x2 + time * 10) * 0.009 + 1.4) * 18;
      ctx.lineTo(x2, hy2);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Distant silhouette bushes/trees
    ctx.fillStyle = '#5ca974';
    for (var b = 0; b < 14; b++) {
      var bx = (b / 13) * w;
      var by = h * 0.56 + Math.sin(b * 1.9) * 8;
      ctx.fillRect(Math.round(bx - 18), Math.round(by), 36, 26);
      ctx.fillRect(Math.round(bx - 10), Math.round(by - 10), 20, 12);
    }
  }

  function drawTownHub(api, ctx, w, h, st) {
    drawParallaxSky(ctx, w, h, st.time, '#5fb6f0', '#fff0c4', false);

    var rowsData = NS.TOWN_TILE_ROWS;
    var cols = rowsData[0].length;
    var rows = rowsData.length;
    var tileW = Math.min(w * 0.095, h * 0.145);
    var tileH = tileW * 0.52;
    var originX = w * 0.5;
    var originY = h * 0.28;

    function iso(col, row) {
      return {
        x: originX + (col - row) * (tileW * 0.5),
        y: originY + (col + row) * (tileH * 0.5),
      };
    }

    // Floating island earth slab underneath the isometric town
    var bottomPt = iso(cols - 0.5, rows - 0.5);
    var leftPt = iso(-0.5, rows - 0.5);
    var rightPt = iso(cols - 0.5, -0.5);
    ctx.fillStyle = '#8b5c4a';
    ctx.beginPath();
    ctx.moveTo(leftPt.x, leftPt.y + tileH * 0.5);
    ctx.lineTo(bottomPt.x, bottomPt.y + tileH * 0.5);
    ctx.lineTo(bottomPt.x, bottomPt.y + tileH * 0.5 + tileH * 0.78);
    ctx.lineTo(leftPt.x, leftPt.y + tileH * 0.5 + tileH * 0.78);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#653e34';
    ctx.beginPath();
    ctx.moveTo(bottomPt.x, bottomPt.y + tileH * 0.5);
    ctx.lineTo(rightPt.x, rightPt.y + tileH * 0.5);
    ctx.lineTo(rightPt.x, rightPt.y + tileH * 0.5 + tileH * 0.78);
    ctx.lineTo(bottomPt.x, bottomPt.y + tileH * 0.5 + tileH * 0.78);
    ctx.closePath();
    ctx.fill();

    // Grass overhang rim on slab
    ctx.strokeStyle = '#3f994a';
    ctx.lineWidth = Math.max(4, tileH * 0.14);
    ctx.beginPath();
    ctx.moveTo(leftPt.x, leftPt.y + tileH * 0.52);
    ctx.lineTo(bottomPt.x, bottomPt.y + tileH * 0.52);
    ctx.lineTo(rightPt.x, rightPt.y + tileH * 0.52);
    ctx.stroke();

    // Isometric ground tiles
    for (var r = 0; r < rows; r++) {
      var line = rowsData[r];
      for (var c = 0; c < cols; c++) {
        var ch = line.charAt(c);
        var pt = iso(c, r);
        var key = (c + r) % 2 === 0 ? 'iso_grass_a' : 'iso_grass_b';
        if (ch === 'f') key = 'iso_flower';
        else if (ch === 'r') key = 'iso_road';
        else if (ch === 'p') key = 'iso_plaza';
        else if (ch === 'w') key = (Math.floor(st.time * 2.5) + c) % 2 === 0 ? 'iso_water_a' : 'iso_water_b';
        api.drawSprite(ctx, key, pt.x, pt.y + tileH * 0.25, tileW * 1.05, tileH * 1.15, true);
      }
    }

    var drawables = [];
    for (var i = 0; i < NS.TOWN_DECOR.length; i++) {
      var d = NS.TOWN_DECOR[i];
      var dpt = iso(d.col, d.row);
      var sp = d.sprite;
      if (d.animated === 'fountain') {
        sp = Math.floor(st.time * 4) % 2 === 0 ? 'deco_fountain_0' : 'deco_fountain_1';
      }
      drawables.push({
        depth: d.col + d.row,
        kind: 'decor',
        sprite: sp,
        x: dpt.x,
        y: dpt.y,
        w: tileW * 0.96 * d.scale,
        h: tileW * 0.96 * d.scale,
      });
    }

    // Little animated citizens strolling around the fountain plaza!
    var strollA = st.time * 0.7;
    var avPts = [
      { sprite: Math.floor(st.time * 3.5) % 2 === 0 ? 'avatar_mimi_0' : 'avatar_mimi_1', col: 4.5 + Math.cos(strollA) * 1.1, row: 4.2 + Math.sin(strollA) * 0.9 },
      { sprite: Math.floor(st.time * 3.2 + 1) % 2 === 0 ? 'avatar_leo_0' : 'avatar_leo_1', col: 4.5 + Math.cos(strollA + 3.1) * 1.2, row: 4.3 + Math.sin(strollA + 3.1) * 0.8 },
    ];
    for (var ai = 0; ai < avPts.length; ai++) {
      var apt = iso(avPts[ai].col, avPts[ai].row);
      drawables.push({
        depth: avPts[ai].col + avPts[ai].row + 0.15,
        kind: 'citizen',
        sprite: avPts[ai].sprite,
        x: apt.x,
        y: apt.y,
        w: tileW * 0.44,
        h: tileW * 0.58,
      });
    }

    var buildingHits = [];
    for (var j = 0; j < NS.BUILDINGS.length; j++) {
      var b = NS.BUILDINGS[j];
      var bpt = iso(b.col, b.row);
      var hovered = st.hoveredBuildingId === b.id;
      var bob = hovered ? -Math.abs(Math.sin(st.time * 8)) * 7 - 3 : Math.sin(st.time * 2.4 + b.col) * 1.6;
      var bw = tileW * 2.12 * (hovered ? 1.07 : 1);
      var bh = bw;
      drawables.push({
        depth: b.col + b.row + 0.25,
        kind: 'building',
        building: b,
        hovered: hovered,
        sprite: b.sprite,
        x: bpt.x,
        y: bpt.y - tileH * 0.35 + bob,
        w: bw,
        h: bh,
        shadowX: bpt.x,
        shadowY: bpt.y + tileH * 0.22,
      });
      buildingHits.push({
        id: b.id,
        x: bpt.x - bw * 0.44,
        y: bpt.y - bh * 0.72,
        w: bw * 0.88,
        h: bh * 0.82,
      });
    }

    drawables.sort(function (a, b) {
      return a.depth - b.depth;
    });
    for (var k = 0; k < drawables.length; k++) {
      var dr = drawables[k];
      if (dr.kind === 'building') {
        ctx.fillStyle = 'rgba(42, 31, 54, 0.26)';
        ctx.beginPath();
        ctx.ellipse(dr.shadowX, dr.shadowY, dr.w * 0.38, tileH * 0.33, 0, 0, Math.PI * 2);
        ctx.fill();
        if (dr.hovered) {
          ctx.strokeStyle = 'rgba(255, 240, 130, 0.9)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.ellipse(dr.shadowX, dr.shadowY, dr.w * 0.42, tileH * 0.37, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        api.drawSprite(ctx, dr.sprite, dr.x, dr.y, dr.w, dr.h, true);

        var labelY = dr.y - dr.h * 0.48;
        var labelText = dr.building.shortLabel + ' · ' + dr.building.rooms.length;
        ctx.font = 'bold ' + Math.max(11, Math.round(tileW * 0.155)) + 'px "Silkscreen", monospace';
        var tw = ctx.measureText(labelText).width;
        var padX = 10;
        var boxH = 22;
        ctx.fillStyle = dr.hovered ? dr.building.accent : '#fff7e8';
        ctx.strokeStyle = '#3a2238';
        ctx.lineWidth = 2.5;
        ctx.fillRect(Math.round(dr.x - tw / 2 - padX), Math.round(labelY - boxH / 2), Math.round(tw + padX * 2), boxH);
        ctx.strokeRect(Math.round(dr.x - tw / 2 - padX), Math.round(labelY - boxH / 2), Math.round(tw + padX * 2), boxH);
        ctx.fillStyle = dr.hovered ? '#fffdf7' : '#3a2238';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(labelText, Math.round(dr.x), Math.round(labelY + 1));
      } else {
        ctx.fillStyle = 'rgba(42, 31, 54, 0.20)';
        ctx.beginPath();
        ctx.ellipse(dr.x, dr.y + tileH * 0.2, dr.w * 0.28, tileH * 0.16, 0, 0, Math.PI * 2);
        ctx.fill();
        api.drawSprite(ctx, dr.sprite, dr.x, dr.y - dr.h * 0.16, dr.w, dr.h, true);
      }
    }

    NS.layout = { w: w, h: h, buildingHits: buildingHits, roomX: 0, roomY: 0, roomW: w, roomH: h };
  }

  function renderSingleRoom(api, ctx, st, roomDef, rx, ry, rw, rh, fullW, fullH, isPrimary) {
    var wallH = Math.round(rh * 0.44);
    var floorY = ry + wallH;
    var floorH = rh - wallH;

    // Wall tiles
    var tilePx = Math.max(32, Math.round(rw / 16));
    for (var y = ry; y < floorY; y += tilePx) {
      for (var x = rx; x < rx + rw; x += tilePx) {
        api.drawSprite(ctx, roomDef.wallTile, x, y, Math.min(tilePx, rx + rw - x), Math.min(tilePx, floorY - y), false);
      }
    }

    // Crown molding trim at ceiling
    ctx.fillStyle = roomDef.trimColor;
    ctx.fillRect(rx, ry, rw, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(rx, ry, rw, 3);

    // Parallax windows + diagonal sunlit god-rays
    for (var wi = 0; wi < roomDef.windows.length; wi++) {
      var ww = Math.round(rw * 0.16);
      var wh = Math.round(wallH * 0.56);
      var wx = Math.round(rx + rw * roomDef.windows[wi] - ww / 2);
      var wy = Math.round(ry + wallH * 0.18);
      ctx.save();
      ctx.beginPath();
      ctx.rect(wx, wy, ww, wh);
      ctx.clip();
      drawParallaxSky(ctx, fullW, fullH, st.time, roomDef.skyTop, roomDef.skyBot, true);
      ctx.fillStyle = '#84cc8c';
      ctx.beginPath();
      ctx.ellipse(wx + ww * 0.3, wy + wh * 0.95, ww * 0.55, wh * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = '#3a2238';
      ctx.lineWidth = 4;
      ctx.strokeRect(wx, wy, ww, wh);
      ctx.strokeStyle = '#fff5e1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(wx + ww / 2, wy);
      ctx.lineTo(wx + ww / 2, wy + wh);
      ctx.moveTo(wx, wy + wh / 2);
      ctx.lineTo(wx + ww, wy + wh / 2);
      ctx.stroke();

      // Soft warm sunbeam shaft across floor
      ctx.fillStyle = 'rgba(255, 250, 210, 0.12)';
      ctx.beginPath();
      ctx.moveTo(wx, wy + wh);
      ctx.lineTo(wx + ww, wy + wh);
      ctx.lineTo(wx + ww + rw * 0.08, ry + rh);
      ctx.lineTo(wx + rw * 0.02, ry + rh);
      ctx.closePath();
      ctx.fill();
    }

    // Wall decor (paintings, clocks, banners, shelves)
    if (roomDef.wallDecor) {
      for (var dwi = 0; dwi < roomDef.wallDecor.length; dwi++) {
        var dec = roomDef.wallDecor[dwi];
        var dw = Math.round(rw * dec.w);
        var dh = Math.round(dw * 0.72);
        if (dec.sprite === 'deco_banner') dh = Math.round(dw * 0.36);
        else if (dec.sprite === 'deco_clock') dh = dw;
        api.drawSprite(ctx, dec.sprite, rx + rw * dec.x, ry + rh * dec.y, dw, dh, true);
      }
    }

    // Baseboard trim
    ctx.fillStyle = roomDef.trimColor;
    ctx.fillRect(rx, floorY - 8, rw, 12);
    ctx.fillStyle = '#3a2238';
    ctx.fillRect(rx, floorY - 10, rw, 3);
    ctx.fillRect(rx, floorY + 3, rw, 3);

    // Checker/wood floor tiles
    var floorTile = Math.max(36, Math.round(rw / 14));
    var rowIdx = 0;
    for (var fy = floorY + 6; fy < ry + rh; fy += floorTile) {
      var colIdx = 0;
      for (var fx = rx; fx < rx + rw; fx += floorTile) {
        var fkey = (colIdx + rowIdx) % 2 === 0 ? roomDef.floorA : roomDef.floorB;
        api.drawSprite(ctx, fkey, fx, fy, Math.min(floorTile, rx + rw - fx), Math.min(floorTile, ry + rh - fy), false);
        colIdx++;
      }
      rowIdx++;
    }

    if (roomDef.rugSprite) {
      var rgW = Math.round(rw * 0.36);
      var rgH = Math.round(floorH * 0.42);
      var rgX = Math.round(rx + rw * 0.5 - rgW / 2);
      var rgY = Math.round(floorY + floorH * 0.36 - rgH / 2);
      ctx.fillStyle = 'rgba(42, 31, 54, 0.22)';
      ctx.fillRect(rgX - 4, rgY - 4, rgW + 8, rgH + 8);
      api.drawSprite(ctx, roomDef.rugSprite, rgX, rgY, rgW, rgH, false);
    }

    // Doorway archways indicating horizontal room connections
    var hasLeft = Boolean(NS.getNeighborRoom(roomDef.id, -1));
    var hasRight = Boolean(NS.getNeighborRoom(roomDef.id, 1));
    var isDraggingItem = Boolean(isPrimary && st.drag && st.drag.mode === 'item');
    var archW = 22;
    var archH = Math.round(floorH * 0.46);
    var archY = floorY - Math.round(archH * 0.34);
    if (hasLeft) {
      ctx.fillStyle = isDraggingItem ? 'rgba(255, 224, 92, 0.45)' : 'rgba(58, 34, 56, 0.32)';
      ctx.fillRect(rx + 2, archY, archW, archH);
      ctx.strokeStyle = isDraggingItem ? '#ffe05c' : '#fff5e1';
      ctx.lineWidth = 2;
      ctx.strokeRect(rx + 2, archY, archW, archH);
    }
    if (hasRight) {
      ctx.fillStyle = isDraggingItem ? 'rgba(255, 224, 92, 0.45)' : 'rgba(58, 34, 56, 0.32)';
      ctx.fillRect(rx + rw - archW - 2, archY, archW, archH);
      ctx.strokeStyle = isDraggingItem ? '#ffe05c' : '#fff5e1';
      ctx.lineWidth = 2;
      ctx.strokeRect(rx + rw - archW - 2, archY, archW, archH);
    }

    // Highlight valid drop zones while dragging an item
    if (isDraggingItem && roomDef.zones) {
      for (var zi = 0; zi < roomDef.zones.length; zi++) {
        var zn = roomDef.zones[zi];
        var zx = rx + zn.x * rw;
        var zy = ry + zn.y * rh;
        var pulse = 1 + Math.sin(st.time * 8) * 0.08;
        ctx.strokeStyle = 'rgba(255, 224, 92, 0.9)';
        ctx.lineWidth = 3;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.ellipse(zx, zy, zn.r * rw * 0.55 * pulse, zn.r * rh * 0.28 * pulse, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    var roomState = NS.getRoomState(st, roomDef.id);
    var draggedId = isPrimary && st.drag && st.drag.mode === 'item' && st.drag.roomId === roomDef.id ? st.drag.itemId : null;
    var sorted = roomState.items.slice().sort(function (a, b) {
      if (a.id === draggedId) return 1;
      if (b.id === draggedId) return -1;
      if (Math.abs(a.y - b.y) > 0.015) return a.y - b.y;
      return (a.z || 0) - (b.z || 0);
    });

    var baseUnit = Math.min(rw, rh) * 0.14;
    for (var ii = 0; ii < sorted.length; ii++) {
      var it = sorted[ii];
      var isDragged = it.id === draggedId;
      var isSelected = isPrimary && it.kind === 'avatar' && it.id === st.selectedAvatarId;
      var px = rx + it.x * rw;
      var py = ry + it.y * rh;
      var bobSpeed = it.waveTimer > 0 ? 7.5 : 3.2;
      var bobFrame = Math.floor(st.time * bobSpeed + it.x * 5) % 2;
      var spriteKey = it.sprite;
      if (it.kind === 'avatar') {
        spriteKey = it.sprite.replace(/_[01]$/, '') + '_' + bobFrame;
      } else if (it.kind === 'pet') {
        spriteKey = it.cleanState === 'clean' ? 'pet_' + it.petSpecies + '_' + bobFrame : NS.getPetSprite(it);
      }

      var scaleBoost = isDragged ? 1.14 : 1 + Math.sin(it.bounce * Math.PI) * 0.18;
      var squashX = 1 + Math.sin(it.bounce * Math.PI) * 0.12;
      var squashY = 1 - Math.sin(it.bounce * Math.PI) * 0.09;
      var drawW = baseUnit * (it.scale || 1) * scaleBoost * squashX;
      var drawH = baseUnit * (it.kind === 'avatar' ? 1.32 : 1.0) * (it.scale || 1) * scaleBoost * squashY;
      var liftY = isDragged ? -14 : (it.waveTimer > 0 ? -Math.abs(Math.sin(st.time * 10)) * 5 : 0);

      // Soft contact shadow
      ctx.fillStyle = isDragged ? 'rgba(42, 31, 54, 0.18)' : 'rgba(42, 31, 54, 0.28)';
      ctx.beginPath();
      ctx.ellipse(px, py + drawH * 0.34, drawW * 0.38, Math.max(5, drawH * 0.11), 0, 0, Math.PI * 2);
      ctx.fill();

      // Active character selection ring
      if (isSelected) {
        ctx.strokeStyle = 'rgba(255, 141, 161, 0.95)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(px, py + drawH * 0.34, drawW * 0.44, Math.max(7, drawH * 0.13), 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (it.freshGlow > 0) {
        ctx.strokeStyle = 'rgba(130, 240, 255, 0.85)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(px, py + drawH * 0.05, drawW * 0.48, drawH * 0.48, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      api.drawSprite(ctx, spriteKey, px, py + liftY, drawW, drawH, true);

      // Layered clothes, accessories, hats, and held items!
      if (it.kind === 'avatar') {
        if (it.outfit) {
          api.drawSprite(ctx, it.outfit, px, py + liftY + drawH * 0.13, drawW * 0.66, drawW * 0.56, true);
        }
        if (it.acc) {
          var accOffY = it.acc === 'hat_glasses' ? -drawH * 0.10 : drawH * 0.02;
          api.drawSprite(ctx, it.acc, px, py + liftY + accOffY, drawW * 0.58, drawW * 0.42, true);
        }
        if (it.hat) {
          api.drawSprite(ctx, it.hat, px, py + liftY - drawH * 0.42, drawW * 0.68, drawW * 0.58, true);
        }
        if (it.holding && it.holding.sprite) {
          var holdBob = Math.sin(st.time * 5 + it.x * 4) * 2.5;
          api.drawSprite(ctx, it.holding.sprite, px + drawW * 0.34, py + liftY + drawH * 0.12 + holdBob, drawW * 0.48, drawW * 0.48, true);
        }
      }

      if (it.kind === 'pet') {
        var label =
          it.cleanState === 'dirty'
            ? 'DIRTY'
            : it.cleanState === 'soapy'
              ? 'SOAPY'
              : it.cleanState === 'wet'
                ? 'RINSED'
                : 'CLEAN!';
        var col =
          it.cleanState === 'dirty'
            ? '#d68c5a'
            : it.cleanState === 'soapy'
              ? '#82cfff'
              : it.cleanState === 'wet'
                ? '#59b2e8'
                : '#4bc97d';
        ctx.font = 'bold 10px "Silkscreen", monospace';
        var btw = ctx.measureText(label).width;
        var bx = Math.round(px - btw / 2 - 5);
        var by = Math.round(py + liftY - drawH * 0.62 - 8);
        ctx.fillStyle = col;
        ctx.strokeStyle = '#3a2238';
        ctx.lineWidth = 2;
        ctx.fillRect(bx, by, Math.round(btw + 10), 15);
        ctx.strokeRect(bx, by, Math.round(btw + 10), 15);
        ctx.fillStyle = '#fffdf7';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, Math.round(px), by + 8);
      }

      if (it.kind === 'oven' && it.baking) {
        var pct = Math.max(0, Math.min(1, 1 - it.bakeTimer / 2.6));
        var obw = Math.round(drawW * 0.72);
        var obx = Math.round(px - obw / 2);
        var oby = Math.round(py - drawH * 0.56);
        ctx.fillStyle = '#3a2238';
        ctx.fillRect(obx - 2, oby - 2, obw + 4, 10);
        ctx.fillStyle = '#ffbe4a';
        ctx.fillRect(obx, oby, Math.round(obw * pct), 6);
      }
    }
  }

  function drawRoomFrame(api, ctx, w, h, st, roomDef) {
    // Cozy warm plum backdrop behind the dollhouse frame
    ctx.fillStyle = '#3c2b47';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255, 214, 165, 0.05)';
    for (var sy = 0; sy < h; sy += 24) ctx.fillRect(0, sy, w, 12);

    var rx = Math.round(w * 0.04);
    var ry = Math.round(h * 0.13);
    var rw = Math.round(w * 0.92);
    var rh = Math.round(h * 0.72);

    var panPx = Math.round((st.roomPanX || 0) * rw);
    var prevId = NS.getNeighborRoom(roomDef.id, -1);
    var nextId = NS.getNeighborRoom(roomDef.id, 1);

    // Drop shadow behind room frame
    ctx.fillStyle = 'rgba(20, 12, 28, 0.48)';
    ctx.fillRect(rx - 6, ry + 8, rw + 12, rh + 6);

    // Clip sliding rooms inside dollhouse frame
    ctx.save();
    ctx.beginPath();
    ctx.rect(rx, ry, rw, rh);
    ctx.clip();

    if (prevId && panPx > 0) {
      renderSingleRoom(api, ctx, st, NS.ROOMS[prevId], rx + panPx - rw, ry, rw, rh, w, h, false);
    }
    if (nextId && panPx < 0) {
      renderSingleRoom(api, ctx, st, NS.ROOMS[nextId], rx + panPx + rw, ry, rw, rh, w, h, false);
    }
    renderSingleRoom(api, ctx, st, roomDef, rx + panPx, ry, rw, rh, w, h, true);

    // Wooden divider beam when panning between rooms
    if (panPx > 2 && prevId) {
      ctx.fillStyle = '#3a2238';
      ctx.fillRect(rx + panPx - 5, ry, 10, rh);
    }
    if (panPx < -2 && nextId) {
      ctx.fillStyle = '#3a2238';
      ctx.fillRect(rx + panPx + rw - 5, ry, 10, rh);
    }

    ctx.restore();

    // Thick SNES wooden dollhouse frame border
    ctx.strokeStyle = '#3a2238';
    ctx.lineWidth = 5;
    ctx.strokeRect(rx, ry, rw, rh);
    ctx.strokeStyle = '#f6d8a8';
    ctx.lineWidth = 2;
    ctx.strokeRect(rx + 2, ry + 2, rw - 4, rh - 4);

    // Clickable left/right chevron arrows + room pagination dots for multi-room buildings
    var bldg = NS.getBuildingById(roomDef.buildingId);
    var leftArrow = null;
    var rightArrow = null;
    if (bldg && bldg.rooms.length > 1) {
      var btnSize = 36;
      var arrowY = Math.round(ry + rh * 0.5 - btnSize / 2);
      if (prevId) {
        leftArrow = { x: rx + 8, y: arrowY, w: btnSize, h: btnSize };
        ctx.fillStyle = 'rgba(255, 247, 232, 0.92)';
        ctx.strokeStyle = '#3a2238';
        ctx.lineWidth = 2.5;
        ctx.fillRect(leftArrow.x, leftArrow.y, btnSize, btnSize);
        ctx.strokeRect(leftArrow.x, leftArrow.y, btnSize, btnSize);
        ctx.fillStyle = '#7a3048';
        ctx.font = 'bold 20px "Silkscreen", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('‹', leftArrow.x + btnSize / 2, leftArrow.y + btnSize / 2 + 1);
      }
      if (nextId) {
        rightArrow = { x: rx + rw - btnSize - 8, y: arrowY, w: btnSize, h: btnSize };
        ctx.fillStyle = 'rgba(255, 247, 232, 0.92)';
        ctx.strokeStyle = '#3a2238';
        ctx.lineWidth = 2.5;
        ctx.fillRect(rightArrow.x, rightArrow.y, btnSize, btnSize);
        ctx.strokeRect(rightArrow.x, rightArrow.y, btnSize, btnSize);
        ctx.fillStyle = '#7a3048';
        ctx.font = 'bold 20px "Silkscreen", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('›', rightArrow.x + btnSize / 2, rightArrow.y + btnSize / 2 + 1);
      }

      // Pagination dots along bottom rim of room frame
      var dots = bldg.rooms.length;
      var dotGap = 16;
      var startDotX = rx + rw / 2 - ((dots - 1) * dotGap) / 2;
      var dotY = ry + rh - 14;
      for (var di = 0; di < dots; di++) {
        var active = bldg.rooms[di] === roomDef.id;
        ctx.fillStyle = active ? '#ff8da1' : 'rgba(255, 247, 232, 0.85)';
        ctx.strokeStyle = '#3a2238';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(startDotX + di * dotGap, dotY, active ? 6 : 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    NS.layout = {
      w: w,
      h: h,
      roomX: rx,
      roomY: ry,
      roomW: rw,
      roomH: rh,
      buildingHits: [],
      leftArrow: leftArrow,
      rightArrow: rightArrow,
    };
  }

  exports.onRenderScreen = function (api, ctx, canvasW, canvasH) {
    var st = NS.ensureState(api);
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    if (st.view === 'town') {
      drawTownHub(api, ctx, canvasW, canvasH, st);
    } else {
      var roomDef = NS.ROOMS[st.view] || NS.ROOMS.house_living;
      drawRoomFrame(api, ctx, canvasW, canvasH, st, roomDef);
    }

    var lay = NS.layout || { roomX: 0, roomY: 0, roomW: canvasW, roomH: canvasH };
    for (var i = 0; i < st.particles.length; i++) {
      var p = st.particles[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 0.4));
      api.drawSprite(
        ctx,
        p.sprite,
        lay.roomX + p.x * lay.roomW,
        lay.roomY + p.y * lay.roomH,
        24 * p.scale,
        24 * p.scale,
        true
      );
      ctx.restore();
    }

    if (st.cursor && st.cursor.active && !st.activePicker) {
      var cx = Math.round(st.cursor.x * canvasW);
      var cy = Math.round(st.cursor.y * canvasH);
      var grabbing = Boolean(st.drag && st.drag.mode === 'item');
      var pulse = Math.sin(st.time * 6) * 2;
      ctx.save();
      // Subtle target ring under pointer tip
      ctx.strokeStyle = '#3a2238';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, (grabbing ? 15 : 10) + pulse * 0.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = grabbing ? '#ff8da1' : '#ffe066';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, (grabbing ? 15 : 10) + pulse * 0.4, 0, Math.PI * 2);
      ctx.stroke();

      // Outlined retro arrow pointer
      ctx.translate(cx, cy);
      ctx.fillStyle = grabbing ? '#ffb3c1' : '#fff5dc';
      ctx.strokeStyle = '#3a2238';
      ctx.lineWidth = 3;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 22);
      ctx.lineTo(6, 17);
      ctx.lineTo(11, 25);
      ctx.lineTo(15, 22);
      ctx.lineTo(10, 14);
      ctx.lineTo(17, 13);
      ctx.closePath();
      ctx.stroke();
      ctx.fill();

      // Bright gold highlight accent
      ctx.fillStyle = grabbing ? '#ff6e7a' : '#ffd966';
      ctx.beginPath();
      ctx.arc(5, 9, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (st.transitionAlpha > 0.01) {
      ctx.fillStyle = 'rgba(255, 244, 224, ' + st.transitionAlpha.toFixed(3) + ')';
      ctx.fillRect(0, 0, canvasW, canvasH);
    }

    ctx.restore();
  };
})();
