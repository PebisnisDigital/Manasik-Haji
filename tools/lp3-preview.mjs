import { startLandingPreview } from './landing-variant-preview.mjs';

startLandingPreview(3, process.argv.includes('--with-lp4') ? 4 : undefined);
