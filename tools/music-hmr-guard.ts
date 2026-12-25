import type { ModuleNode, Plugin } from 'vite';

// The global music component composes several long-lived custom hook chains.
// A patch copied into a running dev preview can change their hook slot layout
// before React Refresh has rebuilt the entire chain. Reload the document for
// those files only, rather than reusing a stale React fiber (error #311).
const guardedFiles = new Set([
  'src/components/NavigationBackgroundMusic.tsx',
  'src/components/GlobalTopNav.tsx',
  'src/hooks/useWebMusicRecognition.ts',
  'src/hooks/useUniversalMusicConnect.ts',
  'src/hooks/useNativeMusicConnect.ts',
  'src/hooks/useDesktopMusicConnect.ts',
  'src/hooks/useBrowserMusicConnect.ts',
  'src/hooks/useYoutubeHeaderDock.ts',
  'src/awena/components/AwenaOverlay.tsx',
  'src/awena/AwenaSpeechRecognition.ts',
  'src/awena/AwenaVoiceCommands.ts',
  'src/lib/musicVoiceActivity.ts',
  'src/lib/awenaAudioFocus.ts',
]);
const slash = (value: string) => value.replace(/\\/g, '/');

export function musicHmrGuard(): Plugin {
  return {
    name: 'mss-music-hmr-guard',
    apply: 'serve',
    enforce: 'post',
    handleHotUpdate({ file, modules, timestamp, server }) {
      const root = slash(server.config.root).replace(/\/+$/, '') + '/';
      const path = slash(file);
      if (!path.startsWith(root) || !guardedFiles.has(path.slice(root.length))) return;
      if (modules.length === 0) return;
      // Vite's documented full-reload contract: invalidate the module graph,
      // notify the client, then suppress the incremental module update.
      const invalidated = new Set<ModuleNode>();
      for (const mod of modules) {
        server.moduleGraph.invalidateModule(mod, invalidated, timestamp, true);
      }
      server.ws.send({ type: 'full-reload' });
      return [];
    },
  };
}
