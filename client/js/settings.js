const DEF = { name: '', sens: 1.2, fov: 78, vol: 0.6, quality: 1, cross: '#7dff8a' };
let saved = {};
try { saved = JSON.parse(localStorage.getItem('sur') || '{}'); } catch { /* bozuk kayıt: varsayılanlar */ }
export const settings = { ...DEF, ...saved };
export const save = () => { try { localStorage.setItem('sur', JSON.stringify(settings)); } catch { /* gizli mod */ } };
