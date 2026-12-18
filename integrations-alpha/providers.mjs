// Stable provider keys are independent of module, account, or calendar identity.
// The existing "calendar" ID remains Apple for compatibility with 12.0 grants.
const calendarScopes=[{id:'calendar.events.read',label:'Read calendar events',detail:'View sample events and calendar names. No creation, editing or deletion.'}];
const retailerScopes=[{id:'stores.read',label:'Find stores',detail:'View sample store information.'},{id:'products.read',label:'Browse products',detail:'View sample product names. No cart, purchase or payment access.'}];
const descriptors={
 calendar:{kind:'calendar',name:'Apple Calendar',module:'Life',availability:'mock',summary:'Personal calendars, birthdays and other calendars.',scopes:calendarScopes},
 google:{kind:'calendar',name:'Google Calendar',module:'Life',availability:'planned',summary:'Personal or shared Google calendars.',scopes:calendarScopes},
 microsoft:{kind:'calendar',name:'Microsoft Outlook',module:'Life',availability:'planned',summary:'Work and personal Microsoft calendars, subject to organization permissions.',scopes:calendarScopes},
 kroger:{kind:'retailer',name:'Kroger / King Soopers',module:'Groceries',availability:'mock',summary:'Match grocery lists with products at a preferred store.',scopes:retailerScopes},
 walmart:{kind:'retailer',name:'Walmart',module:'Groceries',availability:'planned',summary:'Future retailer option; API access not yet verified.',scopes:retailerScopes},
 albertsons:{kind:'retailer',name:'Albertsons / Safeway',module:'Groceries',availability:'planned',summary:'Future retailer option; API access not yet verified.',scopes:retailerScopes}
};
export const PROVIDERS=Object.freeze(Object.fromEntries(Object.entries(descriptors).map(([id,p])=>[id,Object.freeze({...p,id,scopes:Object.freeze(p.scopes.map(s=>Object.freeze({...s})))})])));
export const supportedProviders=kind=>Object.values(PROVIDERS).filter(p=>p.kind===kind&&p.availability==='mock');
export const groups=Object.freeze([{kind:'calendar',label:'Calendars'},{kind:'retailer',label:'Grocery retailers'}].map(Object.freeze));
