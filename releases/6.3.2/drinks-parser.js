// Standalone so the planner can install this in its isolated editor.
// Dates are calendar days supplied by the caller. A size always refers to
// actual fluid volume. A container name never implies a serving size.
export function bcDrinkParser(text,defaultDay,today,unit='oz',home=false){
 if(typeof text!=='string'||!text.trim())return null;
 const ounce=29.5735295625;
 const sizes={
  ml:1,milliliter:1,millilitre:1,l:1000,liter:1000,litre:1000,
  oz:ounce,ounce,cup:8*ounce,pt:16*ounce,pint:16*ounce,
  qt:32*ounce,quart:32*ounce,gal:128*ounce,gallon:128*ounce
 };
 const drinks=[
  ['other',/\b(?:non[- ]alcoholic|alcohol[- ]free|mocktails?|protein shakes?|milkshakes?|smoothies?|kombucha|energy drinks?|red bull|monster energy|celsius)\b/i],
  ['alcohol',/\b(?:hard (?:seltzer|cider|lemonade)|white claw|wine|champagne|prosecco|whisk(?:e)?y|bourbon|vodka|tequila|gin|rum|cocktails?|margaritas?|lager|ipa|stout)\b/i],
  ['sparkling',/\b(?:sparkling (?:mineral )?water|carbonated water|soda water|club soda|seltzers?|la ?croix|bubly|topo chico|spindrift|perrier|pellegrino)\b/i],
  ['soda',/\b(?:sodas?|pop|soft drinks?|cokes?|coca[- ]?cola|colas?|pepsi|sprite|fanta|dr\.? pepper|(?:mountain|mtn) dew|7[- ]?up|root beer|ginger (?:ale|beer)|tonic water)\b/i],
  ['alcohol',/\b(?:beers?|ales?)\b/i],
  ['sports',/\b(?:sports? drinks?|electrolytes?(?: drinks?)?|gatorade|powerade|body ?armor|liquid i\.?v|prime hydration|pedialyte)\b/i],
  ['tea',/\b(?:teas?|matcha|chai|boba)\b/i],
  ['coffee',/\b(?:coffees?|cold brew|espressos?|lattes?|cappuccinos?|americanos?|macchiatos?|mochas?|flat white|frappuccino)\b/i],
  ['juice',/\b(?:juices?|lemonade|limeade|apple cider|coconut water|v8)\b/i],
  ['milk',/\b(?:milk|chocolate milk|oatmilk|almondmilk)\b/i],
  ['water',/\b(?:waters?|h2o|aquafina|dasani|smartwater)\b/i],
  ['other',/\b(?:beverages?|drinks?|shakes?|hot chocolate|hot cocoa)\b/i]
 ];
 const kind=name=>drinks.find(([,pattern])=>pattern.test(name))?.[0];
 const needsSize=()=>{throw Error('Include a measured amount for each drink, like “12 oz Coke” or “500 ml water”.')};
 const needsDay=()=>{throw Error('Use today, yesterday or a past date written as YYYY-MM-DD.')};
 const validDay=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
 const source=text.trim().replace(/[’‘]/g,"'").replace(/[ \t]+/g,' ');
 // Let the meal and list parsers handle food, recipes, reminders and purchases.
 if(/\b(?:grocery|groceries|shopping|buy|pick up|remind|to-do|task|recipe|ingredients?|ate|cooked|baking soda|soda bread|soda crackers?|coffee (?:cake|beans?|grounds?)|milk chocolate|tea bags?|tea leaves|water chestnuts?|chicken|bacon|steak|salmon|beef|rice|pasta|eggs?|flour|cereal|sandwich|burger|soup|yogurt|oatmeal|cheese)\b/i.test(source))return null;
 const drinking=/\b(?:drank|sipped|chugged|hydration|drink)\b/i;
 const likely=!!kind(source)||drinking.test(source);
 // Home also handles purchases, tasks, meal plans and habit edits. Don't
 // intercept them because the text happens to mention a drink.
 if(home){
  if(!likely||/\b(?:lists?|habits?|workouts?|to do|calendar|buy|order|need to|need more|pick up|get|call|meeting|schedule|tomorrow at|every day|check off|mark|make a task|plan|goals?|add to|grocer(?:y|ies))\b/i.test(source))return null;
  if(!drinking.test(source)&&!/(?:\d|[½¼¾]|\b(?:cup|gallon|pint|liter|litre|ounces?|ml|oz|water|fluids?)\b)/i.test(source))return null;
 }
 if(!likely&&!/^(?:\s*(?:log|add|record|i|had|just|a|an|one|two|half|today|yesterday|tomorrow|on|for|\d{4}-\d{2}-\d{2})\s+)*[−-]?[\d.,½¼¾]/i.test(source))return null;
 if(likely&&(/\?|\b(?:not|never|didn't|don't|haven't|should|could|would|will|i'll|going to|planning|plan|want|goal|need|target|remove|undo|delete|edit|change|instead|left|remaining|usually|every|daily|almost|about|around|approximately|less than|more than|or)\b/i.test(source))){
  throw Error('Enter only what you drank, like “I drank 16 oz of water”.');
 }
 const numberWords=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen','twenty'];
 const units='(?:millilit(?:er|re)s?|mls?|lit(?:er|re)s?|l|ozs?|ounces?|cups?|pints?|pts?|quarts?|qts?|gallons?|gals?)';
 const container='(?:bottles?|cans?|glasses|glass|mugs?|tumblers?|cartons?|jugs?)';
 const portion='(?:\\d+(?:\\.\\d+)?|\\.\\d+)';
 const volume=new RegExp('(^|[ (])('+portion+')\\s*-?\\s*('+units+')\\b\\.?','gi');
 const wordQty=new RegExp('\\b('+numberWords.join('|')+')\\b(?=\\s*(?:\\d|x\\b|×|'+units+'\\b|'+container+'\\b|and a half\\b))','gi');
 const datePattern=/\b(?:\d{4}-\d{2}-\d{2}|today|yesterday|tomorrow)\b/gi;
 const input=source.replace(/\b(?:fl\.?|fluid)\s*(?:oz|ounces?)\b\.?/gi,'oz')
  .replace(/\b([1-9]\d{0,2}),(?=\d{3}(?:\s|[a-z]|$))/gi,'$1')
  .replace(/(\d),(?=\d)/g,'$1.')
  .replace(wordQty,w=>String(numberWords.indexOf(w.toLowerCase())))
  .replace(/(\d+)\s+and\s+a\s+half\b/gi,'$1.5')
  .replace(/\bhalf (?:of )?(?:an? )?/gi,'0.5 ')
  .replace(/(\d+\s*)?([½¼¾])/g,(_,n,f)=>(n?.trim()||'0')+({ '½':'.5','¼':'.25','¾':'.75' })[f])
  .replace(/\b(?:(\d+)\s+)?(\d+)\/(\d+)(?=\s*(?:cups?|liters?|litres?|l|oz|ounces?|pints?|quarts?|gallons?)\b)/gi,(_,whole,n,d)=>String(Number(whole||0)+Number(n)/Number(d)))
  .replace(new RegExp('\\ban?\\s+(?='+units+'\\b)','gi'),'1 ')
  .replace(/(\d)\s*[x×]\s*(?=\d)/gi,'$1 × ');
 const pieces=input.split(/\s*(?:[,;\n+]+|\b(?:and then|and|then|plus)\b)\s*/i).map(s=>s.trim()).filter(Boolean);
 const days=input.match(datePattern)||[];
 const result=[];
 for(const piece of pieces){
  const dates=piece.match(datePattern)||[];
  let s=piece.replace(/(?:\b(?:on|for)\s+)?\b(?:\d{4}-\d{2}-\d{2}|today|yesterday|tomorrow)\b/gi,' ').replace(/\s+/g,' ').trim()
   .replace(/^(?:please )?(?:i(?:'ve| have)? )?(?:just |also )?(?:(?:had|drank|sipped|chugged|consumed|log|add|record|drink|hydration)(?:\s+|:\s*)){1,2}/i,'')
   .replace(/[.!]+$/,'').replace(/^(?:a|an|my|the)\s+/i,'').replace(/\s+(?:with|at|for) (?:breakfast|lunch|dinner|brunch|a snack)$/i,'')
   .trim();
  const relevant=!!kind(piece)||drinking.test(piece);
  if(/\b(?:last|next|ago|tonight|this (?:morning|afternoon|evening|week)|mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|on|by)\b|\d+\/\d+|\d+-\d+-\d+/i.test(s)&&relevant)needsDay();
  const hits=[...s.matchAll(volume)];
  let amount,scale,count=1,name='';
  if(!hits.length&&new RegExp('^'+portion+'$').test(s)){
   if(!['ml','oz'].includes(unit))needsSize();
   amount=Number(s);scale=sizes[unit];
  }else{
   if(!hits.length&&!relevant){if(!likely)return null;needsSize()}
   if(hits.length!==1)needsSize();
   const hit=hits[0];
   amount=Number(hit[2]);scale=sizes[hit[3].toLowerCase().replace(/s$/,'')];
   let before=s.slice(0,hit.index).trim(),after=s.slice(hit.index+hit[0].length).trim();
   const times=before.match(/^(?:(.*?) )?(\d+)\s*×$/),suffix=after.match(/^[x×]\s*(\d+)\b\s*/i);
   const bottles=before.match(new RegExp('^(\\d+)\\s+'+container+'(?:\\s+of)?(?:\\s+(.*))?$','i'));
   if(times){count=Number(times[2]);before=times[1]||''}
   else if(suffix){count=Number(suffix[1]);after=after.slice(suffix[0].length)}
   else if(bottles&&(/\beach\b/i.test(after)||/\bof$/i.test(before))){count=Number(bottles[1]);before=bottles[2]||'';after=after.replace(/\beach\b\)?/i,'').trim()}
   else if(/^\d+$/.test(before)&&new RegExp('^'+container+'\\b','i').test(after)){count=Number(before);before=''}
   after=after.replace(new RegExp('^'+container+'\\b\\s*','i'),'').replace(/^of\s+/i,'');
   name=(before+' '+after).replace(/[()]/g,' ').replace(/\s+/g,' ').trim().replace(/^(?:a|an|my|the)\s+/i,'');
   if(!kind(name)&&!drinking.test(piece)&&name){
    if(!likely)return null;
    if(!relevant)throw Error('Separate drinks from food, or name each drink and give its size.');
   }
   const rest=name.replace(/\b(?:7[- ]?up|h2o|v8|2% milk|1% milk|c4)\b/gi,'');
   if(/\d|[×+/=?]|(?:^|\s)[-−–—]|\b(?:each|between|half|double|triple|two|three|four|five|six|seven|eight|nine|ten|bottles?|cans?|glasses|mugs?)\b/i.test(rest))needsSize();
  }
  if(dates.length>1||(!dates.length&&days.length>1)||!validDay(today))needsDay();
  const day=(dates[0]||days[0]||defaultDay);
  const ref=typeof day==='string'?day.toLowerCase():'';
  const date=ref==='today'?today:ref==='yesterday'?new Date(Date.parse(today)-86400000).toISOString().slice(0,10):ref;
  if(!validDay(date)||date>today)needsDay();
  const ml=Math.round(amount*scale*count);
  if(!Number.isSafeInteger(ml)||ml<=0||ml>10000)throw Error('Use a measured volume between 1 and 10,000 ml per drink.');
  if(name.length>64)throw Error('Shorten the drink name to 64 characters or fewer.');
  const type=name?kind(name)||'other':'water';
  name=name?name.replace(/\b[a-z][a-z']*\b/g,(w,i)=>i&&/^(and|of|with|the|in)$/.test(w)?w:w[0].toUpperCase()+w.slice(1)):'Water';
  result.push({name,type,ml,date});
 }
 return result.length?result:null;
}
