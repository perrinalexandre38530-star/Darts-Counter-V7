import React from 'react';
import {useLang} from '../contexts/LangContext';
import {hasLiveLabel,liveLabel} from './liveUiP7';
export function useLiveUi(){const {lang,t}=useLang();return {lang,l:(source:string)=>{const label=liveLabel(lang,source);return hasLiveLabel(source)||lang==='fr'?label:t(`live.p7.${source}`,source);}};}
export function LiveText({children}:{children:string}){const {l}=useLiveUi();return <>{l(children)}</>;}
