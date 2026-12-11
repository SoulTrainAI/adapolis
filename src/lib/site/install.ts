/**
 * Runs in <head> before React loads. Chrome/Edge/Samsung fire `beforeinstallprompt` once, often
 * before hydration, so it is parked on window for the menu button to use later. Also registers
 * the network-only service worker that makes the site installable.
 */
export const INSTALL_BOOT_SCRIPT = `try{window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__adapolisInstall=e;window.dispatchEvent(new Event('adapolis:installable'))});window.addEventListener('appinstalled',function(){window.__adapolisInstall=null;window.dispatchEvent(new Event('adapolis:installed'))});if('serviceWorker' in navigator){window.addEventListener('load',function(){navigator.serviceWorker.register('/sw.js').catch(function(){})})}}catch(e){}`;
