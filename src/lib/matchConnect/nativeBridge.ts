import {Capacitor,registerPlugin} from '@capacitor/core';
type BridgePlugin={scanScreenshot():Promise<{cancelled:boolean;text?:string}>;copyDraft(options:{text:string}):Promise<void>};
const plugin=registerPlugin<BridgePlugin>('MatchBridge');
export const hasNativeMatchBridge=()=>Capacitor.isNativePlatform()&&Capacitor.getPlatform()==='android'&&Capacitor.isPluginAvailable('MatchBridge');
export const scanBridgeScreenshot=()=>plugin.scanScreenshot();
export const copyBridgeDraft=(text:string)=>plugin.copyDraft({text});
