export const names={en:'English',ru:'Русский',es:'Español',fr:'Français',de:'Deutsch',pt:'Português',it:'Italiano',nl:'Nederlands',zh:'中文（普通话）',ja:'日本語',ko:'한국어',no:'Norsk',pl:'Polski',sv:'Svenska',tr:'Türkçe',ar:'العربية',hi:'हिन्दी'}
const areas={
 en:'US GB IE AU NZ ZA NG GH KE UG MT SG PH JM TT BS BB BZ BW ZM ZW FJ GY LR SL PG',ru:'RU BY KZ KG',es:'ES MX AR BO CL CO CR CU DO EC SV GQ GT HN NI PA PY PE PR UY VE',fr:'FR MC SN CI BF ML NE BJ TG CD CG GA TD GN RE GP MQ PF NC',de:'DE AT LI',pt:'PT BR AO MZ CV GW ST TL',it:'IT SM VA',nl:'NL SR AW CW',zh:'CN TW MO HK',ja:'JP',ko:'KR KP',no:'NO SJ',pl:'PL',sv:'SE',tr:'TR',ar:'SA EG IQ SY JO AE KW LY SD YE PS QA OM BH',hi:'IN'
}
const regions={CA:'en fr',BE:'nl fr de',CH:'de fr it',LU:'fr de',IN:'hi en',SG:'en zh',HK:'zh en',US:'en es',MA:'ar fr',DZ:'ar fr',TN:'ar fr',LB:'ar fr',IL:'en ar ru',FI:'en sv',PT:'pt',AE:'ar en'}
for(const [lang,list] of Object.entries(areas))for(const c of list.split(' '))regions[c]??=lang
export function suggest(country,preferences,supported){
 const browser=preferences.map(v=>v.split(/[-_]/)[0].toLowerCase()).map(v=>({nb:'no',nn:'no',cmn:'zh'}[v]||v)).filter(v=>supported.includes(v))
 const choices=(regions[country]||'').split(' ').filter(v=>supported.includes(v))
 return browser.find(v=>choices.includes(v))||choices[0]||browser[0]||'en'
}
