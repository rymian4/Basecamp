// A receipt is evidence of a saved import; absence is not proof a scheduled job failed.
const dayValid=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const stamp=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))?Date.parse(v):0;
export function syncDeliveryStatus(data,date){
 if(!data||!dayValid(date))return {workout:'Unavailable — no confirmed planner',health:0,latest:null};
 const receipts=Object.entries(data.workoutImportReceipts||{}).filter(([key,item])=>dayValid(key)&&stamp(item?.appliedAt)).sort((a,b)=>stamp(b[1].appliedAt)-stamp(a[1].appliedAt));
 const latest=receipts.length?{date:receipts[0][0],time:stamp(receipts[0][1].appliedAt)}:null;
 const log=data.workoutLogs?.[date],receipt=stamp(data.workoutImportReceipts?.[date]?.appliedAt);
 let workout='No workout record yet — add or choose one in Train';
 if(data.workoutRemovedDates?.[date])workout='Automatic import paused for this date';
 else if(log?.dayType==='rest'||data.trainingRestDays?.[date]&&!log?.exercises?.length)workout='Rest day planned or recorded';
 else if(log?.dayType==='activity')workout='Activity day recorded';
 else if(Array.isArray(log?.exercises)&&log.exercises.length){workout=receipt?'Workout record and import receipt available':log.importSource==='chatgpt'?'Imported workout record · no dated receipt':'Workout record available in Train'}
 else if(receipt)workout='Import receipt recorded, but no current workout — check Train';
 else if(latest)workout='No workout or import receipt for today yet — check Train';
 return {workout,health:stamp(data.healthSnapshot?.exportedAt),latest};
}
