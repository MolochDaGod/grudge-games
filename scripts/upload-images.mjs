/**
 * Grudge Games Portal — Image Compress + R2 Upload
 * Converts game cover images to WebP, resizes to 800x450 (16:9),
 * and uploads to assets.grudge-studio.com/games/
 *
 * Usage:
 *   node scripts/upload-images.mjs          # compress + upload
 *   node scripts/upload-images.mjs --dry-run  # compress only, no upload
 *
 * Requires env vars (copy .env.example to .env):
 *   R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_ENDPOINT
 */

import sharp from 'sharp';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { readFileSync, existsSync } from 'fs';
import { resolve, basename } from 'path';

const DRY_RUN = process.argv.includes('--dry-run');

// ── R2 client ──────────────────────────────────────────────────────────────
const s3 = new S3Client({
  region: 'auto',
  endpoint: process.env.R2_ENDPOINT,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  },
});

// ── Game images to process ─────────────────────────────────────────────────
// Add local source paths here. Missing sources → skipped with warning.
const GAMES = [
  {
    id: 'grudge-warlords',
    src: 'C:/Users/nugye/Documents/1111111/GrudgeBuilder/public/logo.png',
  },
  {
    id: 'gruda-armada',
    src: 'F:/GitHub/GrudgeSpaceRTS/docs/logo.webp',
  },
  {
    id: 'rpg-maker-studio',
    // Best character image as placeholder cover
    src: 'F:/RPG-MODULAR/RPG-MODULAR/attached_assets/warrior_1776200717975.png',
  },
  {
    id: 'dungeon-crawler-quest',
    src: null, // TODO: add screenshot after cloning repo
  },
  {
    id: 'the-engine',
    src: null, // TODO: add screenshot from The-ENGINE repo
  },
  {
    id: 'grudge-warlords-rts',
    src: null, // TODO: add screenshot from grudge-warlords-rts repo
  },
];

const OUTPUT_DIR = resolve('public/games');
const BUCKET = process.env.R2_BUCKET || 'grudge-assets';
const CDN_PREFIX = 'games';

// ── Image settings (best practices) ────────────────────────────────────────
const IMG_WIDTH = 800;
const IMG_HEIGHT = 450; // 16:9
const WEBP_QUALITY = 82;  // sweet spot: quality vs size (~50-80KB target)

async function processImage(game) {
  if (!game.src || !existsSync(game.src)) {
    console.warn(`⚠  ${game.id}: no source found — skipping`);
    return null;
  }

  const outPath = `${OUTPUT_DIR}/${game.id}.webp`;

  const buffer = await sharp(game.src)
    .resize(IMG_WIDTH, IMG_HEIGHT, {
      fit: 'cover',
      position: 'centre',
    })
    .webp({ quality: WEBP_QUALITY, effort: 6 })
    .toBuffer();

  // Write locally for verification
  const { writeFileSync } = await import('fs');
  writeFileSync(outPath, buffer);

  const sizeKB = (buffer.length / 1024).toFixed(1);
  console.log(`✓  ${game.id}: ${sizeKB}KB → ${outPath}`);

  return { game, buffer, outPath };
}

async function uploadToR2(game, buffer) {
  const key = `${CDN_PREFIX}/${game.id}.webp`;
  await s3.send(new PutObjectCommand({
    Bucket: BUCKET,
    Key: key,
    Body: buffer,
    ContentType: 'image/webp',
    CacheControl: 'public, max-age=31536000, immutable',
    Metadata: { game: game.id },
  }));
  console.log(`  ↑  uploaded → assets.grudge-studio.com/${key}`);
}

async function main() {
  console.log(`\n🎮 Grudge Games — Image Pipeline ${DRY_RUN ? '(DRY RUN)' : ''}\n`);

  for (const game of GAMES) {
    const result = await processImage(game);
    if (result && !DRY_RUN) {
      await uploadToR2(result.game, result.buffer);
    }
  }

  console.log('\nDone. CDN path: https://assets.grudge-studio.com/games/<id>.webp');
  console.log('Use these URLs in index.html game cards.\n');
}

main().catch(console.error);
