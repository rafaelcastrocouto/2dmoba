// Sunny Life — 03_life_runtime.js
// Engine lifecycle, proper api.state.__hud UI, payload-aware onHudAction,
// character clothing/holding interactions, and horizontal room dragging/swiping.
(function () {
  var NS = (globalThis.__lifeSim = globalThis.__lifeSim || {});

  function buildModalPicker(st) {
    if (!st.activePicker || st.view === 'town') return undefined;
    var av = NS.getSelectedAvatar(st, st.view);
    if (st.activePicker === 'wardrobe') {
      var items = [{ id: 'picker_close', label: 'Close', icon: 'fx_heart' }];
      for (var i = 0; i < NS.WARDROBE_ITEMS.length; i++) {
        var w = NS.WARDROBE_ITEMS[i];
        items.push({ id: w.id, label: w.label, icon: w.icon });
      }
      return {
        title: av ? av.name + "'s Wardrobe" : 'Wardrobe',
        subtitle: 'Tap a hat, accessory, or outfit to wear it!',
        actionId: 'wardrobe_pick',
        items: items,
      };
    }
    if (st.activePicker === 'friends') {
      var fItems = [{ id: 'picker_close', label: 'Close', icon: 'fx_heart' }];
      for (var j = 0; j < NS.AVATAR_CATALOG.length; j++) {
        var a = NS.AVATAR_CATALOG[j];
        fItems.push({ id: a.id, label: a.name, icon: a.baseSprite });
      }
      return {
        title: 'Call Friends',
        subtitle: 'Invite a friend into this room!',
        actionId: 'friends_pick',
        items: fItems,
      };
    }
    return undefined;
  }

  function publishHud(api, st) {
    var isTown = st.view === 'town';
    var room = isTown ? null : NS.ROOMS[st.view];
    var building = room ? NS.getBuildingById(room.buildingId) : null;
    var selectedAv = isTown ? null : NS.getSelectedAvatar(st, st.view);
    var prevRoom = !isTown ? NS.getNeighborRoom(st.view, -1) : null;
    var nextRoom = !isTown ? NS.getNeighborRoom(st.view, 1) : null;

    var topActions;
    if (isTown) {
      topActions = [
        { id: 'life_house', label: 'House', active: false, title: 'Visit Cozy House (3 rooms)' },
        { id: 'life_bakery', label: 'Bakery', active: false, title: 'Visit Sunny Bakery (2 rooms)' },
        { id: 'life_petshop', label: 'Pets', active: false, title: 'Visit Pet Spa' },
      ];
    } else {
      topActions = [{ id: 'life_town', label: 'Town', active: false, title: 'Back to Sunny Town (T)' }];
      if (building && building.rooms.length > 1) {
        topActions.push({
          id: 'life_prev_room',
          label: '‹',
          disabled: !prevRoom,
          title: prevRoom ? 'Previous room: ' + NS.ROOMS[prevRoom].shortLabel : 'First room',
        });
        topActions.push({
          id: 'life_next_room',
          label: '›',
          disabled: !nextRoom,
          title: nextRoom ? 'Next room: ' + NS.ROOMS[nextRoom].shortLabel : 'Last room',
        });
      }
    }

    var rightRows;
    if (isTown) {
      rightRows = [
        [
          { id: 'life_house', label: 'House (3)', tone: 'gold' },
          { id: 'life_bakery', label: 'Bakery (2)', tone: 'gold' },
        ],
        [{ id: 'life_petshop', label: 'Pet Shop (1)', span: 2, tone: 'accent' }],
      ];
    } else {
      var rRow = [{ id: 'life_town', label: 'Town', tone: 'gold' }];
      for (var j = 0; j < building.rooms.length; j++) {
        var r2 = building.rooms[j];
        rRow.push({
          id: 'life_room_' + r2,
          label: NS.ROOMS[r2].shortLabel,
          active: st.view === r2,
          tone: st.view === r2 ? 'accent' : 'normal',
        });
      }
      if (building.rooms.length > 1) {
        rightRows = [
          rRow,
          [
            { id: 'life_prev_room', label: '‹ Prev', disabled: !prevRoom },
            { id: 'life_next_room', label: 'Next ›', disabled: !nextRoom },
          ],
        ];
      } else {
        rightRows = [rRow];
      }
    }

    var topRightButtons = [
      {
        id: 'life_bgm',
        label: st.bgmOn ? 'BGM ON' : 'BGM OFF',
        active: st.bgmOn,
        tone: st.bgmOn ? 'accent' : 'normal',
      },
      {
        id: 'life_reset',
        label: isTown ? 'BONUS' : 'TIDY',
        tone: 'normal',
      },
    ];
    if (!isTown) {
      topRightButtons.push({
        id: 'life_wardrobe',
        label: 'CLOTHES',
        tone: 'gold',
        title: 'Change hats, outfits & accessories',
      });
      topRightButtons.push({
        id: 'life_friends',
        label: 'FRIENDS',
        tone: 'normal',
        title: 'Invite another friend into this room',
      });
      if (selectedAv && selectedAv.holding) {
        topRightButtons.push({
          id: 'life_drop_item',
          label: 'DROP ' + selectedAv.holding.name.split(' ').slice(-1)[0].toUpperCase(),
          span: 2,
          tone: 'accent',
          title: 'Put down ' + selectedAv.holding.name,
        });
      }
    }

    var topLeftStats = [
      { label: 'COINS', value: String(st.coins) },
      { label: 'STARS', value: String(st.stars) },
      { label: 'PETS', value: String(st.petsCleaned) },
      { label: 'BAKED', value: String(st.pastriesBaked) },
      { label: 'STYLE', value: String(st.outfitsStyled) },
    ];
    if (selectedAv) {
      topLeftStats.push({
        label: 'ACTIVE',
        value: selectedAv.name.split(' ').slice(-1)[0],
      });
    }

    var bottomRightCols = isTown
      ? 2
      : Math.max(2, Math.min(4, building.rooms.length + 1));

    // Align bottom row spans cleanly when rightRows has 2 rows
    if (!isTown && building.rooms.length > 1 && rightRows.length === 2) {
      var prevSpan = Math.floor(bottomRightCols / 2);
      var nextSpan = bottomRightCols - prevSpan;
      rightRows[1][0].span = prevSpan;
      rightRows[1][1].span = nextSpan;
    }

    api.state.__hud = {
      modeTitle: isTown ? 'Sunny Town' : building.shortLabel + ' · ' + room.title,
      minimalHud: true,
      hideMinimap: true,
      hideBottomHud: false,
      hudTheme: NS.THEME,
      topActions: topActions,
      statusText: st.toastTimer > 0 ? st.toastText : undefined,
      statusTone: 'active',
      cornerBoxes: {
        topLeft: [
          {
            id: 'life_stats',
            headerActions: true,
            title: isTown ? 'SUNNY TOWN' : room.title.toUpperCase(),
            stats: topLeftStats,
          },
        ],
        topRight: [
          {
            id: 'life_utils',
            title: isTown ? 'MENU' : 'PLAY',
            buttons: topRightButtons,
          },
        ],
      },
      bottomControls: {
        left: {
          title: 'EMOTES',
          cols: 2,
          rows: [
            [
              { id: 'emote_heart', label: '♥ Heart', tone: 'accent' },
              { id: 'emote_star', label: '★ Star', tone: 'gold' },
            ],
            [
              { id: 'emote_sparkle', label: '✦ Sparkle', tone: 'gold' },
              { id: 'emote_music', label: '♪ Song', tone: 'accent' },
            ],
          ],
        },
        right: {
          title: isTown ? 'PLACES' : 'ROOMS',
          cols: bottomRightCols,
          rows: rightRows,
        },
      },
      modalPicker: buildModalPicker(st),
    };
  }

  function getLayout(viewW, viewH) {
    var lay = NS.layout;
    if (lay && lay.w === viewW && lay.h === viewH) return lay;
    return {
      w: viewW,
      h: viewH,
      roomX: Math.round(viewW * 0.04),
      roomY: Math.round(viewH * 0.13),
      roomW: Math.round(viewW * 0.92),
      roomH: Math.round(viewH * 0.72),
      buildingHits: [],
    };
  }

  function findHitItem(room, nx, ny) {
    var ordered = room.items.slice().sort(function (a, b) {
      var za = a.z || 0;
      var zb = b.z || 0;
      if (za !== zb) return zb - za;
      return b.y - a.y;
    });
    for (var i = 0; i < ordered.length; i++) {
      var it = ordered[i];
      var big =
        it.kind === 'furniture' ||
        it.kind === 'bed' ||
        it.kind === 'bath_tub' ||
        it.kind === 'pet_tub' ||
        it.kind === 'display' ||
        it.kind === 'oven' ||
        it.kind === 'wardrobe';
      var hitR = (big ? 0.085 : 0.075) * Math.max(0.95, (it.scale || 1) * 0.85);
      var dx = nx - it.x;
      var dy = ny - (it.y - 0.03);
      if (dx * dx + dy * dy <= hitR * hitR) return it;
    }
    return null;
  }

  function findNearbyItem(room, dragged, filterFn, radius) {
    var r = radius == null ? 0.17 : radius;
    var best = null;
    var bestDist = r * r;
    for (var i = 0; i < room.items.length; i++) {
      var it = room.items[i];
      if (it.id === dragged.id || !filterFn(it)) continue;
      var dx = it.x - dragged.x;
      var dy = it.y - dragged.y;
      var d2 = dx * dx + dy * dy;
      if (d2 <= bestDist) {
        bestDist = d2;
        best = it;
      }
    }
    return best;
  }

  function isWearableKind(kind) {
    return kind === 'hat' || kind === 'acc' || kind === 'outfit';
  }

  // Shared interaction engine for BOTH direct item drops AND avatars carrying held items!
  function tryUseToolOnRoom(api, st, roomId, room, toolKind, toolName, toolSprite, actor, x, y) {
    var probe = { id: actor ? actor.id : '__probe__', x: x, y: y };

    if (roomId === 'house_bathroom') {
      if (toolKind === 'soap' || toolKind === 'toy') {
        var tub = findNearbyItem(room, probe, function (t) {
          return t.kind === 'bath_tub' || (actor ? false : t.kind === 'avatar');
        }, 0.21);
        if (tub) {
          NS.playSfx(api, 'life_bubble', 'skill');
          NS.grantReward(
            api,
            st,
            'bath_time',
            10,
            0,
            (actor ? actor.name + ' uses ' + toolName + '! ' : '') +
              (toolKind === 'soap' ? 'Bubbly bath time! +10 coins' : 'Quack quack splash! +10 coins'),
            'fx_bubble',
            tub.x,
            tub.y - 0.06
          );
          return 'return';
        }
      }
      if (toolKind === 'toothbrush') {
        var m = findNearbyItem(room, probe, function (t) {
          return t.kind === 'mirror' || (actor ? false : t.kind === 'avatar');
        }, 0.2);
        if (m) {
          m.freshGlow = 3.0;
          if (actor) actor.freshGlow = 3.0;
          NS.grantReward(api, st, 'brush_teeth', 10, 0, 'Minty fresh smile! +10 coins', 'fx_sparkle', m.x, m.y - 0.09);
          return 'return';
        }
      }
    }

    if (roomId === 'bakery_kitchen') {
      if (toolKind === 'dough') {
        var oven = findNearbyItem(room, probe, function (t) {
          return t.kind === 'oven';
        }, 0.21);
        if (oven && !oven.baking) {
          oven.baking = true;
          oven.bakeTimer = 2.6;
          oven.sprite = 'prop_oven_on';
          NS.showToast(st, (actor ? actor.name + ' puts dough in the oven! ' : '') + 'Baking... yum!');
          NS.spawnFx(st, 'fx_steam', oven.x, oven.y - 0.08, 6, 0.08, -0.15);
          NS.playSfx(api, 'life_pop', 'melee');
          return actor ? 'consume' : 'return';
        }
      }
      if (toolKind === 'ingredient' || toolKind === 'whisk') {
        var bowl = findNearbyItem(room, probe, function (t) {
          return t.kind === 'bowl';
        }, 0.2);
        if (bowl) {
          bowl.bounce = 1.25;
          NS.playSfx(api, 'life_bubble', 'gold');
          NS.grantReward(
            api,
            st,
            'mix_batter',
            6,
            0,
            (actor ? actor.name + ' ' : '') + (toolKind === 'whisk' ? 'whisked fluffy batter! +6 coins' : 'added ' + toolName + '! +6 coins'),
            'fx_sparkle',
            bowl.x,
            bowl.y - 0.06
          );
          return 'return';
        }
      }
    }

    if (roomId === 'bakery_counter' && toolKind === 'pastry') {
      var cust = findNearbyItem(room, probe, function (t) {
        return t.kind === 'avatar' && t.customer && (!actor || t.id !== actor.id);
      }, 0.21);
      if (cust) {
        cust.bounce = 1.3;
        cust.waveTimer = 1.2;
        st.pastriesServed += 1;
        NS.playSfx(api, 'life_bell', 'gold');
        NS.grantReward(
          api,
          st,
          'serve_pastry',
          18,
          1,
          (actor ? actor.name + ' served ' : 'Served ') + toolName + '! +18 coins',
          'fx_heart',
          cust.x,
          cust.y - 0.11
        );
        return 'return';
      }
    }

    if (roomId === 'petshop_spa') {
      if (
        toolKind === 'shampoo' ||
        toolKind === 'shower' ||
        toolKind === 'pet_towel' ||
        toolKind === 'dryer' ||
        toolKind === 'brush' ||
        toolKind === 'treat'
      ) {
        var pet = findNearbyItem(room, probe, function (t) {
          return t.kind === 'pet';
        }, 0.22);
        if (pet) {
          pet.bounce = 1.3;
          if (toolKind === 'shampoo') {
            pet.cleanState = 'soapy';
            pet.sprite = NS.getPetSprite(pet);
            NS.playSfx(api, 'life_bubble', 'skill');
            NS.spawnFx(st, 'fx_bubble', pet.x, pet.y - 0.07, 10, 0.13, -0.15);
            NS.showToast(st, (actor ? actor.name + ' shampoos ' : 'Soapy ') + pet.name + '! Rinse with Shower Hose!');
          } else if (toolKind === 'shower') {
            pet.cleanState = 'wet';
            pet.sprite = NS.getPetSprite(pet);
            NS.playSfx(api, 'life_splash', 'impact');
            NS.spawnFx(st, 'fx_drop', pet.x, pet.y - 0.07, 10, 0.14, -0.16);
            NS.showToast(st, 'Rinsed ' + pet.name + '! Dry with Towel or Dryer!');
          } else if (toolKind === 'pet_towel' || toolKind === 'dryer') {
            var wasDirty = pet.cleanState !== 'clean';
            pet.cleanState = 'clean';
            pet.sprite = NS.getPetSprite(pet);
            pet.freshGlow = 4.0;
            if (wasDirty) {
              st.petsCleaned += 1;
              NS.grantReward(api, st, 'clean_pet', 25, 1, pet.name + ' is sparkling clean! +25 coins', 'fx_sparkle', pet.x, pet.y - 0.08);
            } else {
              NS.spawnFx(st, 'fx_heart', pet.x, pet.y - 0.08, 6, 0.12, -0.16);
              NS.showToast(st, 'So fluffy! ' + pet.name + ' loves the spa!');
            }
            NS.playSfx(api, pet.petSpecies === 'kitten' ? 'life_meow' : pet.petSpecies === 'puppy' ? 'life_bark' : 'life_reward', 'levelUp');
          } else if (toolKind === 'brush') {
            pet.freshGlow = 2.5;
            NS.grantReward(api, st, 'brush_pet', 10, 0, 'Shiny fur for ' + pet.name + '! +10 coins', 'fx_sparkle', pet.x, pet.y - 0.09);
          } else if (toolKind === 'treat') {
            pet.happiness += 1;
            NS.grantReward(api, st, 'treat_pet', 12, 0, pet.name + ' loved the treat! +12 coins', 'fx_heart', pet.x, pet.y - 0.09);
          }
          return 'return';
        }
      }
    }

    if (toolKind === 'gift') {
      NS.grantReward(api, st, 'open_gift', 20, 1, 'Surprise coins inside! +20 coins', 'fx_star', x, y - 0.08);
    }
    return null;
  }

  function resolveDrop(api, st, roomId, item) {
    var room = NS.getRoomState(st, roomId);
    item.bounce = 1.0;
    NS.playSfx(api, 'life_drop', 'impact');

    // Edge-portal carry: drag item/character to left/right doorway to carry into adjacent room!
    if (NS.getNeighborRoom(roomId, -1) && item.x <= 0.075) {
      var leftRoomId = NS.getNeighborRoom(roomId, -1);
      var movedL = NS.moveItemToRoom(st, roomId, leftRoomId, item.id, 0.86, Math.max(0.50, Math.min(0.84, item.y)));
      if (movedL) {
        if (movedL.kind === 'avatar') st.selectedAvatarId = movedL.id;
        NS.startRoomSlide(api, st, leftRoomId, -1, movedL.id);
        NS.showToast(st, 'Carried ' + movedL.name + ' into ' + NS.ROOMS[leftRoomId].title + '!', 2.4);
        return;
      }
    }
    if (NS.getNeighborRoom(roomId, 1) && item.x >= 0.925) {
      var rightRoomId = NS.getNeighborRoom(roomId, 1);
      var movedR = NS.moveItemToRoom(st, roomId, rightRoomId, item.id, 0.14, Math.max(0.50, Math.min(0.84, item.y)));
      if (movedR) {
        if (movedR.kind === 'avatar') st.selectedAvatarId = movedR.id;
        NS.startRoomSlide(api, st, rightRoomId, 1, movedR.id);
        NS.showToast(st, 'Carried ' + movedR.name + ' into ' + NS.ROOMS[rightRoomId].title + '!', 2.4);
        return;
      }
    }

    // 1. Equip wearable clothes/hats/accessories onto an avatar!
    if (isWearableKind(item.kind)) {
      var wearAvatar = findNearbyItem(room, item, function (t) {
        return t.kind === 'avatar';
      }, 0.18);
      if (wearAvatar) {
        // Remove the dragged floor copy before equipping (equip restores old item cleanly!)
        for (var ri = room.items.length - 1; ri >= 0; ri--) {
          if (room.items[ri].id === item.id) {
            room.items.splice(ri, 1);
            break;
          }
        }
        NS.equipWearableOnAvatar(api, st, room, wearAvatar, item.kind, item.sprite, item.name);
        return;
      }
    }

    // 2. Character holding / dragging items OR using held item on objects!
    if (item.kind === 'avatar') {
      st.selectedAvatarId = item.id;
      // Drop avatar onto wardrobe -> open clothes picker!
      var wardrobe = findNearbyItem(room, item, function (t) {
        return t.kind === 'wardrobe';
      }, 0.18);
      if (wardrobe) {
        st.activePicker = 'wardrobe';
        NS.playSfx(api, 'life_pop', 'gold');
        publishHud(api, st);
        return;
      }

      // Drop avatar holding an item onto room objects/pets/characters
      if (item.holding) {
        var useRes = tryUseToolOnRoom(
          api,
          st,
          roomId,
          room,
          item.holding.kind,
          item.holding.name,
          item.holding.sprite,
          item,
          item.x,
          item.y
        );
        if (useRes === 'consume') {
          item.holding = null;
          return;
        }
        if (useRes === 'return') {
          return;
        }
      }

      // Drop avatar onto another avatar -> share held item OR wave/high-five!
      var friend = findNearbyItem(room, item, function (t) {
        return t.kind === 'avatar';
      }, 0.15);
      if (friend) {
        if (item.holding && !friend.holding) {
          friend.holding = item.holding;
          item.holding = null;
          friend.bounce = 1.25;
          friend.waveTimer = 1.0;
          NS.spawnFx(st, 'fx_heart', friend.x, friend.y - 0.11, 6, 0.1, -0.16);
          NS.showToast(st, item.name + ' gave ' + friend.holding.name + ' to ' + friend.name + '!', 2.6);
          NS.playSfx(api, 'life_reward', 'gold');
        } else {
          item.waveTimer = 1.0;
          friend.waveTimer = 1.0;
          friend.bounce = 1.2;
          NS.spawnFx(st, 'fx_heart', (item.x + friend.x) / 2, Math.min(item.y, friend.y) - 0.10, 6, 0.1, -0.15);
          NS.showToast(st, item.name + ' & ' + friend.name + ' say hi! ♥', 2.2);
          NS.playSfx(api, 'life_pop', 'gold');
        }
        return;
      }

      // Drop avatar onto bed -> cozy nap
      if (roomId === 'house_bedroom') {
        var bed = findNearbyItem(room, item, function (t) {
          return t.kind === 'bed';
        }, 0.19);
        if (bed) {
          item.x = bed.x - 0.02;
          item.y = bed.y - 0.01;
          item.sleepZzz = 4.5;
          NS.playSfx(api, 'life_yawn', 'spellBolt');
          NS.grantReward(api, st, 'cozy_rest', 10, 0, item.name + ' is napping! +10 coins', 'fx_zzz', item.x, item.y - 0.1);
          return;
        }
      }

      // Drop avatar onto sofa -> cozy sit
      if (roomId === 'house_living') {
        var sofa = findNearbyItem(room, item, function (t) {
          return t.kind === 'furniture' && t.sprite === 'prop_sofa';
        }, 0.17);
        if (sofa) {
          item.x = sofa.x + (item.x < sofa.x ? -0.05 : 0.05);
          item.y = sofa.y + 0.01;
          item.waveTimer = 0.8;
          NS.spawnFx(st, 'fx_heart', item.x, item.y - 0.11, 4, 0.08, -0.13);
          NS.showToast(st, item.name + ' relaxes on the sofa!', 2.0);
          return;
        }
      }
    }

    // 3. Pet interactions (bed nap or spa tub)
    if (item.kind === 'pet') {
      if (roomId === 'house_bedroom') {
        var pbed = findNearbyItem(room, item, function (t) {
          return t.kind === 'bed';
        }, 0.19);
        if (pbed) {
          item.x = pbed.x + 0.05;
          item.y = pbed.y - 0.01;
          item.sleepZzz = 4.5;
          NS.playSfx(api, 'life_yawn', 'spellBolt');
          NS.grantReward(api, st, 'cozy_rest', 10, 0, item.name + ' is napping! +10 coins', 'fx_zzz', item.x, item.y - 0.1);
          return;
        }
      }
      if (roomId === 'petshop_spa') {
        var ptub = findNearbyItem(room, item, function (t) {
          return t.kind === 'pet_tub';
        }, 0.21);
        if (ptub) {
          item.x = ptub.x;
          item.y = ptub.y - 0.03;
          item.bounce = 1.15;
          NS.playSfx(api, item.petSpecies === 'kitten' ? 'life_meow' : item.petSpecies === 'puppy' ? 'life_bark' : 'life_pop', 'gold');
          NS.spawnFx(st, 'fx_drop', item.x, item.y - 0.06, 6, 0.1, -0.14);
          NS.showToast(st, item.name + ' is ready for Shampoo!');
          return;
        }
      }
    }

    // 4. Direct tool/item use on room station (tub, oven, bowl, customer, pet)
    var directRes = tryUseToolOnRoom(
      api,
      st,
      roomId,
      room,
      item.kind,
      item.name || item.kind,
      item.sprite,
      null,
      item.x,
      item.y
    );
    if (directRes) {
      item.x = item.homeX;
      item.y = item.homeY;
      return;
    }

    // 5. Drag holdable item onto an avatar -> avatar picks it up and holds it!
    if (NS.HOLDABLE_KINDS[item.kind]) {
      var holder = findNearbyItem(room, item, function (t) {
        return t.kind === 'avatar';
      }, 0.17);
      if (holder) {
        NS.characterHoldItem(api, st, room, holder, item);
        return;
      }
    }
  }

  function handleTap(api, st, roomId, item) {
    if (item.kind === 'avatar') {
      st.selectedAvatarId = item.id;
      item.bounce = 1.15;
      item.waveTimer = 1.1;
      if (item.holding && NS.FOOD_KINDS[item.holding.kind]) {
        var snack = item.holding.name;
        item.holding = null;
        NS.grantReward(api, st, 'eat_snack', 6, 0, item.name + ' enjoyed ' + snack + '! +6 coins', 'fx_heart', item.x, item.y - 0.12);
        return;
      }
      if (item.holding) {
        NS.spawnFx(st, 'fx_sparkle', item.x, item.y - 0.10, 4, 0.08, -0.12);
        NS.showToast(st, item.name + ' holds ' + item.holding.name + ' — drag onto objects or tap DROP!', 2.5);
        NS.playSfx(api, 'life_pop', 'melee');
        return;
      }
      NS.spawnFx(st, 'fx_heart', item.x, item.y - 0.10, 3, 0.07, -0.14);
      NS.showToast(st, 'Selected ' + item.name + '! Tap CLOTHES or drag a hat!', 2.2);
      NS.playSfx(api, 'life_pop', 'gold');
    } else if (item.kind === 'wardrobe') {
      st.activePicker = 'wardrobe';
      NS.playSfx(api, 'life_pop', 'gold');
      publishHud(api, st);
    } else if (item.kind === 'lamp') {
      item.on = !item.on;
      item.sprite = item.on ? 'prop_lamp_on' : 'prop_lamp_off';
      item.bounce = 0.8;
      NS.playSfx(api, 'life_pop', 'melee');
      NS.showToast(st, item.on ? 'Warm lamp ON' : 'Lamp OFF');
    } else if (item.kind === 'bell') {
      item.bounce = 1.1;
      NS.playSfx(api, 'life_bell', 'gold');
      NS.spawnFx(st, 'fx_note', item.x, item.y - 0.08, 5, 0.1, -0.18);
      NS.showToast(st, 'Ding! Welcome to Sunny Bakery!');
    } else if (item.kind === 'tv') {
      item.on = !item.on;
      item.bounce = 0.7;
      NS.playSfx(api, 'life_pop', 'gold');
      NS.spawnFx(st, 'fx_note', item.x, item.y - 0.08, 4, 0.09, -0.16);
      NS.showToast(st, item.on ? 'Cartoon time!' : 'TV turned off');
    } else if (item.kind === 'gift') {
      item.bounce = 1.2;
      NS.grantReward(api, st, 'open_gift', 15, 1, 'Cozy gift surprise! +15 coins', 'fx_star', item.x, item.y - 0.08);
    } else if (item.kind === 'pet') {
      item.bounce = 1.15;
      NS.playSfx(api, item.petSpecies === 'kitten' ? 'life_meow' : item.petSpecies === 'puppy' ? 'life_bark' : 'life_pop', 'gold');
      NS.spawnFx(st, 'fx_heart', item.x, item.y - 0.08, 5, 0.1, -0.16);
    }
  }

  exports.onMapStart = function (api) {
    var st = NS.ensureState(api);
    if (st.bgmOn) {
      try {
        api.sfx.startMusic();
      } catch (_e) {
        // ignore
      }
    }
    publishHud(api, st);
  };

  exports.onRestoreMatch = function (api) {
    var st = NS.ensureState(api);
    st.drag = null;
    st.activePicker = null;
    st.roomPanX = 0;
    st.roomPanTarget = 0;
    st.roomPanPendingView = null;
    publishHud(api, st);
  };

  exports.onUpdate = function (api, dt) {
    var st = NS.ensureState(api);
    var step = Math.min(0.05, dt || 0.016);
    st.time += step;
    if (st.toastTimer > 0) st.toastTimer = Math.max(0, st.toastTimer - step);

    // Joystick / gamepad / HUD touch-stick controlled cursor
    if (typeof api.claimGamepadMove === 'function') api.claimGamepadMove();
    var jx = 0;
    var jy = 0;
    var stick = api.gamepadStick;
    var gpMove = api.gamepadMove;
    var tMove = api.touchMove;
    if (stick && (Math.abs(stick.dx) > 0.05 || Math.abs(stick.dy) > 0.05)) {
      jx = stick.dx;
      jy = stick.dy;
    } else if (gpMove && (Math.abs(gpMove.dx) > 0.05 || Math.abs(gpMove.dy) > 0.05)) {
      jx = gpMove.dx;
      jy = gpMove.dy;
    } else if (tMove && (Math.abs(tMove.dx) > 0.05 || Math.abs(tMove.dy) > 0.05)) {
      jx = tMove.dx;
      jy = tMove.dy;
    }
    if ((jx !== 0 || jy !== 0) && !st.activePicker) {
      var curSpeed = 0.62;
      st.cursor.active = true;
      st.cursor.x = Math.max(0.02, Math.min(0.98, st.cursor.x + jx * curSpeed * step));
      st.cursor.y = Math.max(0.04, Math.min(0.95, st.cursor.y + jy * curSpeed * step));
      var layCur = getLayout(api.viewW || 1280, api.viewH || 720);
      var csx = st.cursor.x * layCur.w;
      var csy = st.cursor.y * layCur.h;
      exports.onPointerMove(api, {
        wx: csx,
        wy: csy,
        screenX: csx,
        screenY: csy,
        button: st.drag ? 0 : -1,
        fromJoystick: true,
      });
    }

    // Building-entry fade transition
    if (st.transitionPhase === 'out') {
      st.transitionAlpha = Math.min(1, st.transitionAlpha + step * 4.8);
      if (st.transitionAlpha >= 1) {
        st.view = st.transitionTarget || 'town';
        var rm = NS.ROOMS[st.view];
        st.activeBuildingId = rm ? rm.buildingId : null;
        st.drag = null;
        if (rm) NS.getSelectedAvatar(st, st.view);
        NS.showToast(
          st,
          rm
            ? rm.title + (NS.getBuildingById(rm.buildingId).rooms.length > 1 ? ' — swipe walls to switch rooms!' : '')
            : 'Sunny Town — tap a building!',
          2.8
        );
        st.transitionPhase = 'in';
        publishHud(api, st);
      }
    } else if (st.transitionPhase === 'in') {
      st.transitionAlpha = Math.max(0, st.transitionAlpha - step * 4.4);
      if (st.transitionAlpha <= 0) st.transitionPhase = 'idle';
    }

    // Smooth horizontal room slide animation when not actively panning
    if ((!st.drag || st.drag.mode !== 'room_pan') && (Math.abs(st.roomPanX - st.roomPanTarget) > 0.002 || st.roomPanPendingView)) {
      var diff = st.roomPanTarget - st.roomPanX;
      st.roomPanX += diff * Math.min(1, step * 11);
      if (Math.abs(diff) <= 0.015) {
        if (st.roomPanPendingView) {
          st.view = st.roomPanPendingView;
          var newRm = NS.ROOMS[st.view];
          st.activeBuildingId = newRm ? newRm.buildingId : null;
          if (!st.roomPanPendingCarryId) {
            NS.getSelectedAvatar(st, st.view);
            NS.showToast(st, newRm ? newRm.title : 'Room', 2.0);
          }
        }
        st.roomPanX = 0;
        st.roomPanTarget = 0;
        st.roomPanDir = 0;
        st.roomPanPendingView = null;
        st.roomPanPendingCarryId = null;
        publishHud(api, st);
      }
    }

    var rKeys = Object.keys(st.rooms);
    for (var i = 0; i < rKeys.length; i++) {
      var rid = rKeys[i];
      var room = st.rooms[rid];
      for (var j = 0; j < room.items.length; j++) {
        var it = room.items[j];
        if (it.bounce > 0) it.bounce = Math.max(0, it.bounce - step * 4.5);
        if (it.freshGlow > 0) it.freshGlow = Math.max(0, it.freshGlow - step);
        if (it.waveTimer > 0) it.waveTimer = Math.max(0, it.waveTimer - step);
        if (it.sleepZzz > 0) {
          it.sleepZzz = Math.max(0, it.sleepZzz - step);
          if (rid === st.view && Math.random() < step * 1.9) {
            NS.spawnFx(st, 'fx_zzz', it.x + 0.03, it.y - 0.11, 1, 0.02, -0.1);
          }
        }
        if (it.kind === 'oven' && it.baking) {
          it.bakeTimer -= step;
          if (rid === st.view && Math.random() < step * 3.0) {
            NS.spawnFx(st, 'fx_steam', it.x, it.y - 0.08, 1, 0.03, -0.12);
          }
          if (it.bakeTimer <= 0) {
            it.baking = false;
            it.bakeTimer = 0;
            it.sprite = 'prop_oven_off';
            NS.spawnBakedPastry(api, st, room, it.x + 0.12, it.y + 0.06);
          }
        }
      }
    }

    for (var p = st.particles.length - 1; p >= 0; p--) {
      var pt = st.particles[p];
      pt.x += pt.vx * step;
      pt.y += pt.vy * step;
      pt.vy += 0.12 * step;
      pt.life -= step;
      if (pt.life <= 0) st.particles.splice(p, 1);
    }

    publishHud(api, st);
    return { skipDefaultUpdate: true };
  };

  exports.onPointerDown = function (api, ev) {
    var st = NS.ensureState(api);
    if (st.transitionPhase !== 'idle' || st.activePicker) return true;
    var lay = getLayout(api.viewW || 1280, api.viewH || 720);

    if (st.view === 'town') {
      var hits = lay.buildingHits || [];
      for (var i = 0; i < hits.length; i++) {
        var hit = hits[i];
        if (ev.screenX >= hit.x && ev.screenX <= hit.x + hit.w && ev.screenY >= hit.y && ev.screenY <= hit.y + hit.h) {
          var b = NS.getBuildingById(hit.id);
          if (b) {
            NS.playSfx(api, 'life_bell', 'gold');
            NS.beginTransition(st, b.entryRoom);
            return true;
          }
        }
      }
      return true;
    }

    // Check side room arrow buttons drawn on canvas edges
    if (lay.leftArrow && ev.screenX >= lay.leftArrow.x && ev.screenX <= lay.leftArrow.x + lay.leftArrow.w && ev.screenY >= lay.leftArrow.y && ev.screenY <= lay.leftArrow.y + lay.leftArrow.h) {
      var pr = NS.getNeighborRoom(st.view, -1);
      if (pr) NS.startRoomSlide(api, st, pr, -1);
      return true;
    }
    if (lay.rightArrow && ev.screenX >= lay.rightArrow.x && ev.screenX <= lay.rightArrow.x + lay.rightArrow.w && ev.screenY >= lay.rightArrow.y && ev.screenY <= lay.rightArrow.y + lay.rightArrow.h) {
      var nr = NS.getNeighborRoom(st.view, 1);
      if (nr) NS.startRoomSlide(api, st, nr, 1);
      return true;
    }

    var room = NS.getRoomState(st, st.view);
    var nx = (ev.screenX - lay.roomX) / Math.max(1, lay.roomW);
    var ny = (ev.screenY - lay.roomY) / Math.max(1, lay.roomH);
    var item = findHitItem(room, nx, ny);
    if (item) {
      var maxZ = 1;
      for (var j = 0; j < room.items.length; j++) {
        if ((room.items[j].z || 0) >= maxZ) maxZ = (room.items[j].z || 0) + 1;
      }
      item.z = maxZ;
      item.bounce = 0.6;
      if (item.kind === 'avatar') st.selectedAvatarId = item.id;
      st.drag = {
        mode: 'item',
        itemId: item.id,
        roomId: st.view,
        offsetX: item.x - nx,
        offsetY: item.y - ny,
        startX: nx,
        startY: ny,
        moved: false,
      };
      NS.playSfx(api, 'life_pop', 'melee');
      publishHud(api, st);
      return true;
    }

    // Empty background click/drag -> horizontal room pan!
    st.drag = {
      mode: 'room_pan',
      roomId: st.view,
      startX: nx,
      startY: ny,
      lastX: nx,
      velX: 0,
      moved: false,
    };
    st.roomPanPendingView = null;
    st.roomPanTarget = 0;
    return true;
  };

  exports.onPointerMove = function (api, ev) {
    var st = NS.ensureState(api);
    if (!ev || !ev.fromJoystick) {
      st.cursor.active = false;
    }
    var lay = getLayout(api.viewW || 1280, api.viewH || 720);

    if (st.view === 'town') {
      var hovered = null;
      var hits = lay.buildingHits || [];
      for (var i = 0; i < hits.length; i++) {
        var hit = hits[i];
        if (ev.screenX >= hit.x && ev.screenX <= hit.x + hit.w && ev.screenY >= hit.y && ev.screenY <= hit.y + hit.h) {
          hovered = hit.id;
          break;
        }
      }
      st.hoveredBuildingId = hovered;
      return;
    }

    if (!st.drag || st.drag.roomId !== st.view) return;
    var nx = (ev.screenX - lay.roomX) / Math.max(1, lay.roomW);
    var ny = (ev.screenY - lay.roomY) / Math.max(1, lay.roomH);

    if (st.drag.mode === 'room_pan') {
      var dxPan = nx - st.drag.startX;
      st.drag.velX = nx - st.drag.lastX;
      st.drag.lastX = nx;
      if (Math.abs(dxPan) > 0.015) st.drag.moved = true;
      var hasLeft = Boolean(NS.getNeighborRoom(st.view, -1));
      var hasRight = Boolean(NS.getNeighborRoom(st.view, 1));
      // Rubber-band resistance when there is no neighbor room in that direction
      if ((dxPan > 0 && !hasLeft) || (dxPan < 0 && !hasRight)) {
        st.roomPanX = dxPan * 0.22;
      } else {
        st.roomPanX = Math.max(-0.98, Math.min(0.98, dxPan));
      }
      return;
    }

    var room = NS.getRoomState(st, st.view);
    var item = null;
    for (var j = 0; j < room.items.length; j++) {
      if (room.items[j].id === st.drag.itemId) {
        item = room.items[j];
        break;
      }
    }
    if (!item) return;
    item.x = Math.max(0.03, Math.min(0.97, nx + st.drag.offsetX));
    item.y = Math.max(0.36, Math.min(0.90, ny + st.drag.offsetY));
    var dx = nx - st.drag.startX;
    var dy = ny - st.drag.startY;
    if (dx * dx + dy * dy > 0.0008) st.drag.moved = true;
  };

  exports.onPointerUp = function (api) {
    var st = NS.ensureState(api);
    if (!st.drag) return;
    var d = st.drag;
    st.drag = null;
    if (d.roomId !== st.view) return;

    if (d.mode === 'room_pan') {
      var prev = NS.getNeighborRoom(st.view, -1);
      var next = NS.getNeighborRoom(st.view, 1);
      if (prev && (st.roomPanX > 0.19 || d.velX > 0.035)) {
        st.roomPanTarget = 1;
        st.roomPanDir = -1;
        st.roomPanPendingView = prev;
        NS.playSfx(api, 'life_pop', 'melee');
      } else if (next && (st.roomPanX < -0.19 || d.velX < -0.035)) {
        st.roomPanTarget = -1;
        st.roomPanDir = 1;
        st.roomPanPendingView = next;
        NS.playSfx(api, 'life_pop', 'melee');
      } else {
        st.roomPanTarget = 0;
        st.roomPanPendingView = null;
      }
      return;
    }

    var room = NS.getRoomState(st, d.roomId);
    var item = null;
    for (var i = 0; i < room.items.length; i++) {
      if (room.items[i].id === d.itemId) {
        item = room.items[i];
        break;
      }
    }
    if (!item) return;
    if (!d.moved) handleTap(api, st, d.roomId, item);
    else resolveDrop(api, st, d.roomId, item);
    publishHud(api, st);
  };

  function handleWardrobePick(api, st, pickId) {
    st.activePicker = null;
    if (!pickId || pickId === 'picker_close' || st.view === 'town') {
      publishHud(api, st);
      return true;
    }
    var room = NS.getRoomState(st, st.view);
    var av = NS.getSelectedAvatar(st, st.view);
    if (!av) {
      publishHud(api, st);
      return true;
    }
    var meta = null;
    for (var i = 0; i < NS.WARDROBE_ITEMS.length; i++) {
      if (NS.WARDROBE_ITEMS[i].id === pickId) {
        meta = NS.WARDROBE_ITEMS[i];
        break;
      }
    }
    if (meta) {
      NS.equipWearableOnAvatar(api, st, room, av, meta.slot, meta.sprite, meta.label);
    }
    publishHud(api, st);
    return true;
  }

  function handleFriendsPick(api, st, friendId) {
    st.activePicker = null;
    if (!friendId || friendId === 'picker_close' || st.view === 'town') {
      publishHud(api, st);
      return true;
    }
    var room = NS.getRoomState(st, st.view);
    var cat = null;
    for (var i = 0; i < NS.AVATAR_CATALOG.length; i++) {
      if (NS.AVATAR_CATALOG[i].id === friendId) {
        cat = NS.AVATAR_CATALOG[i];
        break;
      }
    }
    if (!cat) {
      publishHud(api, st);
      return true;
    }
    // Focus if already in this room, otherwise move from another room or summon fresh
    for (var j = 0; j < room.items.length; j++) {
      var ex = room.items[j];
      if (ex.kind === 'avatar' && ex.sprite.indexOf(cat.id) >= 0) {
        st.selectedAvatarId = ex.id;
        ex.bounce = 1.3;
        ex.waveTimer = 1.1;
        NS.spawnFx(st, 'fx_heart', ex.x, ex.y - 0.11, 5, 0.08, -0.14);
        NS.showToast(st, ex.name + ' waves hello!', 2.2);
        NS.playSfx(api, 'life_pop', 'gold');
        publishHud(api, st);
        return true;
      }
    }
    st.nextItemSeq += 1;
    var summoned = {
      id: 'friend_' + cat.id + '_' + st.nextItemSeq,
      kind: 'avatar',
      sprite: cat.baseSprite,
      petSpecies: null,
      name: cat.name,
      x: 0.48 + (Math.random() - 0.5) * 0.16,
      y: 0.68,
      z: 10,
      scale: 1.35,
      homeX: 0.5,
      homeY: 0.68,
      on: false,
      hat: cat.defaultHat || null,
      acc: null,
      outfit: cat.defaultOutfit || null,
      holding: null,
      cleanState: null,
      baking: false,
      bakeTimer: 0,
      customer: false,
      bounce: 1.3,
      sleepZzz: 0,
      freshGlow: 1.2,
      waveTimer: 1.2,
      happiness: 0,
    };
    room.items.push(summoned);
    st.selectedAvatarId = summoned.id;
    NS.spawnFx(st, 'fx_sparkle', summoned.x, summoned.y - 0.08, 7, 0.12, -0.16);
    NS.showToast(st, cat.name + ' joined ' + NS.ROOMS[st.view].title + '!', 2.4);
    NS.playSfx(api, 'life_bell', 'gold');
    publishHud(api, st);
    return true;
  }

  exports.onHudAction = function (api, actionId, payload) {
    var st = NS.ensureState(api);
    // Unwrap GameHud wrapper events ('top_action', 'control_tap', 'control_down')
    if (actionId === 'wardrobe_pick') return handleWardrobePick(api, st, String(payload || ''));
    if (actionId === 'friends_pick') return handleFriendsPick(api, st, String(payload || ''));
    if (actionId === 'control_up') return false;

    var resolved =
      (actionId === 'top_action' || actionId === 'control_tap' || actionId === 'control_down') &&
      typeof payload === 'string'
        ? payload
        : actionId;

    if (resolved === 'life_town') {
      NS.playSfx(api, 'life_pop', 'melee');
      NS.beginTransition(st, 'town');
      return true;
    }
    if (resolved === 'life_house') {
      NS.playSfx(api, 'life_bell', 'gold');
      NS.beginTransition(st, 'house_living');
      return true;
    }
    if (resolved === 'life_bakery') {
      NS.playSfx(api, 'life_bell', 'gold');
      NS.beginTransition(st, 'bakery_counter');
      return true;
    }
    if (resolved === 'life_petshop') {
      NS.playSfx(api, 'life_bark', 'gold');
      NS.beginTransition(st, 'petshop_spa');
      return true;
    }
    if (resolved === 'life_prev_room') {
      var pr = NS.getNeighborRoom(st.view, -1);
      if (pr) NS.startRoomSlide(api, st, pr, -1);
      return true;
    }
    if (resolved === 'life_next_room') {
      var nr = NS.getNeighborRoom(st.view, 1);
      if (nr) NS.startRoomSlide(api, st, nr, 1);
      return true;
    }
    if (resolved.indexOf('life_room_') === 0) {
      var rid = resolved.slice(10);
      if (NS.ROOMS[rid]) {
        NS.startRoomSlide(api, st, rid);
      }
      return true;
    }
    if (resolved === 'life_wardrobe' && st.view !== 'town') {
      st.activePicker = st.activePicker === 'wardrobe' ? null : 'wardrobe';
      NS.playSfx(api, 'life_pop', 'gold');
      publishHud(api, st);
      return true;
    }
    if (resolved === 'life_friends' && st.view !== 'town') {
      st.activePicker = st.activePicker === 'friends' ? null : 'friends';
      NS.playSfx(api, 'life_pop', 'gold');
      publishHud(api, st);
      return true;
    }
    if (resolved === 'life_drop_item' && st.view !== 'town') {
      var rObj = NS.getRoomState(st, st.view);
      var avDrop = NS.getSelectedAvatar(st, st.view);
      if (avDrop && avDrop.holding) {
        NS.characterDropItem(api, st, rObj, avDrop, false);
        publishHud(api, st);
      }
      return true;
    }
    if (resolved === 'life_bgm') {
      st.bgmOn = !st.bgmOn;
      try {
        if (st.bgmOn) api.sfx.startMusic();
        else api.sfx.stopMusic();
      } catch (_e) {
        // ignore
      }
      publishHud(api, st);
      return true;
    }
    if (resolved === 'life_reset') {
      if (st.view === 'town') {
        NS.grantReward(api, st, 'town_bonus', 10, 0, 'Sunny day bonus! +10 coins', 'fx_star', 0.5, 0.45);
      } else {
        NS.resetRoomState(st, st.view);
        NS.playSfx(api, 'life_reward', 'skill');
      }
      publishHud(api, st);
      return true;
    }
    for (var i = 0; i < NS.EMOTE_BUTTONS.length; i++) {
      var em = NS.EMOTE_BUTTONS[i];
      if (em.id === resolved) {
        var avEm = st.view !== 'town' ? NS.getSelectedAvatar(st, st.view) : null;
        var fxX = avEm ? avEm.x : 0.5;
        var fxY = avEm ? avEm.y - 0.12 : 0.48;
        if (avEm) {
          avEm.bounce = 1.25;
          avEm.waveTimer = 1.0;
        }
        NS.spawnFx(st, em.fxSprite, fxX, fxY, 8, 0.20, -0.2);
        NS.playSfx(api, em.id === 'emote_music' ? 'life_bell' : 'life_reward', 'gold');
        NS.showToast(st, (avEm ? avEm.name + ': ' : '') + em.label + '!');
        publishHud(api, st);
        return true;
      }
    }
    return false;
  };

  exports.onKeyDown = function (api, key) {
    var st = NS.ensureState(api);
    var k = String(key || '').toLowerCase();
    if (k === 'escape' && st.activePicker) {
      st.activePicker = null;
      publishHud(api, st);
      return true;
    }
    if (k === 'm') return exports.onHudAction(api, 'life_bgm');
    if (k === 't' || k === 'backspace') return exports.onHudAction(api, 'life_town');
    if (k === 'c' && st.view !== 'town') return exports.onHudAction(api, 'life_wardrobe');
    if (k === 'f' && st.view !== 'town') return exports.onHudAction(api, 'life_friends');
    if ((k === 'arrowleft' || k === 'a') && st.view !== 'town') return exports.onHudAction(api, 'life_prev_room');
    if ((k === 'arrowright' || k === 'd') && st.view !== 'town') return exports.onHudAction(api, 'life_next_room');
    if (k === '1') return exports.onHudAction(api, 'life_house');
    if (k === '2') return exports.onHudAction(api, 'life_bakery');
    if (k === '3') return exports.onHudAction(api, 'life_petshop');
    return false;
  };

  exports.onGamepadButton = function (api, action) {
    var st = NS.ensureState(api);
    if (action === 'attackMove') {
      st.cursor.active = true;
      var lay = getLayout(api.viewW || 1280, api.viewH || 720);
      var sx = st.cursor.x * lay.w;
      var sy = st.cursor.y * lay.h;
      var ev = { wx: sx, wy: sy, screenX: sx, screenY: sy, button: 0, fromJoystick: true };
      if (st.drag) {
        exports.onPointerUp(api, ev);
      } else {
        exports.onPointerDown(api, ev);
        // Immediately complete click on town buildings or room edge arrows
        if (!st.drag) {
          publishHud(api, st);
        }
      }
      return true;
    }
    if (action === 'abilityE') {
      if (st.drag) {
        var layCancel = getLayout(api.viewW || 1280, api.viewH || 720);
        exports.onPointerUp(api, {
          wx: st.cursor.x * layCancel.w,
          wy: st.cursor.y * layCancel.h,
          screenX: st.cursor.x * layCancel.w,
          screenY: st.cursor.y * layCancel.h,
          button: 0,
          fromJoystick: true,
        });
        return true;
      }
      if (st.activePicker) {
        st.activePicker = null;
        publishHud(api, st);
        return true;
      }
      if (st.view !== 'town') return exports.onHudAction(api, 'life_town');
      return exports.onHudAction(api, 'life_petshop');
    }
    if (action === 'stop' && st.view !== 'town') return exports.onHudAction(api, 'life_prev_room');
    if (action === 'abilityR') {
      if (st.view !== 'town') return exports.onHudAction(api, 'life_next_room');
      return exports.onHudAction(api, 'life_town');
    }
    if (action === 'abilityQ') {
      return st.view === 'town'
        ? exports.onHudAction(api, 'life_house')
        : exports.onHudAction(api, 'life_wardrobe');
    }
    if (action === 'abilityW') {
      return st.view === 'town'
        ? exports.onHudAction(api, 'life_bakery')
        : exports.onHudAction(api, 'life_friends');
    }
    if (action === 'shop') {
      return st.view === 'town'
        ? exports.onHudAction(api, 'life_petshop')
        : exports.onHudAction(api, 'life_drop_item');
    }
    if (action === 'recall') return exports.onHudAction(api, 'life_town');
    return false;
  };
})();
