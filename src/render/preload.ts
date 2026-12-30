// Allow held keys, image decode callbacks and the opening progress indicator
// to advance between expensive uploads. Do not wait on requestAnimationFrame:
// a tab opened in the background might not paint for a long time.
const host=globalThis as typeof globalThis&{scheduler?:{yield?:()=>Promise<void>}}
export function releaseThread(){
  return host.scheduler?.yield?.()??new Promise<void>(resolve=>setTimeout(resolve,0))
}
