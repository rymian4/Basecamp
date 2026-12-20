'use strict';
// Date-only viewer ranges are padded to cover every supported UTC offset.
function boundedWindow(from,days,now=Date.now()){
 if(typeof from!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(from)||!Number.isInteger(days)||days<1||days>42)throw Error('Invalid calendar range');
 const t=Date.parse(from+'T00:00:00Z'),day=86400000;
 if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==from||!Number.isFinite(now))throw Error('Invalid calendar date');
 const today=Math.floor(now/day)*day;
 if(t<today-367*day||t+days*day>today+368*day)throw Error('Calendar range is outside the supported year');
 return {start:new Date(t-day),end:new Date(t+(days+1)*day),from,days};
}
module.exports={boundedWindow};
