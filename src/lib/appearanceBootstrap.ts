/** Runs before React paints; no cookies, identity or server data are involved. */
export const appearanceBootstrap = `(function(){var mode='dark';try{if(localStorage.getItem('perfilador-appearance')==='light')mode='light';}catch(e){}var root=document.documentElement;root.dataset.appearance=mode;root.classList.toggle('dark',mode==='dark');})();`;
