import {alignBridgeDraft,readBridgeInfo,readBridgeRelay,type BridgeInfo,type BridgeInvite,type BridgeRelayState} from './bridgeDirect';
import {makeBridgePayload,type BridgeFields} from './bridgeDraft';
import type {BridgeCalibration} from './bridgeCalibration';
import type {MatchProvider} from './normalize';
import {validateLiveDraft,type LiveDraft} from './live';

export type AutoRelayConfig = BridgeInvite & {provider:MatchProvider;expectedRevision:number;baseline:LiveDraft};
export type AutoRelayPair={invite:BridgeInvite;info:BridgeInfo;relay:BridgeRelayState};
/** Auto mode starts from a visually reviewed, successful six-zone test, never arbitrary OCR text. */
export function prepareAutoRelay(pair:AutoRelayPair, calibration:BridgeCalibration, provider:MatchProvider, fields:BridgeFields):AutoRelayConfig {
 readBridgeInfo(pair.info);readBridgeRelay(pair.relay);
 if(pair.relay.blocked)throw Error('Relais occupé ou arrêté.');
 if([...fields.legs,...fields.remaining].some(v=>!/^\d{1,4}$/.test(v)))throw Error('Les quatre scores calibrés sont obligatoires.');
 const baseline=validateLiveDraft({provider,bestOf:calibration.bestOf,startScore:calibration.startScore,legs:fields.legs.map(Number),remaining:fields.remaining.map(Number),lastVisit:[null,null],active:null});
 if(!baseline.remaining)throw Error('Le match doit être en cours.');
 const aligned=alignBridgeDraft(makeBridgePayload(calibration.names,baseline),pair.info);
 // Initial state must be empty or exactly the already reviewed score. Never overwrite another revision silently.
 if(pair.relay.entry!=null){
  const existing=validateLiveDraft(pair.relay.entry);
  if(existing.provider!==aligned.provider||existing.bestOf!==aligned.bestOf||existing.startScore!==aligned.startScore||existing.legs.join()!==aligned.legs.join()||existing.remaining?.join()!==aligned.remaining?.join())throw Error('Le LIVE existant diffère du test : vérifie puis publie manuellement le score de départ avant de relancer.');
 }else if(pair.relay.revision!==0)throw Error('Ancien LIVE expiré : actualise et publie manuellement le score de départ.');
 return {...pair.invite,provider,expectedRevision:pair.relay.revision,baseline};
}
