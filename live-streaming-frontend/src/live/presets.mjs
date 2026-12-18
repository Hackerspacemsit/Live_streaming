export const presets = Object.freeze({
 economy:Object.freeze({width:960,height:540,fps:24,kbps:1200,label:'540p · Economy'}),
 hd:Object.freeze({width:1280,height:720,fps:30,kbps:4000,label:'720p · HD'}),
 fullhd:Object.freeze({width:1920,height:1080,fps:30,kbps:10000,label:'1080p · Full HD'}),
});
export const validQuality=key=>typeof key==='string'&&Object.hasOwn(presets,key);
