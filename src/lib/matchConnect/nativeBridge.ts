import type {BridgeCalibration} from './bridgeCalibration';
import type {BridgeInvite,BridgeRequest} from './bridgeDirect';
import {Capacitor,registerPlugin} from '@capacitor/core';
export type AutoCaptureStatus={supported:boolean;active:boolean;status:string;ready:boolean};
type BridgePlugin={guestLiveRequest(options:BridgeInvite & {body:BridgeRequest}):Promise<Record<string,unknown>>;startAutoCapture(options:{calibration?:BridgeCalibration}):Promise<{cancelled:boolean}>;autoCaptureStatus():Promise<AutoCaptureStatus>;stopAutoCapture(options:{keep:boolean}):Promise<{text:string}>;scanScreenshot():Promise<{cancelled:boolean;text?:string}>;copyDraft(options:{text:string}):Promise<void>};
const plugin=registerPlugin<BridgePlugin>('MatchBridge');
export const hasNativeMatchBridge=()=>Capacitor.isNativePlatform()&&Capacitor.getPlatform()==='android'&&Capacitor.isPluginAvailable('MatchBridge');
export const scanBridgeScreenshot=()=>plugin.scanScreenshot();
export const copyBridgeDraft=(text:string)=>plugin.copyDraft({text});

export const startBridgeAuto=(calibration?:BridgeCalibration)=>plugin.startAutoCapture(calibration?{calibration}:{});
export const getBridgeAutoStatus=()=>plugin.autoCaptureStatus();
export const stopBridgeAuto=(keep:boolean)=>plugin.stopAutoCapture({keep});

export const bridgeGuestRequest=(invite:BridgeInvite,body:BridgeRequest)=>plugin.guestLiveRequest({...invite,body});
