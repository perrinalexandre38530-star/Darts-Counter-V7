import type {OcrLine} from './historyImageImport';
import type {AutoRelayConfig} from './bridgeAutoRelay';
import type {BridgeCalibration} from './bridgeCalibration';
import {BRIDGE_ORIGIN,type BridgeInvite,type BridgeRequest} from './bridgeDirect';
import {Capacitor,registerPlugin} from '@capacitor/core';
export type AutoCaptureStatus={supported:boolean;active:boolean;status:string;ready:boolean;autoRelaySupported?:boolean;relayStatus?:string;published?:number;relayScore?:string};
type BridgePlugin={guestLiveRequest(options:BridgeInvite & {body:BridgeRequest}):Promise<Record<string,unknown>>;startAutoCapture(options:{calibration?:BridgeCalibration;relay?:AutoRelayConfig}):Promise<{cancelled:boolean}>;autoCaptureStatus():Promise<AutoCaptureStatus>;stopAutoCapture(options:{keep:boolean}):Promise<{text:string}>;scanScreenshot():Promise<{cancelled:boolean;text?:string;lines?:OcrLine[]}>;copyDraft(options:{text:string}):Promise<void>};
const plugin=registerPlugin<BridgePlugin>('MatchBridge');
export const hasNativeMatchBridge=()=>Capacitor.isNativePlatform()&&Capacitor.getPlatform()==='android'&&Capacitor.isPluginAvailable('MatchBridge');
export const scanBridgeScreenshot=()=>plugin.scanScreenshot();
export const copyBridgeDraft=(text:string)=>plugin.copyDraft({text});

export const startBridgeAuto=(calibration?:BridgeCalibration,relay?:AutoRelayConfig)=>plugin.startAutoCapture(calibration?{calibration,...(relay?{relay}:{})}:{});
export const getBridgeAutoStatus=()=>plugin.autoCaptureStatus();
export const stopBridgeAuto=(keep:boolean)=>plugin.stopAutoCapture({keep});

export async function bridgeGuestRequest(invite:BridgeInvite,body:BridgeRequest):Promise<Record<string,unknown>>{
 if(hasNativeMatchBridge())return plugin.guestLiveRequest({...invite,body});
 if(typeof location==='undefined'||location.origin!==BRIDGE_ORIGIN)throw Error('Relais web réservé au domaine MSS de production.');
 const url=new URL(`/api/public-competitions/${encodeURIComponent(invite.publicId)}/match-connect`,BRIDGE_ORIGIN);url.searchParams.set('matchId',invite.matchId);
 const response=await fetch(url,{method:'POST',headers:{'content-type':'application/json','x-mss-guest-token':invite.token},body:JSON.stringify(body),cache:'no-store',credentials:'omit',redirect:'error'});
 const data=await response.json();if(!response.ok||data?.ok!==true)throw Error(data?.error||'Relais indisponible.');return data;
}
