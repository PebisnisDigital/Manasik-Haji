import { defineConfig } from 'vite';
import {hajjiBrand} from './hajjiBrand.ts';

export default defineConfig({
  plugins:[hajjiBrand(),{
    name:'hajji-bound-member-context',
    apply:'build',
    transformIndexHtml(html,ctx){
      const page=ctx.filename.split(/[\\/]/).at(-1)??'';
      const arena=/^(manasik|player|sai|umrah|hajj|adventure|adventure-map|oleh-oleh|hajj-adventure|tawaf-adventure|sai-adventure|tahallul-adventure)\.html$/.test(page);
      if(!arena&&page!=='index.html')return html;
      const code="(()=>{if(!['hajji.digital','www.hajji.digital','hajidigital.vercel.app','manasik-haji-jualdigital.vercel.app'].includes(location.hostname))return;if("+JSON.stringify(!arena)+"&&!new URLSearchParams(location.search).has('play'))return;try{if(/^HJ-[A-F0-9]{12}$/.test(sessionStorage.getItem('hajji-ticket-progress-owner-v1')||''))return;}catch{}location.replace('/district.html?board=magic');})();";
      return {html,tags:[{tag:'script',children:code,injectTo:'head-prepend'}]};
    }
  }],
  // Relative asset URLs so the production build can be opened from any path,
  // including a plain file server or a subdirectory.
  base: './',
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      // Only the application is built for production. character-preview.html
      // is a development harness and is deliberately left out.
      input: { memberArea: 'member-area.html', kontes: 'kontes.html', memberCity: 'member-city.html', autojualan: 'autojualan.html', memberLite: 'member-lite.html', bankkonten: 'bankkonten.html', checkout: 'checkout.html', affiliate: 'affiliate.html', avatarPreview: 'avatar-preview.html', souvenir: 'oleh-oleh.html', hajjAdventure: 'hajj-adventure.html', district: 'district.html', main: 'index.html', tukangbubur:'tukangbubur.html', voiceAdmin: 'voice-admin.html', admin: 'admin.html', account: 'account.html', manasik: 'manasik.html', verify: 'verify.html', certificateAdmin: 'certificate-admin.html', legacy: 'legacy.html', player: 'player.html', sai: 'sai.html', umrah: 'umrah.html', explore: 'explore.html', hajj: 'hajj.html', studio: 'studio.html', peserta: 'peserta.html', adventure: 'adventure.html', tawafAdventure: 'tawaf-adventure.html', saiAdventure: 'sai-adventure.html', adventureMap: 'adventure-map.html', tahallulAdventure: 'tahallul-adventure.html' },
      output: {

        // Three.js is by far the largest dependency and never changes between
        // builds; splitting it out keeps the application chunk small and
        // cacheable. Rolldown (Vite 8) requires the function form.
        manualChunks(id: string) {
          // Keep city math helpers separate from the full renderer used by other games.
          if (id.includes('node_modules/three/') && !id.includes('/three/src/')) return 'three';
          return undefined;
        },
      },
    },
  },
  server: { host: '127.0.0.1', port: 5173, proxy: {'/api/registration':'http://127.0.0.1:4180'} },
  preview: { host: '127.0.0.1', port: 4173, proxy: {'/api/registration':'http://127.0.0.1:4180'} },
});
