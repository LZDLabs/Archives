// Diagnóstico da .metadinha: node scripts/test-metadinha.mjs anime
import { getLastMetadinhaStats, searchMetadinhaImages } from '../src/services/metadinha.js';

const theme = process.argv.slice(2).join(' ') || 'anime';
console.log(`Testando metadinha de "${theme}"...`);
const started = Date.now();
try {
  const pair = await searchMetadinhaImages(theme, 'random', 'teste');
  console.log(`✅ Par encontrado em ${((Date.now() - started) / 1000).toFixed(1)} s (${pair.map(p => Math.round(p.buffer.length / 1024) + ' KB').join(' + ')})`);
  console.log('Origem:', pair[0].sourceUrl);
} catch (error) {
  console.log('❌', error.message);
}
console.log(JSON.stringify(getLastMetadinhaStats(), null, 2));
