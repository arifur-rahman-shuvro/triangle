/** Applies saved display preferences before first paint. Per-device, so localStorage is enough. */
export const PREFS_SCRIPT = `try{var p=JSON.parse(localStorage.getItem("trivuz-prefs")||"{}"),r=document.documentElement;
if(p.theme==="light"||p.theme==="dark")r.dataset.theme=p.theme;if(p.size)r.style.fontSize=p.size+"%";if(p.calm)r.dataset.calm="1"}catch(e){}`;
