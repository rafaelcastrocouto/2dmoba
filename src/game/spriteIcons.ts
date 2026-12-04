import { PAL } from './palette';
import type { SpriteCanvasContextLike } from './sprites';

function px(cx: SpriteCanvasContextLike, x: number, y: number, w: number, h: number, color: string) {
  cx.fillStyle = color;
  cx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawIconFrame(cx: SpriteCanvasContextLike, bgDark: string, bgMid: string, bgGlow?: string) {
  px(cx, 0, 0, 32, 32, PAL.ink);
  px(cx, 2, 2, 28, 28, bgDark);
  px(cx, 3, 3, 26, 22, bgMid);
  if (bgGlow) {
    px(cx, 6, 6, 20, 14, bgGlow);
  }
  // Subtle corner bevel accents
  px(cx, 2, 2, 3, 3, PAL.bronzeDark);
  px(cx, 27, 2, 3, 3, PAL.bronzeDark);
  px(cx, 2, 27, 3, 3, PAL.bronzeDark);
  px(cx, 27, 27, 3, 3, PAL.bronzeDark);
}

export function drawSkillOrItemIcon(cx: SpriteCanvasContextLike, key: string): void {
  switch (key) {
    // -----------------------------------------------------------------
    // HERACLES SKILLS
    // -----------------------------------------------------------------
    case 'heracles_Q': {
      // Nemean Slam: Battle club smashing cracked earth + shockwave
      drawIconFrame(cx, '#3b1c14', '#5c2c1d', '#7a3d24');
      // Shockwave rings at bottom
      px(cx, 4, 22, 24, 5, PAL.ink);
      px(cx, 5, 23, 22, 3, PAL.orangeMid);
      px(cx, 7, 22, 18, 2, PAL.goldShine);
      px(cx, 3, 20, 3, 3, PAL.goldBright);
      px(cx, 26, 20, 3, 3, PAL.goldBright);
      // Heavy club angled downward
      px(cx, 12, 4, 10, 19, PAL.ink);
      px(cx, 13, 5, 8, 17, PAL.barkMid);
      px(cx, 14, 6, 4, 13, PAL.earthLight);
      px(cx, 12, 16, 10, 6, PAL.barkDark);
      // Iron bands & spikes
      px(cx, 12, 9, 10, 2, PAL.stoneLight);
      px(cx, 12, 17, 10, 2, PAL.stoneLight);
      px(cx, 10, 11, 2, 2, PAL.stoneHi);
      px(cx, 22, 14, 2, 2, PAL.stoneHi);
      // Impact sparks
      px(cx, 8, 17, 2, 2, PAL.goldShine);
      px(cx, 22, 18, 2, 2, PAL.goldShine);
      break;
    }

    case 'heracles_W': {
      // Lion's Hide: Golden Nemean Lion shield/head aura
      drawIconFrame(cx, '#3d2810', '#694418', '#8a5d1f');
      // Mane outline & layers
      px(cx, 5, 5, 22, 22, PAL.ink);
      px(cx, 6, 6, 20, 20, PAL.goldDeep);
      px(cx, 7, 7, 18, 17, PAL.goldMid);
      px(cx, 9, 5, 4, 4, PAL.goldBright);
      px(cx, 19, 5, 4, 4, PAL.goldBright);
      // Lion face
      px(cx, 10, 10, 12, 12, PAL.ink);
      px(cx, 11, 11, 10, 10, PAL.goldBright);
      px(cx, 12, 11, 8, 5, PAL.goldShine);
      // Fierce eyes & nose
      px(cx, 12, 14, 2, 2, PAL.redMid);
      px(cx, 18, 14, 2, 2, PAL.redMid);
      px(cx, 15, 16, 2, 2, PAL.barkDeep);
      // Fangs
      px(cx, 12, 19, 2, 3, PAL.parchment);
      px(cx, 18, 19, 2, 3, PAL.parchment);
      px(cx, 14, 20, 4, 2, PAL.redDeep);
      break;
    }

    case 'heracles_E': {
      // Hydra Cleave: Sweeping crimson-gold crescent slash
      drawIconFrame(cx, '#331217', '#591b22', '#7d262b');
      // Sweeping arc slash
      px(cx, 5, 6, 22, 5, PAL.goldShine);
      px(cx, 20, 8, 7, 15, PAL.goldBright);
      px(cx, 15, 19, 10, 6, PAL.orangeMid);
      px(cx, 6, 9, 15, 4, PAL.redBright);
      px(cx, 16, 12, 7, 8, PAL.redMid);
      // Dark outline accents on slash
      px(cx, 4, 5, 23, 2, PAL.ink);
      px(cx, 26, 7, 2, 16, PAL.ink);
      // Hydra fangs cleaved below
      px(cx, 7, 18, 8, 8, PAL.ink);
      px(cx, 8, 19, 6, 6, PAL.jadeMid);
      px(cx, 9, 20, 2, 2, PAL.goldBright);
      px(cx, 11, 23, 2, 2, PAL.parchment);
      break;
    }

    case 'heracles_R': {
      // Wrath of Olympus: Olympian thunderbolt crashing into ground
      drawIconFrame(cx, '#2e1e0f', '#573918', '#80521e');
      // Shockwave at base
      px(cx, 4, 23, 24, 5, PAL.ink);
      px(cx, 6, 24, 20, 3, PAL.orangeMid);
      px(cx, 9, 24, 14, 2, PAL.goldShine);
      // Lightning bolt
      px(cx, 15, 3, 9, 7, PAL.ink);
      px(cx, 11, 9, 11, 7, PAL.ink);
      px(cx, 13, 15, 9, 9, PAL.ink);
      px(cx, 16, 4, 6, 5, PAL.goldBright);
      px(cx, 12, 10, 9, 5, PAL.goldShine);
      px(cx, 14, 16, 6, 6, PAL.goldBright);
      px(cx, 15, 17, 3, 4, '#ffffff');
      // Side sparks
      px(cx, 6, 12, 3, 2, PAL.goldShine);
      px(cx, 24, 14, 3, 2, PAL.goldShine);
      break;
    }

    // -----------------------------------------------------------------
    // ARTEMIS SKILLS
    // -----------------------------------------------------------------
    case 'artemis_Q': {
      // Piercing Moonshot: Crescent bow & glowing lunar arrow
      drawIconFrame(cx, '#112e26', '#1c4d3e', '#266b54');
      // Silver crescent bow
      px(cx, 6, 5, 7, 4, PAL.ink);
      px(cx, 5, 9, 5, 14, PAL.ink);
      px(cx, 6, 23, 7, 4, PAL.ink);
      px(cx, 7, 6, 4, 3, PAL.stoneHi);
      px(cx, 6, 9, 3, 14, PAL.stoneLight);
      px(cx, 7, 23, 4, 3, PAL.stoneHi);
      // Bowstring
      px(cx, 11, 8, 1, 16, PAL.cyanHi);
      // Glowing lunar arrow piercing right
      px(cx, 8, 14, 19, 4, PAL.ink);
      px(cx, 9, 15, 15, 2, PAL.cyanBright);
      px(cx, 18, 12, 8, 8, PAL.ink);
      px(cx, 20, 13, 5, 6, PAL.cyanHi);
      px(cx, 24, 15, 3, 2, '#ffffff');
      px(cx, 5, 14, 4, 4, PAL.jadeHi);
      break;
    }

    case 'artemis_W': {
      // Snare of the Grove: Thorny emerald vine ring + steel trap
      drawIconFrame(cx, '#13301c', '#1f4f2b', '#2b6b3a');
      // Vine ring
      px(cx, 6, 8, 20, 16, PAL.ink);
      px(cx, 8, 10, 16, 12, PAL.jadeDeep);
      px(cx, 7, 9, 18, 3, PAL.jadeBright);
      px(cx, 7, 20, 18, 3, PAL.jadeMid);
      px(cx, 7, 10, 3, 12, PAL.jadeBright);
      px(cx, 22, 10, 3, 12, PAL.jadeMid);
      // Trap teeth inside
      px(cx, 10, 13, 3, 3, PAL.stoneHi);
      px(cx, 15, 12, 2, 4, PAL.stoneHi);
      px(cx, 19, 13, 3, 3, PAL.stoneHi);
      px(cx, 11, 17, 3, 3, PAL.stoneLight);
      px(cx, 18, 17, 3, 3, PAL.stoneLight);
      // Glowing golden rune center
      px(cx, 14, 15, 4, 3, PAL.goldShine);
      // Thorns / leaves
      px(cx, 5, 7, 3, 3, PAL.leafSun);
      px(cx, 24, 22, 3, 3, PAL.leafSun);
      break;
    }

    case 'artemis_E': {
      // Stag's Dash: Swift silver-emerald stag leap + wind lines
      drawIconFrame(cx, '#133329', '#1e5442', '#287359');
      // Wind trails
      px(cx, 4, 12, 9, 2, PAL.cyanHi);
      px(cx, 3, 17, 11, 2, PAL.jadeHi);
      px(cx, 5, 22, 8, 2, PAL.cyanBright);
      // Stag body & head leaping right
      px(cx, 10, 14, 14, 8, PAL.ink);
      px(cx, 11, 15, 12, 6, PAL.stoneHi);
      px(cx, 19, 9, 7, 8, PAL.ink);
      px(cx, 20, 10, 5, 6, PAL.parchment);
      px(cx, 25, 11, 3, 3, PAL.parchment);
      // Antlers
      px(cx, 18, 4, 2, 6, PAL.goldShine);
      px(cx, 22, 4, 2, 6, PAL.goldShine);
      px(cx, 16, 5, 3, 2, PAL.goldBright);
      px(cx, 23, 5, 3, 2, PAL.goldBright);
      // Leaping legs
      px(cx, 10, 21, 3, 5, PAL.stoneHi);
      px(cx, 20, 20, 4, 5, PAL.stoneHi);
      break;
    }

    case 'artemis_R': {
      // Rain of Silver: Volley of 3 falling arrows + crescent moon
      drawIconFrame(cx, '#122638', '#1d3c59', '#29547a');
      // Crescent moon top-left
      px(cx, 5, 5, 7, 7, PAL.goldShine);
      px(cx, 8, 6, 5, 5, '#1d3c59');
      // Three diagonal falling arrows
      [
        [13, 6],
        [19, 8],
        [9, 13],
      ].forEach(([ax, ay]) => {
        px(cx, ax, ay, 3, 12, PAL.ink);
        px(cx, ax + 1, ay + 1, 2, 9, PAL.cyanHi);
        px(cx, ax - 1, ay + 9, 5, 4, PAL.ink);
        px(cx, ax, ay + 10, 3, 2, '#ffffff');
        px(cx, ax, ay, 3, 2, PAL.jadeHi);
      });
      break;
    }

    // -----------------------------------------------------------------
    // HADES SKILLS
    // -----------------------------------------------------------------
    case 'hades_Q': {
      // Soul Flay: Spectral skull bolt with violet flames
      drawIconFrame(cx, '#221036', '#3a1b5c', '#542785');
      // Flame aura
      px(cx, 8, 5, 16, 12, PAL.purpMid);
      px(cx, 11, 3, 10, 6, PAL.purpBright);
      px(cx, 14, 4, 4, 4, PAL.purpHi);
      // Skull
      px(cx, 9, 10, 14, 15, PAL.ink);
      px(cx, 10, 11, 12, 11, PAL.parchment);
      px(cx, 12, 12, 8, 6, '#ffffff');
      px(cx, 12, 21, 8, 4, PAL.stoneLight);
      // Glowing eye sockets
      px(cx, 11, 15, 4, 4, PAL.ink);
      px(cx, 17, 15, 4, 4, PAL.ink);
      px(cx, 12, 16, 2, 2, PAL.purpBright);
      px(cx, 18, 16, 2, 2, PAL.purpBright);
      // Teeth
      px(cx, 13, 22, 1, 2, PAL.ink);
      px(cx, 16, 22, 1, 2, PAL.ink);
      px(cx, 18, 22, 1, 2, PAL.ink);
      break;
    }

    case 'hades_W': {
      // Chains of Tartarus: Crossed iron & glowing amethyst chains
      drawIconFrame(cx, '#1e132b', '#331e4a', '#4a2c6b');
      // Diagonal chain links bottom-left -> top-right
      for (let i = 0; i < 4; i++) {
        const lx = 5 + i * 5;
        const ly = 21 - i * 5;
        px(cx, lx, ly, 7, 6, PAL.ink);
        px(cx, lx + 1, ly + 1, 5, 4, PAL.stoneLight);
        px(cx, lx + 2, ly + 2, 3, 2, PAL.purpBright);
      }
      // Diagonal chain links top-left -> bottom-right
      for (let i = 0; i < 4; i++) {
        const lx = 5 + i * 5;
        const ly = 6 + i * 5;
        px(cx, lx, ly, 7, 6, PAL.ink);
        px(cx, lx + 1, ly + 1, 5, 4, PAL.stoneHi);
        px(cx, lx + 2, ly + 2, 3, 2, PAL.purpDeep);
      }
      // Central spectral lock sigil
      px(cx, 12, 12, 8, 8, PAL.ink);
      px(cx, 13, 13, 6, 6, PAL.purpBright);
      px(cx, 15, 15, 2, 2, PAL.purpHi);
      break;
    }

    case 'hades_E': {
      // Wraith Step: Shadowy hooded wraith emerging from portal
      drawIconFrame(cx, '#1a1129', '#2e1d47', '#432b69');
      // Swirl portal at feet
      px(cx, 5, 21, 22, 6, PAL.ink);
      px(cx, 6, 22, 20, 4, PAL.purpMid);
      px(cx, 9, 23, 14, 2, PAL.purpHi);
      // Hooded silhouette
      px(cx, 10, 6, 12, 17, PAL.ink);
      px(cx, 11, 7, 10, 15, PAL.purpDark);
      px(cx, 12, 8, 8, 8, PAL.ink);
      // Glowing wraith eyes
      px(cx, 13, 11, 2, 2, PAL.cyanHi);
      px(cx, 17, 11, 2, 2, PAL.cyanHi);
      // Wispy cloak edges
      px(cx, 8, 17, 3, 5, PAL.purpBright);
      px(cx, 21, 16, 3, 5, PAL.purpBright);
      break;
    }

    case 'hades_R': {
      // Dawn of the Dead: Underworld vortex with reaching hands & runes
      drawIconFrame(cx, '#180c24', '#2d1445', '#471e6e');
      // Vortex concentric rings
      px(cx, 4, 15, 24, 11, PAL.ink);
      px(cx, 5, 16, 22, 9, PAL.purpDark);
      px(cx, 8, 17, 16, 7, PAL.purpMid);
      px(cx, 11, 18, 10, 5, PAL.purpBright);
      px(cx, 13, 19, 6, 3, PAL.purpHi);
      // Skeletal hands reaching upward
      px(cx, 8, 7, 5, 12, PAL.ink);
      px(cx, 9, 8, 3, 10, PAL.stoneHi);
      px(cx, 7, 7, 2, 4, PAL.stoneHi);
      px(cx, 19, 6, 5, 13, PAL.ink);
      px(cx, 20, 7, 3, 11, PAL.stoneHi);
      px(cx, 23, 7, 2, 4, PAL.stoneHi);
      px(cx, 14, 5, 4, 8, PAL.stoneLight);
      break;
    }

    // -----------------------------------------------------------------
    // DIONYSUS SKILLS
    // -----------------------------------------------------------------
    case 'dionysus_Q': {
      // Grape Toss: Cluster of purple grapes + green leaf + toxic splash
      drawIconFrame(cx, '#2b192e', '#47284d', '#633769');
      // Green vine leaf
      px(cx, 13, 4, 8, 5, PAL.ink);
      px(cx, 14, 5, 6, 3, PAL.leafBright);
      px(cx, 15, 5, 3, 2, PAL.leafSun);
      // Grape berries cluster
      [
        [9, 9],
        [15, 9],
        [20, 10],
        [11, 14],
        [17, 14],
        [14, 19],
      ].forEach(([gx, gy]) => {
        px(cx, gx, gy, 6, 6, PAL.ink);
        px(cx, gx + 1, gy + 1, 4, 4, PAL.purpMid);
        px(cx, gx + 1, gy + 1, 2, 2, PAL.purpHi);
      });
      // Wine/poison splash droplets
      px(cx, 6, 23, 4, 3, PAL.jadeBright);
      px(cx, 21, 22, 5, 4, PAL.orangeHi);
      px(cx, 12, 25, 8, 3, PAL.jadeHi);
      break;
    }

    case 'dionysus_W': {
      // Wine of Madness: Golden Greek chalice overflowing with crimson wine
      drawIconFrame(cx, '#361922', '#5c2633', '#803443');
      // Gold goblet body
      px(cx, 7, 8, 18, 10, PAL.ink);
      px(cx, 8, 9, 16, 8, PAL.goldBright);
      px(cx, 9, 10, 6, 6, PAL.goldShine);
      px(cx, 14, 17, 4, 6, PAL.ink);
      px(cx, 15, 17, 2, 6, PAL.goldMid);
      px(cx, 10, 23, 12, 4, PAL.ink);
      px(cx, 11, 24, 10, 2, PAL.goldBright);
      // Overflowing wine & bubbles
      px(cx, 8, 7, 16, 4, PAL.redMid);
      px(cx, 10, 6, 12, 3, PAL.redBright);
      px(cx, 9, 11, 3, 6, PAL.redBright);
      px(cx, 20, 11, 2, 4, PAL.purpBright);
      px(cx, 13, 4, 2, 2, PAL.purpHi);
      px(cx, 18, 4, 2, 2, PAL.redHi);
      break;
    }

    case 'dionysus_E': {
      // Reveler's Charge: Thyrsus pinecone staff thrusting through amber wave
      drawIconFrame(cx, '#3b1d0d', '#633114', '#8c471b');
      // Amber charge wave
      px(cx, 4, 10, 12, 12, PAL.orangeMid);
      px(cx, 6, 12, 10, 8, PAL.goldBright);
      px(cx, 3, 14, 6, 3, PAL.goldShine);
      // Diagonal thyrsus staff
      for (let i = 0; i < 14; i++) {
        px(cx, 7 + i, 23 - i, 3, 3, PAL.ink);
        px(cx, 8 + i, 23 - i, 2, 2, PAL.goldBright);
      }
      // Pinecone tip & ribbon
      px(cx, 19, 5, 8, 8, PAL.ink);
      px(cx, 20, 6, 6, 6, PAL.leafBright);
      px(cx, 21, 7, 4, 4, PAL.leafSun);
      px(cx, 16, 9, 4, 3, PAL.purpBright);
      break;
    }

    case 'dionysus_R': {
      // Bacchanalia: Swirling golden-crimson festival aura + grapes & ivy
      drawIconFrame(cx, '#36131c', '#5c1e2a', '#7d2837');
      // Outer glowing ring
      px(cx, 5, 5, 22, 22, PAL.ink);
      px(cx, 6, 6, 20, 20, PAL.orangeMid);
      px(cx, 8, 8, 16, 16, '#421721');
      px(cx, 9, 9, 14, 2, PAL.goldShine);
      px(cx, 9, 21, 14, 2, PAL.goldBright);
      // Ivy leaves & grapes inside vortex
      px(cx, 10, 11, 5, 5, PAL.leafBright);
      px(cx, 17, 16, 5, 5, PAL.leafSun);
      px(cx, 16, 10, 5, 5, PAL.purpBright);
      px(cx, 11, 17, 5, 5, PAL.purpMid);
      px(cx, 14, 14, 4, 4, PAL.goldShine);
      break;
    }

    // -----------------------------------------------------------------
    // OLYMPIAN FORGE SHOP ITEMS
    // -----------------------------------------------------------------
    case 'boots': {
      // Sandals of Hermes: Winged bronze-leather sandals
      drawIconFrame(cx, '#221833', '#3b2857', '#543a7a');
      // White-gold wings
      px(cx, 6, 5, 11, 11, PAL.ink);
      px(cx, 7, 6, 9, 9, PAL.parchment);
      px(cx, 8, 7, 6, 4, '#ffffff');
      px(cx, 5, 9, 5, 4, PAL.goldShine);
      // Sandal boot & sole
      px(cx, 11, 12, 12, 13, PAL.ink);
      px(cx, 12, 13, 9, 10, PAL.earthMid);
      px(cx, 13, 14, 5, 7, PAL.earthLight);
      px(cx, 11, 21, 15, 5, PAL.ink);
      px(cx, 12, 22, 13, 3, PAL.goldBright);
      // Straps
      px(cx, 12, 15, 9, 2, PAL.goldMid);
      px(cx, 12, 18, 9, 2, PAL.goldMid);
      break;
    }

    case 'sword': {
      // Bronze Xiphos: Leaf-bladed Greek bronze sword
      drawIconFrame(cx, '#381519', '#5c2227', '#7d2f34');
      // Diagonal blade (bottom-left hilt -> top-right tip)
      for (let i = 0; i < 15; i++) {
        const bx = 10 + i;
        const by = 20 - i;
        px(cx, bx - 1, by - 1, 5, 5, PAL.ink);
        px(cx, bx, by, 3, 3, PAL.goldBright);
        px(cx, bx, by, 2, 2, PAL.goldShine);
      }
      // Crossguard & leather grip & pommel
      px(cx, 7, 17, 8, 8, PAL.ink);
      px(cx, 8, 18, 6, 6, PAL.bronzeMid);
      px(cx, 5, 22, 5, 5, PAL.ink);
      px(cx, 6, 23, 3, 3, PAL.goldMid);
      px(cx, 11, 20, 4, 2, PAL.goldShine);
      break;
    }

    case 'shield': {
      // Aegis Breastplate: Ornate hoplite shield / breastplate
      drawIconFrame(cx, '#162b47', '#244570', '#33619c');
      px(cx, 6, 5, 20, 22, PAL.ink);
      px(cx, 7, 6, 18, 19, PAL.bronzeMid);
      px(cx, 8, 7, 16, 17, PAL.goldMid);
      px(cx, 10, 9, 12, 13, PAL.goldBright);
      // Central crimson-gold boss
      px(cx, 13, 12, 6, 6, PAL.ink);
      px(cx, 14, 13, 4, 4, PAL.redBright);
      px(cx, 15, 14, 2, 2, PAL.goldShine);
      // Highlight rim
      px(cx, 9, 7, 10, 2, PAL.goldShine);
      break;
    }

    case 'lyre': {
      // Apollo's Lyre: Golden crescent-horned lyre with glowing strings
      drawIconFrame(cx, '#38250e', '#5e3d16', '#82561f');
      // Soundboard base
      px(cx, 9, 18, 14, 9, PAL.ink);
      px(cx, 10, 19, 12, 7, PAL.bronzeMid);
      px(cx, 12, 20, 8, 4, PAL.goldBright);
      // Curved golden horns
      px(cx, 6, 7, 5, 13, PAL.ink);
      px(cx, 21, 7, 5, 13, PAL.ink);
      px(cx, 7, 8, 3, 11, PAL.goldBright);
      px(cx, 22, 8, 3, 11, PAL.goldBright);
      // Crossbar & glowing strings
      px(cx, 8, 6, 16, 4, PAL.ink);
      px(cx, 9, 7, 14, 2, PAL.goldShine);
      [12, 15, 17, 20].forEach((sx) => {
        px(cx, sx, 9, 1, 10, PAL.cyanHi);
      });
      break;
    }

    case 'trident': {
      // Poseidon's Trident: Sea-teal & gilded three-pronged trident
      drawIconFrame(cx, '#0d2938', '#15445c', '#1e5f80');
      // Diagonal gilded shaft
      for (let i = 0; i < 16; i++) {
        const tx = 6 + i;
        const ty = 24 - i;
        px(cx, tx, ty, 3, 3, PAL.ink);
        px(cx, tx + 1, ty, 2, 2, PAL.goldBright);
      }
      // Three prongs top-right
      px(cx, 17, 4, 3, 9, PAL.ink);
      px(cx, 18, 5, 2, 7, PAL.cyanHi);
      px(cx, 21, 5, 3, 9, PAL.ink);
      px(cx, 22, 6, 2, 7, '#ffffff');
      px(cx, 24, 9, 3, 8, PAL.ink);
      px(cx, 25, 10, 2, 6, PAL.cyanBright);
      // Crossbar
      px(cx, 16, 11, 11, 4, PAL.ink);
      px(cx, 17, 12, 9, 2, PAL.goldShine);
      break;
    }

    case 'hourglass': {
      // Chronos Hourglass: Ornate bronze frame with glowing golden sands of time
      drawIconFrame(cx, '#1e1633', '#332457', '#4a357d');
      // Top & bottom caps
      px(cx, 7, 4, 18, 4, PAL.ink);
      px(cx, 8, 5, 16, 2, PAL.goldBright);
      px(cx, 7, 24, 18, 4, PAL.ink);
      px(cx, 8, 25, 16, 2, PAL.goldBright);
      // Pillars
      px(cx, 8, 8, 3, 16, PAL.bronzeMid);
      px(cx, 21, 8, 3, 16, PAL.bronzeMid);
      // Glass chambers
      px(cx, 11, 8, 10, 7, PAL.cyanHi);
      px(cx, 13, 10, 6, 4, PAL.goldShine);
      px(cx, 14, 15, 4, 2, PAL.goldBright);
      px(cx, 11, 17, 10, 7, PAL.blueDark);
      px(cx, 12, 20, 8, 4, PAL.goldBright);
      px(cx, 14, 18, 4, 3, PAL.goldShine);
      break;
    }

    case 'fleece': {
      // Golden Fleece: Radiant curly golden ram's fleece
      drawIconFrame(cx, '#38220d', '#5c3814', '#85531d');
      px(cx, 5, 7, 22, 18, PAL.ink);
      px(cx, 7, 5, 18, 22, PAL.ink);
      px(cx, 6, 8, 20, 16, PAL.goldMid);
      px(cx, 8, 6, 16, 19, PAL.goldBright);
      // Curled golden wool tufts
      px(cx, 9, 8, 6, 5, PAL.goldShine);
      px(cx, 17, 8, 6, 5, PAL.goldShine);
      px(cx, 12, 13, 8, 6, PAL.goldShine);
      px(cx, 8, 17, 6, 5, PAL.parchment);
      px(cx, 18, 17, 6, 5, PAL.parchment);
      px(cx, 14, 10, 4, 3, '#ffffff');
      break;
    }

    case 'thunderbolt': {
      // Zeus Thunderbolt: Crackling white-gold Olympic lightning spear
      drawIconFrame(cx, '#182442', '#263a69', '#355294');
      px(cx, 14, 3, 11, 8, PAL.ink);
      px(cx, 10, 10, 12, 7, PAL.ink);
      px(cx, 12, 16, 10, 12, PAL.ink);
      px(cx, 15, 4, 8, 6, PAL.goldBright);
      px(cx, 11, 11, 9, 5, PAL.goldShine);
      px(cx, 13, 17, 7, 9, PAL.goldBright);
      px(cx, 15, 6, 4, 4, '#ffffff');
      px(cx, 13, 12, 5, 3, '#ffffff');
      px(cx, 15, 18, 3, 6, '#ffffff');
      // Electric sparks
      px(cx, 5, 9, 4, 2, PAL.cyanHi);
      px(cx, 23, 15, 4, 2, PAL.cyanHi);
      px(cx, 6, 21, 3, 2, PAL.goldShine);
      break;
    }

    default: {
      drawIconFrame(cx, PAL.uiBgDeep, PAL.uiBgMid);
      px(cx, 12, 12, 8, 8, PAL.goldBright);
      break;
    }
  }
}
