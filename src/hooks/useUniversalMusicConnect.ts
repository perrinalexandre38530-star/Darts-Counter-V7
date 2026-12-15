import {useNativeMusicConnect} from './useNativeMusicConnect';
import {useDesktopMusicConnect} from './useDesktopMusicConnect';
/** Both hooks stay mounted; only the available native adapter can return data. */
export function useUniversalMusicConnect(active:boolean){
  const android=useNativeMusicConnect(active);
  const desktop=useDesktopMusicConnect(active&&!android.available);
  return desktop.available?desktop:{...android,platform:android.available?'android' as const:null};
}
