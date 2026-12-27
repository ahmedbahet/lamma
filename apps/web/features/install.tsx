'use client';
import {useEffect, useState} from 'react';
import {load,type Locale} from '@lamma/localization';
type InstallEvent=Event & {prompt:()=>Promise<unknown>};
export function Install({locale}:{locale:Locale}){
  const {t}=load(locale);
  const [offer,setOffer]=useState<InstallEvent>();
  const [state,setState]=useState<'idle'|'busy'|'error'|'installed'|'ios'>('idle');
  useEffect(()=>{
    if(window.matchMedia('(display-mode: standalone)').matches) return;
    const ready=(e:Event)=>{e.preventDefault();setOffer(e as InstallEvent);setState('idle');};
    const installed=()=>{setOffer(undefined);setState('installed');};
    if(/iPad|iPhone|iPod/.test(navigator.userAgent))setState('ios');
    window.addEventListener('beforeinstallprompt',ready);
    window.addEventListener('appinstalled',installed);
    return ()=>{
      window.removeEventListener('beforeinstallprompt',ready);
      window.removeEventListener('appinstalled',installed);
    };
  },[]);
  if(state==='installed'||state==='ios')return <p role="status">{t(state==='installed'?'installedApp':'iosInstall')}</p>;
  if(state==='error')return <p role="alert">{t('installError')} <button onClick={()=>location.reload()}>{t('retry')}</button></p>;
  if(!offer)return null;
  return <button type="button" className="install-app" disabled={state==='busy'} onClick={async()=>{
    setState('busy');
    try{await offer.prompt();setOffer(undefined);setState(previous=>previous==='installed'?previous:'idle');}
    catch{setState('error');}
  }}>{t('installApp')}</button>;
}
