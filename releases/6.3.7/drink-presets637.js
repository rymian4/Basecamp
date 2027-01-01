// U.S. label estimates. Volume uses U.S. fl oz converted consistently to
// integer mL, even when a label prints a rounded serving such as "240 mL".
// Sugar is total sugars, already included in carbs. Sources are reference
// metadata only. No label requests or user data leave the editor.
export function drinkPresets(){
 const coke='https://www.coca-cola.com/us/en/brands/',simply=coke+'simply/products/';
 const pepsi='https://www.pepsicoproductfacts.com/Home/Product?',kroger='https://www.kroger.com/p/';
 const classic=kroger+'coca-cola-soda-bottle/0004900001259',diet=coke+'diet-coke/products/original',zero=coke+'coca-cola/products/zero/zero-sugar';
 const apple=simply+'juices-drinks/apple',tea=coke+'gold-peak-tea/gold-peak-products';
 const row=(id,type,name,oz,calories,carbs,sugar,protein,fat,aliases,source)=>({
  id,type,name,ml:Math.round(oz*29.5735295625),calories,carbs,sugar,protein,fat,aliases,source
 });
 const soda=(id,family,variant,name,calories,carbs,sugar,aliases,source,oz=12)=>({
  ...row(id,'soda',name,oz,calories,carbs,sugar,0,0,aliases,source),family,variant
 });
 return [
  // Use representative cola and apple juice labels for generic choices.
  soda('soda','soda','regular','Regular soda',140,39,39,['soda','soft drink','pop','cola','regular cola'],classic),
  soda('diet-soda','soda','diet','Diet soda',0,0,0,['diet cola','diet soft drink','diet pop'],diet),
  soda('zero-soda','soda','zero','Zero sugar soda',0,0,0,['soda zero','zero soda','zero sugar cola','zero sugar pop','sugar free soda'],zero),
  soda('coke','cola','regular','Coca-Cola',140,39,39,['coke','coca cola','coke classic','coca cola classic','coca cola original taste'],classic),
  soda('diet-coke','cola','diet','Diet Coke',0,0,0,['diet coca cola','coke diet'],diet),
  soda('coke-zero','cola','zero','Coke Zero',0,0,0,['coke zero sugar','coca cola zero sugar','coca cola zero','zero coke'],zero),
  soda('pepsi','pepsi','regular','Pepsi',150,41,41,['pepsi cola'],pepsi+'form=FTN&formula=35005%2A26%2A01-01&size=12'),
  soda('diet-pepsi','pepsi','diet','Diet Pepsi',0,0,0,['pepsi diet'],pepsi+'gtin=00012000008054'),
  soda('pepsi-zero','pepsi','zero','Pepsi Zero Sugar',0,0,0,['pepsi zero','zero pepsi'],pepsi+'form=FTN&formula=F0000014565&size=12'),
  soda('dr-pepper','dr-pepper','regular','Dr Pepper',150,40,39,['dr. pepper','drpepper','doctor pepper'],kroger+'dr-pepper-soda/0007800008213'),
  soda('diet-dr-pepper','dr-pepper','diet','Diet Dr Pepper',0,0,0,['diet dr. pepper','diet drpepper'],kroger+'dr-pepper-diet/0007800008331'),
  soda('dr-pepper-zero','dr-pepper','zero','Dr Pepper Zero Sugar',0,0,0,['dr pepper zero','dr. pepper zero'],'https://www.samsclub.com/ip/Dr-Pepper-Zero-Sugar-Soda-12-fl-oz-24-pk/15369058940'),
  soda('sprite','sprite','regular','Sprite',140,38,38,['lemon lime soda'],coke+'sprite/products/original'),
  soda('sprite-zero','sprite','zero','Sprite Zero Sugar',0,0,0,['sprite zero','zero sprite','diet sprite'],coke+'sprite/products/zero-sugar'),
  soda('mountain-dew','mountain-dew','regular','Mountain Dew',170,46,46,['mtn dew','mt dew'],pepsi+'gtin=00012000000850'),
  // Label says <1 g of carbohydrate. Use the midpoint for the estimate.
  soda('diet-mountain-dew','mountain-dew','diet','Diet Mountain Dew',0,0.5,0,['diet mtn dew','diet mt dew'],pepsi+'form=RTD&formula=44316%2A03%2A01-01&size=12'),
  soda('mountain-dew-zero','mountain-dew','zero','Mountain Dew Zero Sugar',0,0,0,['mountain dew zero','mtn dew zero','mtn dew zero sugar'],pepsi+'form=FTN&formula=F0000010197&size=12'),
  soda('7up','7up','regular','7UP',140,39,38,['7 up','seven up'],kroger+'7up-lemon-lime-soda/0007800000038'),
  soda('7up-zero','7up','zero','7UP Zero Sugar',0,0,0,['7up zero','7 up zero','diet 7up'],kroger+'7up-zero-sugar-lemon-lime-caffeine-free-soda-bottles/0007800001281'),
  soda('root-beer','root-beer','regular','A&W Root Beer',160,44,43,['root beer','a and w root beer'],kroger+'a-w-root-beer/0007800000187'),
  soda('ginger-ale','ginger-ale','regular','Canada Dry Ginger Ale',140,36,36,['ginger ale','canada dry'],kroger+'canada-dry-ginger-ale-soda-cans/0007800000114'),
  soda('fanta','fanta','regular','Fanta Orange',270,74,73,['orange soda','orange fanta','fanta'],coke+'fanta/products/orange',20),
  row('juice','juice','Fruit juice',8,110,27,25,0,0,['juice'],apple),
  row('orange-juice','juice','Orange juice',8,110,26,23,2,0,['oj','orange juice no pulp','simply orange','simply orange juice'],simply+'orange-juices/pulp-free'),
  row('apple-juice','juice','Apple juice',8,110,27,25,0,0,['simply apple','simply apple juice'],apple),
  row('cranberry-juice','juice','Cranberry juice blend',10,130,32,32,0,0,['cranberry juice','ocean spray cranberry juice','cranberry juice mix'],'https://www.target.com/p/-/A-17090092'),
  row('cranberry-cocktail','juice','Cranberry juice cocktail',8,110,28,25,0,0,['cranberry cocktail','ocean spray cranberry juice cocktail'],kroger+'ocean-spray-original-cranberry-juice-cocktail/0003120020007'),
  row('grape-juice','juice','Grape juice',8,140,37,35,1,0,['concord grape juice',"welch's grape juice"],kroger+'welch-s-family-size-100-concord-grape-juice/0004180026100'),
  row('pineapple-juice','juice','Pineapple juice',8,140,32,30,1,0,['dole pineapple juice'],'https://www.dolesunshine.com/us/en/products/canned-pineapple-juice-46-floz/'),
  row('lemonade','juice','Lemonade',8,110,29,27,0,0,['simply lemonade'],simply+'simply-lemonade/original'),
  row('fruit-punch','juice','Fruit punch',8,100,26,25,0,0,['simply fruit punch'],simply+'juices-drinks/fruit-punch'),
  row('gatorade','sports','Gatorade',20,140,36,34,0,0,['gatorade lemon lime','lemon lime gatorade','regular gatorade','sports drink'],pepsi+'gtin=00052000328684'),
  row('gatorade-zero','sports','Gatorade Zero',20,5,2,0,0,0,['gatorade zero sugar','g zero','zero gatorade','gatorade zero lemon lime'],pepsi+'form=RTD&formula=F0000007958&size=20'),
  row('unsweet-tea','tea','Unsweetened tea',18.5,0,0,0,0,0,['unsweet tea','unsweet iced tea','unsweetened iced tea','black tea','gold peak unsweetened tea'],tea),
  row('sweet-tea','tea','Sweet tea',18.5,190,48,48,0,0,['gold peak sweet tea','sweet iced tea','sweetened iced tea'],tea),
  row('zero-tea','tea','Zero sugar sweet tea',18.5,0,0,0,0,0,['diet sweet tea','gold peak zero sugar sweet tea'],tea),
  row('whole-milk','milk','Whole milk',8,150,12,11,8,8,['organic valley whole milk'],'https://www.organicvalley.coop/products/whole-milk'),
  row('2-percent-milk','milk','2% milk',8,130,12,11,8,5,['reduced fat milk','two percent milk','2 percent milk'],'https://www.organicvalley.coop/products/2-percent-reduced-fat-milk')
 ];
}
