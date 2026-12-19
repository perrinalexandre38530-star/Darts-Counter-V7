import {useNativeMusicConnect} from './useNativeMusicConnect';
import {useDesktopMusicConnect} from './useDesktopMusicConnect';
import {useBrowserMusicConnect} from './useBrowserMusicConnect';
/** All hooks stay mounted; native system metadata takes priority over browser metadata. */
export function useUniversalMusicConnect(active:boolean){
  const android=useNativeMusicConnect(active);
  const desktop=useDesktopMusicConnect(active&&!android.available);
  const browser=useBrowserMusicConnect(active&&!android.available&&!desktop.available);
  return desktop.available?desktop:android.available?{...android,platform:'android' as const}:browser.available?browser:{...android,platform:null};
}
