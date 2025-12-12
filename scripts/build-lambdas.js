#!/usr/bin/env node

/**
 * Build script for Lambda functions
 *
 * CDK handles this automatically with NodejsFunction, but sometimes
 * you want more control over the build process or need to build
 * outside of CDK deploy.
 */

const esbuild = require('esbuild');
const path = require('path');
const fs = require('fs');

const handlers = [
  'src/handlers/processor.ts',
  'src/handlers/dlq-processor.ts',
];

const outdir = path.join(__dirname, '..', 'dist', 'handlers');

// Clean output directory
if (fs.existsSync(outdir)) {
  fs.rmSync(outdir, { recursive: true });
}
fs.mkdirSync(outdir, { recursive: true });

async function build() {
  console.log('Building Lambda handlers...\n');

  for (const handler of handlers) {
    const name = path.basename(handler, '.ts');
    console.log(`  Building ${name}...`);

    await esbuild.build({
      entryPoints: [handler],
      bundle: true,
      platform: 'node',
      target: 'node20',
      outfile: path.join(outdir, `${name}.js`),
      external: ['@aws-sdk/*'],  // use Lambda's built-in SDK
      minify: process.env.NODE_ENV === 'production',
      sourcemap: process.env.NODE_ENV !== 'production',
    });
  }

  console.log('\nDone!');
}

build().catch((err) => {
  console.error('Build failed:', err);
  process.exit(1);
});
