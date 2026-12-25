// Sunny Life — 02_life_state.js
// JSON-serializable state helpers, wardrobe equip/unequip, character item holding, room sliding, rewards, and SFX.
(function () {
  var NS = (globalThis.__lifeSim = globalThis.__lifeSim || {});

  // Transient runtime-only layout (kept outside api.state so JSON saves stay clean)
  NS.layout = null;

  function cloneItems(items) {
    return items.map(function (it) {
      return {
        id: it.id,
        kind: it.kind,
        sprite: it.sprite,
        petSpecies: it.petSpecies || null,
        name: it.name || it.kind,
        x: it.x,
        y: it.y,
        z: it.z || 0,
        scale: it.scale || 1,
        homeX: it.x,
        homeY: it.y,
        on: Boolean(it.on),
        hat: it.hat || null,
        acc: it.acc || null,
        outfit: it.outfit || null,
        holding: it.holding ? { id: it.holding.id, sprite: it.holding.sprite, name: it.holding.name, kind: it.holding.kind } : null,
        cleanState: it.cleanState || null,
        baking: Boolean(it.baking),
        bakeTimer: it.bakeTimer || 0,
        customer: Boolean(it.customer),
        bounce: 0,
        sleepZzz: 0,
        freshGlow: 0,
        waveTimer: 0,
        happiness: 0,
      };
    });
  }

  NS.createInitialState = function () {
    var rooms = {};
    var keys = Object.keys(NS.ROOMS || {});
    for (var i = 0; i < keys.length; i++) {
      var rid = keys[i];
      rooms[rid] = { items: cloneItems(NS.ROOMS[rid].items) };
    }
    return {
      view: 'town',
      activeBuildingId: null,
      hoveredBuildingId: null,
      selectedAvatarId: 'hl_mimi',
      activePicker: null, // null | 'wardrobe' | 'friends'
      transitionAlpha: 0,
      transitionPhase: 'idle',
      transitionTarget: null,
      // Horizontal room drag/slide physics (0..1 of room width)
      roomPanX: 0,
      roomPanVel: 0,
      roomPanTarget: 0,
      roomPanDir: 0,
      roomPanPendingView: null,
      roomPanPendingCarryId: null,
      time: 0,
      coins: 0,
      stars: 0,
      petsCleaned: 0,
      pastriesBaked: 0,
      pastriesServed: 0,
      outfitsStyled: 0,
      toastText: 'Tap a building to visit Sunny Town!',
      toastTimer: 3.6,
      bgmOn: true,
      rooms: rooms,
      particles: [],
      drag: null,
      cursor: { x: 0.5, y: 0.55, active: false },
      nextItemSeq: 1,
    };
  };

  NS.ensureState = function (api) {
    var st = api.state;
    if (!st || !st.rooms || typeof st.view !== 'string') {
      var fresh = NS.createInitialState();
      var fk = Object.keys(fresh);
      for (var i = 0; i < fk.length; i++) {
        st[fk[i]] = fresh[fk[i]];
      }
    }
    if (!Array.isArray(st.particles)) st.particles = [];
    if (typeof st.roomPanX !== 'number') st.roomPanX = 0;
    if (typeof st.roomPanTarget !== 'number') st.roomPanTarget = 0;
    if (typeof st.roomPanDir !== 'number') st.roomPanDir = 0;
    if (!st.cursor || typeof st.cursor.x !== 'number' || typeof st.cursor.y !== 'number') {
      st.cursor = { x: 0.5, y: 0.55, active: false };
    }
    return st;
  };

  NS.playSfx = function (api, sampleId, fallbackType) {
    try {
      if (api.sfx && typeof api.sfx.playSample === 'function') {
        api.sfx.playSample(sampleId, 0.85);
        return;
      }
      if (api.sfx && fallbackType && typeof api.sfx[fallbackType] === 'function') {
        api.sfx[fallbackType]();
      }
    } catch (_e) {
      // ignore audio errors
    }
  };

  NS.spawnFx = function (st, sprite, nx, ny, count, spread, vyBase) {
    var sp = spread == null ? 0.08 : spread;
    var vy = vyBase == null ? -0.14 : vyBase;
    var arr = st.particles;
    for (var i = 0; i < count; i++) {
      var angle = (Math.PI * 2 * i) / Math.max(1, count) + (Math.random() - 0.5) * 0.6;
      var speed = (0.35 + Math.random() * 0.7) * sp;
      arr.push({
        sprite: sprite,
        x: nx + (Math.random() - 0.5) * 0.03,
        y: ny + (Math.random() - 0.5) * 0.02,
        vx: Math.cos(angle) * speed * 1.1,
        vy: vy * (0.6 + Math.random() * 0.8) + Math.sin(angle) * speed * 0.35,
        life: 0.75 + Math.random() * 0.55,
        scale: 0.75 + Math.random() * 0.5,
      });
    }
    if (arr.length > 90) arr.splice(0, arr.length - 90);
  };

  NS.showToast = function (st, text, duration) {
    st.toastText = text;
    st.toastTimer = duration == null ? 2.6 : duration;
  };

  NS.grantReward = function (api, st, kind, coins, stars, msg, fxSprite, nx, ny) {
    st.coins += coins;
    st.stars += stars;
    NS.showToast(st, msg, 2.8);
    if (fxSprite) NS.spawnFx(st, fxSprite, nx, ny, 7, 0.14, -0.18);
    try {
      api.dispatchActionTrigger('unit_spawned', {
        unit: api.player || undefined,
        team: 'blue',
        targetRef: kind,
      });
    } catch (_e) {
      // action rules are optional
    }
    if (coins >= 10 || stars > 0) {
      NS.playSfx(api, 'life_reward', 'levelUp');
    } else {
      NS.playSfx(api, 'life_coin', 'gold');
    }
  };

  NS.getRoomState = function (st, roomId) {
    if (!st.rooms[roomId]) {
      st.rooms[roomId] = { items: cloneItems(NS.ROOMS[roomId].items) };
    }
    return st.rooms[roomId];
  };

  NS.resetRoomState = function (st, roomId) {
    if (NS.ROOMS[roomId]) {
      st.rooms[roomId] = { items: cloneItems(NS.ROOMS[roomId].items) };
      NS.showToast(st, NS.ROOMS[roomId].title + ' tidied up!', 2.4);
    }
  };

  NS.getBuildingById = function (id) {
    for (var i = 0; i < NS.BUILDINGS.length; i++) {
      if (NS.BUILDINGS[i].id === id) return NS.BUILDINGS[i];
    }
    return null;
  };

  NS.getNeighborRoom = function (roomId, dir) {
    var rm = NS.ROOMS[roomId];
    if (!rm) return null;
    var b = NS.getBuildingById(rm.buildingId);
    if (!b || b.rooms.length < 2) return null;
    var idx = b.rooms.indexOf(roomId);
    if (idx < 0) return null;
    var nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= b.rooms.length) return null;
    return b.rooms[nextIdx];
  };

  NS.beginTransition = function (st, targetView) {
    if (st.transitionPhase !== 'idle') return;
    st.activePicker = null;
    st.roomPanX = 0;
    st.roomPanTarget = 0;
    st.roomPanPendingView = null;
    st.roomPanPendingCarryId = null;
    st.transitionTarget = targetView;
    st.transitionPhase = 'out';
    st.transitionAlpha = 0;
  };

  // Smooth horizontal room slide inside a building (dir = +1 means go right, -1 means go left)
  NS.startRoomSlide = function (api, st, targetRoomId, dir, carryItemId) {
    if (!NS.ROOMS[targetRoomId] || st.view === targetRoomId) return;
    if (st.view === 'town' || !NS.ROOMS[st.view] || NS.ROOMS[st.view].buildingId !== NS.ROOMS[targetRoomId].buildingId) {
      NS.beginTransition(st, targetRoomId);
      return;
    }
    var rm = NS.ROOMS[st.view];
    var b = NS.getBuildingById(rm.buildingId);
    var curIdx = b.rooms.indexOf(st.view);
    var nextIdx = b.rooms.indexOf(targetRoomId);
    var slideDir = dir || (nextIdx > curIdx ? 1 : -1);
    st.activePicker = null;
    st.roomPanDir = slideDir;
    st.roomPanTarget = slideDir > 0 ? -1 : 1;
    st.roomPanPendingView = targetRoomId;
    st.roomPanPendingCarryId = carryItemId || null;
    NS.playSfx(api, 'life_pop', 'melee');
  };

  NS.moveItemToRoom = function (st, fromRoomId, toRoomId, itemId, newX, newY) {
    var fromRoom = NS.getRoomState(st, fromRoomId);
    var toRoom = NS.getRoomState(st, toRoomId);
    var idx = -1;
    for (var i = 0; i < fromRoom.items.length; i++) {
      if (fromRoom.items[i].id === itemId) {
        idx = i;
        break;
      }
    }
    if (idx < 0) return null;
    var item = fromRoom.items.splice(idx, 1)[0];
    item.x = newX;
    item.y = newY;
    item.homeX = newX;
    item.homeY = newY;
    item.bounce = 1.0;
    toRoom.items.push(item);
    return item;
  };

  NS.getSelectedAvatar = function (st, roomId) {
    if (!roomId || roomId === 'town') return null;
    var room = NS.getRoomState(st, roomId);
    if (st.selectedAvatarId) {
      for (var i = 0; i < room.items.length; i++) {
        if (room.items[i].id === st.selectedAvatarId && room.items[i].kind === 'avatar') {
          return room.items[i];
        }
      }
    }
    for (var j = 0; j < room.items.length; j++) {
      if (room.items[j].kind === 'avatar') {
        st.selectedAvatarId = room.items[j].id;
        return room.items[j];
      }
    }
    return null;
  };

  NS.findWearableMeta = function (spriteKey) {
    for (var i = 0; i < NS.WARDROBE_ITEMS.length; i++) {
      if (NS.WARDROBE_ITEMS[i].sprite === spriteKey) return NS.WARDROBE_ITEMS[i];
    }
    return null;
  };

  NS.equipWearableOnAvatar = function (api, st, room, avatar, slot, spriteKey, label) {
    var prev = slot === 'hat' ? avatar.hat : slot === 'acc' ? avatar.acc : avatar.outfit;
    if (slot === 'hat') avatar.hat = spriteKey || null;
    else if (slot === 'acc') avatar.acc = spriteKey || null;
    else if (slot === 'outfit') avatar.outfit = spriteKey || null;
    avatar.bounce = 1.3;
    avatar.waveTimer = 1.0;
    st.selectedAvatarId = avatar.id;

    // Return previous wearable cleanly next to avatar if swapping from floor
    if (prev && prev !== spriteKey && room) {
      var prevMeta = NS.findWearableMeta(prev);
      var existsOnFloor = false;
      for (var i = 0; i < room.items.length; i++) {
        if (room.items[i].sprite === prev && room.items[i].kind === slot) {
          existsOnFloor = true;
          break;
        }
      }
      if (!existsOnFloor) {
        st.nextItemSeq += 1;
        var dropX = Math.max(0.10, Math.min(0.90, avatar.x + (avatar.x > 0.5 ? -0.10 : 0.10)));
        var dropY = Math.max(0.55, Math.min(0.86, avatar.y + 0.08));
        room.items.push({
          id: 'worn_' + st.nextItemSeq,
          kind: slot,
          sprite: prev,
          petSpecies: null,
          name: prevMeta ? prevMeta.label : slot,
          x: dropX,
          y: dropY,
          z: 0,
          scale: 0.9,
          homeX: dropX,
          homeY: dropY,
          on: false,
          hat: null,
          acc: null,
          outfit: null,
          holding: null,
          cleanState: null,
          baking: false,
          bakeTimer: 0,
          customer: false,
          bounce: 1.0,
          sleepZzz: 0,
          freshGlow: 0,
          waveTimer: 0,
          happiness: 0,
        });
      }
    }

    if (spriteKey) {
      st.outfitsStyled += 1;
      NS.grantReward(
        api,
        st,
        'dress_up',
        8,
        0,
        avatar.name + ' wears ' + (label || slot) + '! +8 coins',
        'fx_star',
        avatar.x,
        avatar.y - 0.12
      );
    } else {
      NS.showToast(st, avatar.name + ' took off their ' + slot + '.', 2.0);
      NS.playSfx(api, 'life_pop', 'melee');
    }
  };

  NS.characterHoldItem = function (api, st, room, avatar, item) {
    // If already holding something, drop the old item beside the character first
    if (avatar.holding) {
      NS.characterDropItem(api, st, room, avatar, true);
    }
    var idx = -1;
    for (var i = 0; i < room.items.length; i++) {
      if (room.items[i].id === item.id) {
        idx = i;
        break;
      }
    }
    if (idx >= 0) room.items.splice(idx, 1);
    avatar.holding = {
      id: item.id,
      sprite: item.sprite,
      name: item.name || item.kind,
      kind: item.kind,
    };
    avatar.bounce = 1.25;
    avatar.waveTimer = 0.8;
    st.selectedAvatarId = avatar.id;
    NS.playSfx(api, 'life_pop', 'gold');
    NS.spawnFx(st, 'fx_sparkle', avatar.x + 0.04, avatar.y - 0.04, 4, 0.08, -0.14);
    NS.showToast(st, avatar.name + ' holds ' + avatar.holding.name + '! Drag them to use it.', 2.8);
  };

  NS.characterDropItem = function (api, st, room, avatar, silent) {
    if (!avatar || !avatar.holding) return null;
    var h = avatar.holding;
    avatar.holding = null;
    var dropX = Math.max(0.10, Math.min(0.90, avatar.x + 0.08));
    var dropY = Math.max(0.50, Math.min(0.86, avatar.y + 0.06));
    var dropped = {
      id: h.id || 'drop_' + (++st.nextItemSeq),
      kind: h.kind,
      sprite: h.sprite,
      petSpecies: null,
      name: h.name,
      x: dropX,
      y: dropY,
      z: 2,
      scale: 0.9,
      homeX: dropX,
      homeY: dropY,
      on: false,
      hat: null,
      acc: null,
      outfit: null,
      holding: null,
      cleanState: null,
      baking: false,
      bakeTimer: 0,
      customer: false,
      bounce: 1.0,
      sleepZzz: 0,
      freshGlow: 0,
      waveTimer: 0,
      happiness: 0,
    };
    room.items.push(dropped);
    if (!silent) {
      NS.playSfx(api, 'life_drop', 'impact');
      NS.showToast(st, avatar.name + ' put down ' + h.name + '.', 2.0);
    }
    return dropped;
  };

  NS.getPetSprite = function (item) {
    var species = item.petSpecies || 'puppy';
    if (item.cleanState === 'dirty') return 'pet_' + species + '_dirty';
    if (item.cleanState === 'soapy' || item.cleanState === 'wet') return 'pet_' + species + '_soap';
    return 'pet_' + species + '_0';
  };

  NS.spawnBakedPastry = function (api, st, room, x, y) {
    var choices = [
      { sprite: 'prop_croissant', name: 'Golden Croissant' },
      { sprite: 'prop_cupcake', name: 'Pink Cupcake' },
      { sprite: 'prop_cake', name: 'Berry Cake' },
      { sprite: 'prop_bread', name: 'Honey Loaf' },
    ];
    var pick = choices[st.nextItemSeq % choices.length];
    st.nextItemSeq += 1;
    room.items.push({
      id: 'baked_' + st.nextItemSeq,
      kind: 'pastry',
      sprite: pick.sprite,
      petSpecies: null,
      name: pick.name,
      x: Math.max(0.12, Math.min(0.88, x)),
      y: Math.max(0.45, Math.min(0.86, y)),
      z: 0,
      scale: 0.9,
      homeX: x,
      homeY: y,
      on: false,
      hat: null,
      acc: null,
      outfit: null,
      holding: null,
      cleanState: null,
      baking: false,
      bakeTimer: 0,
      customer: false,
      bounce: 1.0,
      sleepZzz: 0,
      freshGlow: 2.0,
      waveTimer: 0,
      happiness: 0,
    });
    var counter = st.rooms.bakery_counter;
    if (counter) {
      var pastryCount = 0;
      for (var i = 0; i < counter.items.length; i++) {
        if (counter.items[i].kind === 'pastry') pastryCount++;
      }
      if (pastryCount < 8) {
        counter.items.push({
          id: 'display_' + st.nextItemSeq,
          kind: 'pastry',
          sprite: pick.sprite,
          petSpecies: null,
          name: pick.name,
          x: 0.36 + (st.nextItemSeq % 4) * 0.065,
          y: 0.56 + (st.nextItemSeq % 2) * 0.04,
          z: 0,
          scale: 0.84,
          homeX: 0.45,
          homeY: 0.57,
          on: false,
          hat: null,
          acc: null,
          outfit: null,
          holding: null,
          cleanState: null,
          baking: false,
          bakeTimer: 0,
          customer: false,
          bounce: 1.0,
          sleepZzz: 0,
          freshGlow: 0,
          waveTimer: 0,
          happiness: 0,
        });
      }
    }
    st.pastriesBaked += 1;
    NS.grantReward(
      api,
      st,
      'bake_pastry',
      15,
      1,
      'Fresh ' + pick.name + '! +15 coins',
      'fx_sparkle',
      x,
      y - 0.05
    );
    NS.playSfx(api, 'life_ding', 'skill');
  };
})();
