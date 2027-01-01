// Same GA4 stream as kotrys.dev. Keep previews, automated playtests and
// the local development server out of production traffic.
const measurementId='G-JYBJC7Z6VQ'
type GoogleWindow=Window & {
  __googleAnalyticsLoaded?:boolean
  dataLayer?:IArguments[]
  gtag?:(...args:unknown[])=>void
}

export function recordVisit(){
  const target=window as GoogleWindow
  if(!import.meta.env.PROD||location.hostname!=='herd-turnes.kotrys.dev'||
      new URLSearchParams(location.search).has('sample')||target.__googleAnalyticsLoaded)return
  if(navigator.doNotTrack==='1'||(navigator as Navigator&{globalPrivacyControl?:boolean}).globalPrivacyControl)return
  target.__googleAnalyticsLoaded=true
  const queue=target.dataLayer??=[]
  target.gtag=function(){queue.push(arguments)}
  target.gtag('js',new Date())
  target.gtag('config',measurementId,{
    page_location:location.origin+location.pathname,
    allow_google_signals:false,
    allow_ad_personalization_signals:false
  })
  const tag=document.createElement('script')
  tag.async=true
  tag.src='https://www.googletagmanager.com/gtag/js?id='+measurementId
  document.head.appendChild(tag)
}
