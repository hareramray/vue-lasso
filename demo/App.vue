<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { HitMode, ImageLassoSelection, LassoMode } from 'vue-lasso'

/* ── 1 · Gallery ─────────────────────────────────────────── */

const EMOJI = ['🦊', '🌵', '🍉', '🛰️', '🎈', '🐙', '🌊', '🍄', '⚡', '🪐', '🎲', '🧊']

interface Card {
  id: number
  emoji: string
  hue: number
}

const cards: Card[] = Array.from({ length: 96 }, (_, i) => ({
  id: i + 1,
  emoji: EMOJI[i % EMOJI.length],
  hue: (i * 23) % 360,
}))

const selectedCards = ref<Card[]>([])
const selectedIds = computed(() => new Set(selectedCards.value.map((c) => c.id)))
const mode = ref<LassoMode>('lasso')
const hitMode = ref<HitMode>('intersect')
const commit = ref<'live' | 'end'>('live')
const galleryRef = ref<{ selectAll: () => void; clear: () => void } | null>(null)

/* ── 2 · Scatter plot ────────────────────────────────────── */

interface Dot {
  id: number
  x: number
  y: number
  size: number
  hue: number
}

const dots: Dot[] = Array.from({ length: 140 }, (_, i) => ({
  id: i,
  x: 3 + ((i * 37.3) % 94),
  y: 6 + ((i * 53.7) % 88),
  size: 8 + ((i * 7) % 14),
  hue: 160 + ((i * 31) % 160),
}))

const selectedDots = ref<Dot[]>([])
const selectedDotIds = computed(() => new Set(selectedDots.value.map((d) => d.id)))

/* ── 3 · Image lasso ─────────────────────────────────────── */

function makeArt(): string {
  const canvas = document.createElement('canvas')
  canvas.width = 880
  canvas.height = 520
  const ctx = canvas.getContext('2d')!
  const sky = ctx.createLinearGradient(0, 0, 0, 520)
  sky.addColorStop(0, '#1b2950')
  sky.addColorStop(0.65, '#7b3f8f')
  sky.addColorStop(1, '#f2784b')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, 880, 520)
  // sun
  const sun = ctx.createRadialGradient(620, 330, 10, 620, 330, 130)
  sun.addColorStop(0, '#ffe9a8')
  sun.addColorStop(1, 'rgba(255,180,90,0)')
  ctx.fillStyle = sun
  ctx.fillRect(0, 0, 880, 520)
  ctx.fillStyle = '#ffd887'
  ctx.beginPath()
  ctx.arc(620, 330, 56, 0, Math.PI * 2)
  ctx.fill()
  // stars
  for (let i = 0; i < 90; i++) {
    const x = (i * 97.3) % 880
    const y = (i * 41.7) % 250
    ctx.fillStyle = `rgba(255,255,255,${0.25 + ((i * 13) % 60) / 100})`
    ctx.fillRect(x, y, 2, 2)
  }
  // mountains
  ctx.fillStyle = '#141a38'
  ctx.beginPath()
  ctx.moveTo(0, 520)
  ctx.lineTo(0, 420)
  ctx.lineTo(160, 300)
  ctx.lineTo(300, 430)
  ctx.lineTo(450, 330)
  ctx.lineTo(620, 460)
  ctx.lineTo(760, 380)
  ctx.lineTo(880, 470)
  ctx.lineTo(880, 520)
  ctx.closePath()
  ctx.fill()
  return canvas.toDataURL('image/png')
}

const artSrc = makeArt()
const imgMode = ref<LassoMode>('lasso')
const feather = ref(0)
const invert = ref(false)
const cutoutUrl = ref<string | null>(null)
let lastSelection: ImageLassoSelection | null = null

function renderCutout() {
  if (!lastSelection) return
  cutoutUrl.value = lastSelection.toDataURL({ feather: feather.value, invert: invert.value })
}

function onImageSelect(selection: ImageLassoSelection) {
  lastSelection = selection
  renderCutout()
}

watch([feather, invert], renderCutout)

function downloadCutout() {
  if (!cutoutUrl.value) return
  const a = document.createElement('a')
  a.href = cutoutUrl.value
  a.download = 'cutout.png'
  a.click()
}
</script>

<template>
  <main class="page">
    <header class="hero">
      <h1>vue-lasso</h1>
      <p>
        Freeform lasso &amp; marquee selection for Vue 3 — plus a Photoshop-style image lasso.
        <span class="hint">drag to select · <kbd>⇧</kbd> add · <kbd>⌃/⌘</kbd> toggle · <kbd>⌥</kbd> subtract · <kbd>esc</kbd> cancel</span>
      </p>
    </header>

    <!-- ── Gallery ── -->
    <section>
      <div class="section-head">
        <h2>1 · Select DOM elements</h2>
        <span class="count">{{ selectedCards.length }} selected</span>
      </div>

      <div class="controls">
        <div class="seg">
          <button :class="{ on: mode === 'lasso' }" @click="mode = 'lasso'">Lasso</button>
          <button :class="{ on: mode === 'rect' }" @click="mode = 'rect'">Marquee</button>
        </div>
        <div class="seg">
          <button v-for="m in ['intersect', 'contain', 'center'] as HitMode[]" :key="m" :class="{ on: hitMode === m }" @click="hitMode = m">
            {{ m }}
          </button>
        </div>
        <div class="seg">
          <button :class="{ on: commit === 'live' }" @click="commit = 'live'">live</button>
          <button :class="{ on: commit === 'end' }" @click="commit = 'end'">on release</button>
        </div>
        <button class="btn" @click="galleryRef?.selectAll()">Select all</button>
        <button class="btn" @click="galleryRef?.clear()">Clear</button>
      </div>

      <LassoArea
        ref="galleryRef"
        v-model="selectedCards"
        class="gallery"
        :mode="mode"
        :hit-mode="hitMode"
        :commit="commit"
      >
        <div
          v-for="card in cards"
          :key="card.id"
          v-lasso-item="card"
          class="card"
          :class="{ selected: selectedIds.has(card.id) }"
          :style="{ '--h': card.hue }"
        >
          <span class="card-emoji">{{ card.emoji }}</span>
          <span class="card-id">#{{ card.id }}</span>
        </div>
      </LassoArea>
      <p class="note">The container scrolls — drag toward an edge to auto-scroll while selecting.</p>
    </section>

    <!-- ── Scatter ── -->
    <section>
      <div class="section-head">
        <h2>2 · Works on anything — scatter plot</h2>
        <span class="count">{{ selectedDots.length }} / {{ dots.length }} points</span>
      </div>
      <LassoArea v-model="selectedDots" class="scatter" hit-mode="center" :auto-scroll="false">
        <div
          v-for="dot in dots"
          :key="dot.id"
          v-lasso-item="dot"
          class="dot"
          :class="{ selected: selectedDotIds.has(dot.id) }"
          :style="{
            left: dot.x + '%',
            top: dot.y + '%',
            width: dot.size + 'px',
            height: dot.size + 'px',
            '--h': dot.hue,
          }"
        />
      </LassoArea>
    </section>

    <!-- ── Image ── -->
    <section>
      <div class="section-head">
        <h2>3 · Cut a region out of an image</h2>
      </div>
      <div class="controls">
        <div class="seg">
          <button :class="{ on: imgMode === 'lasso' }" @click="imgMode = 'lasso'">Freehand</button>
          <button :class="{ on: imgMode === 'rect' }" @click="imgMode = 'rect'">Crop box</button>
        </div>
        <label class="ctl">feather <input v-model.number="feather" type="range" min="0" max="40" /> {{ feather }}px</label>
        <label class="ctl"><input v-model="invert" type="checkbox" /> invert</label>
        <button class="btn" :disabled="!cutoutUrl" @click="downloadCutout">Download PNG</button>
      </div>

      <div class="image-row">
        <LassoImage class="art" :src="artSrc" :mode="imgMode" @select="onImageSelect" />
        <div class="result">
          <img v-if="cutoutUrl" :src="cutoutUrl" alt="cutout result" />
          <span v-else class="placeholder">draw on the image →<br />the cut-out lands here</span>
        </div>
      </div>
      <p class="note">Tap the image to clear the selection. The result keeps transparency (PNG).</p>
    </section>

    <footer>
      <code>npm install vue-lasso</code>
    </footer>
  </main>
</template>

<style>
:root {
  color-scheme: dark;
  --bg: #0c0f1d;
  --panel: #131829;
  --line: #232b45;
  --text: #dde3f5;
  --muted: #80a3c0;
  --accent: #528fff;
}

* {
  box-sizing: border-box;
}

body {
  margin: 0;
  background: radial-gradient(1200px 600px at 70% -10%, #1b2547 0%, var(--bg) 55%);
  color: var(--text);
  font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
}

.page {
  max-width: 1060px;
  margin: 0 auto;
  padding: 40px 24px 80px;
}

.hero h1 {
  font-size: 44px;
  margin: 0;
  background: linear-gradient(90deg, #6ea8ff, #b07cff, #ff8d6b);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.hero p {
  color: #a0a8c4;
  margin: 8px 0 0;
}

.hero .hint {
  display: block;
  margin-top: 6px;
  font-size: 13px;
  color: #6f7894;
}

kbd {
  background: #1d2440;
  border: 1px solid #2e3a63;
  border-radius: 4px;
  padding: 0 5px;
  font-size: 12px;
}

section {
  margin-top: 56px;
}

.section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 14px;
}

h2 {
  font-size: 19px;
  margin: 0;
  font-weight: 600;
}

.count {
  color: var(--accent);
  font-variant-numeric: tabular-nums;
  font-size: 14px;
}

.controls {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  margin-bottom: 14px;
  font-size: 13px;
}

.seg {
  display: inline-flex;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 8px;
  overflow: hidden;
}

.seg button {
  all: unset;
  cursor: pointer;
  padding: 7px 13px;
  color: #99a3c4;
  font-size: 13px;
}

.seg button.on {
  background: #243056;
  color: #fff;
}

.btn {
  all: unset;
  cursor: pointer;
  padding: 7px 14px;
  border-radius: 8px;
  background: var(--panel);
  border: 1px solid var(--line);
  color: var(--text);
  font-size: 13px;
}

.btn:disabled {
  opacity: 0.4;
  cursor: default;
}

.ctl {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: #99a3c4;
}

.note {
  color: #6f7894;
  font-size: 13px;
  margin-top: 10px;
}

/* Gallery */
.gallery {
  height: 360px;
  overflow: auto;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
  gap: 10px;
  padding: 14px;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 14px;
}

.card {
  aspect-ratio: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  border-radius: 12px;
  background: linear-gradient(160deg, hsl(var(--h) 45% 22%), hsl(var(--h) 50% 13%));
  border: 1px solid hsl(var(--h) 40% 30% / 0.6);
  user-select: none;
  transition: transform 0.12s, border-color 0.12s, box-shadow 0.12s;
}

.card-emoji {
  font-size: 26px;
}

.card-id {
  font-size: 11px;
  color: #ffffff80;
}

.card[data-lasso-hit] {
  border-color: var(--accent);
  border-style: dashed;
  transform: scale(0.96);
}

.card.selected {
  border-color: var(--accent);
  box-shadow: 0 0 0 2px var(--accent) inset, 0 4px 18px #528fff33;
}

/* Scatter */
.scatter {
  position: relative;
  height: 320px;
  background:
    linear-gradient(var(--line) 1px, transparent 1px) 0 0 / 100% 40px,
    linear-gradient(90deg, var(--line) 1px, transparent 1px) 0 0 / 40px 100%,
    var(--panel);
  border: 1px solid var(--line);
  border-radius: 14px;
  overflow: hidden;
}

.dot {
  position: absolute;
  border-radius: 50%;
  background: hsl(var(--h) 75% 60% / 0.85);
  transform: translate(-50%, -50%);
  transition: box-shadow 0.1s;
}

.dot[data-lasso-hit] {
  box-shadow: 0 0 0 3px #ffffff55;
}

.dot.selected {
  box-shadow: 0 0 0 3px var(--accent);
}

/* Image */
.image-row {
  display: grid;
  grid-template-columns: 1.6fr 1fr;
  gap: 14px;
  align-items: start;
}

.art {
  width: 100%;
  border-radius: 14px;
  overflow: hidden;
  border: 1px solid var(--line);
  --lasso-stroke: #ffd887;
  --lasso-fill: rgba(255, 216, 135, 0.14);
}

.art img {
  width: 100%;
}

.result {
  min-height: 220px;
  border: 1px dashed var(--line);
  border-radius: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12px;
  background:
    repeating-conic-gradient(#161c30 0% 25%, #10152a 0% 50%) 0 0 / 22px 22px;
}

.result img {
  max-width: 100%;
  max-height: 320px;
}

.placeholder {
  color: #5d6685;
  font-size: 13px;
  text-align: center;
  line-height: 1.7;
}

footer {
  margin-top: 70px;
  text-align: center;
}

footer code {
  background: var(--panel);
  border: 1px solid var(--line);
  padding: 9px 16px;
  border-radius: 10px;
  color: #9fb6ff;
}

@media (max-width: 760px) {
  .image-row {
    grid-template-columns: 1fr;
  }
}
</style>
