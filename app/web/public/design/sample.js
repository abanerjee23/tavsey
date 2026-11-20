
(() => {
const root=document.getElementById('finance-design');
const $=s=>root.querySelector(s), $$=s=>[...root.querySelectorAll(s)];
const icons=()=>{try{globalThis.lucide?.createIcons?.({attrs:{width:17,height:17}});}catch{/* Optional icons must not block the preview. */}};
const money=n=>(n<0?'−':'')+'£'+Math.abs(n).toLocaleString('en-GB',{minimumFractionDigits:Number.isInteger(n)?0:2,maximumFractionDigits:2});
const safe=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=n=>'<i data-lucide="'+n+'" aria-hidden="true"></i>';
const buckets=[{id:'g',name:'Groceries',budget:300,next:300,colour:'sage',graphic:'shopping-basket',rule:'Supermarkets and food shops',shape:'jar'},{id:'d',name:'Eating out',budget:180,next:180,colour:'apricot',graphic:'utensils',rule:'Restaurants, cafés and takeaways',shape:'jar'},{id:'l',name:'Little joys',budget:150,next:150,colour:'lilac',graphic:'sparkles',rule:'Books, cinema and events',shape:'jar'},{id:'t',name:'Getting around',budget:120,next:120,colour:'sky',graphic:'train-front',rule:'Public transport and taxis',shape:'jar'}];
// Each row represents one purchase, with a single identity from authorisation through posting.
const transactions=[
 ['tesco-04','g','Tesco','Monzo',52,4,4],
 ['lidl-06','g','Lidl','Barclays',30,6,6],
 ['cinema-06','l','Cinema','Barclays',15,6,6],
 ['restaurant-07','d','Restaurant','Barclays',42,7,7],
 ['tfl-07','t','TfL','Monzo',18,7,7],
 ['tesco-08','g','Tesco','Barclays',18,8,9],
 ['tfl-10','t','TfL','Monzo',18,10,10],
 ['lidl-11','g','Lidl','Monzo',30,11,11],
 ['tesco-12','g','Tesco','Monzo',44,12,12],
 ['restaurant-12','d','Restaurant','Barclays',53,12,12],
 ['bookshop-12','l','Bookshop','Barclays',27,12,12],
 ['ocado-13','g','Ocado','Barclays',26,13,15],
 ['museum-13','l','Museum','Monzo',18,13,16],
 ['tesco-20','g','Tesco','Monzo',50,20,20],
 ['cafe-21','d','Café','Monzo',35,21,21],
 ['tfl-21','t','TfL','Monzo',28,21,21],
 ['waitrose-22','g','Waitrose','Barclays',60,22,22],
 ['concert-22','l','Concert','Barclays',36,22,22],
 ['taxi-23','t','Taxi','Barclays',24,23,23],
 ['takeaway-24','d','Takeaway','Barclays',15,24,null]
].map(([id,bucket,merchant,account,amount,authorised,posted])=>({id,bucket,merchant,account,amount,authorised,posted}));
const figures=Object.fromEntries([1,8,14,24].map(date=>[date,Object.fromEntries(
 ['g','d','l','t'].map(key=>{
  const total=transactionTotals(transactions.filter(tx=>tx.bucket===key&&tx.authorised<=date),date);
  return [key,[total.spent,total.pending]];
 })
)]));
const reviews=[
 {id:'card',name:'Credit card payment',account:'Barclays',amount:500,status:'Statement needed'},
 {id:'deposit',name:'House deposit transfer',account:'Savings',amount:400,status:'Awaiting bank confirmation'}
];
const outlooks={1:{g:300,d:180,l:150,t:120},8:{g:300,d:180,l:150,t:120},14:{g:370,d:220,l:150,t:120},24:{g:400,d:240,l:150,t:120}};
// Sample October totals for the same days of the month. The comparison is posted spending only.
const octoberPosted={1:{g:0,d:0,l:0,t:0},8:{g:96,d:32,l:10,t:15},14:{g:140,d:70,l:51,t:30},24:{g:275,d:110,l:76,t:70}};
const billsPaid={1:0,8:1800,14:2050,24:2300};
let receiptClass='unresolved';
let transactionBuckets={};
let comparisonMode='snapshots';
let screen='snapshots',day=24,selected=null,panelType='',editColour='sage',photo=null;
const uploads={};
let savedNovemberPlan=null, novemberDraft=null;
let planRevisions=[], goalTargets={}, savingsTargets={};
const goalMonths=['January','February','March','April','May','June','July','August','September','October','November','December'];
// Read-only bank fixtures. Reported balances and transaction histories arrive independently.
const savingsSources={
 watch:{id:'watch',bank:'Monzo',name:'Watch fund',colour:'apricot',graphic:'watch',asOf:'2026-11-24',opening:0,balance:1304.80,entries:[
  {id:'w-aug',date:'2026-08-24',type:'transfer',amount:300},
  {id:'w-sep',date:'2026-09-24',type:'transfer',amount:300},
  {id:'w-oct',date:'2026-10-24',type:'transfer',amount:300},
  {id:'w-nov',date:'2026-11-08',type:'transfer',amount:400},
  {id:'w-interest',date:'2026-11-24',type:'interest',amount:4.80}
 ]},
 rainy:{id:'rainy',bank:'HSBC',name:'Rainy day savings',colour:'sage',graphic:'sprout',asOf:'2026-11-24',opening:2300,balance:2400,entries:[
  {id:'r-nov',date:'2026-11-12',type:'transfer',amount:100}
 ]},
 holiday:{id:'holiday',bank:'HSBC',name:'Holiday savings',colour:'sky',graphic:'sun',asOf:'2026-11-24',opening:900,balance:900,entries:[]}
};
let novemberSavePending=false, novemberSaveFailed=false;
const undoPlans=[],conversation=[];
let focusedRow=null;
let snapshotReturnTarget=null;
let allocationScope='',allocationDrag=false;
const usualDemo={},templateUndo=[];
let templateSequence=0,userTemplate=null,templateMonth=null,templateFocus=null;
let preferences={cadence:'demand',time:'Friday at 18:00',reviewReminder:false};
const appearanceColours=['sage','apricot','lilac','sky','rose','gold'];
const appearanceShapes={jar:'15px 15px 34px 34px',soft:'24px',capsule:'60px 60px 35px 35px'};
const appearanceGraphics=[['shopping-basket','Basket'],['utensils','Food'],['sparkles','Sparkles'],['train-front','Travel'],['coffee','Coffee'],['heart','Heart'],['sprout','Sprout'],['house','House'],['landmark','Bank'],['credit-card','Card'],['none','None']];
const round=n=>Math.round(n*100)/100;
const editablePlanKeys=['bills','g','d','l','t','isa','deposit'];
function snapshotPlan(date){
 let found=null;
 for(const revision of planRevisions){
  if(revision.asOf<=date&&(!found||revision.asOf>=found.asOf))found=revision;
 }
 return found?.amounts??{};
}
function cleanPlan(revision){
 const asOf=Number(revision?.asOf);
 if(![1,8,14,24].includes(asOf)||!revision.amounts||typeof revision.amounts!=='object')return null;
 const amounts={};
 for(const key of editablePlanKeys){
  const value=revision.amounts[key];
  if(Number.isFinite(value)&&value>=0&&value<=100000)amounts[key]=round(value);
 }
 return Object.keys(amounts).length?{asOf,amounts}:null;
}
function plannerAmounts(){return novemberDraft??savedNovemberPlan?.amounts??{};}
function budgetFor(b,date=day){return snapshotPlan(date)[b.id]??b.budget;}
function restorePlans(saved,legacy,date,revisions){
 const legacyDate=[date,24,14,8,1].find(d=>legacy?.[d]&&Object.keys(legacy[d]).length);
 savedNovemberPlan=cleanPlan(saved)??cleanPlan({asOf:legacyDate,amounts:legacy?.[legacyDate]});
 planRevisions=Array.isArray(revisions)?revisions.slice(-12).map(cleanPlan).filter(Boolean):
  savedNovemberPlan?[savedNovemberPlan]:[];
}
function getBucket(id){return buckets.find(b=>b.id===id);}
function transactionBucket(tx){return transactionBuckets[tx.id]??tx.bucket;}
function bucketTransactions(key,date){return transactions.filter(tx=>tx.authorised<=date&&transactionBucket(tx)===key);}
function isPosted(tx,date){return tx.posted!==null&&tx.posted<=date;}
function transactionTotals(rows,date){
 const totals={spent:0,pending:0};
 for(const tx of rows)totals[isPosted(tx,date)?'spent':'pending']+=tx.amount;
 return totals;
}
function amounts(b,date=day){
 const {spent,pending}=transactionTotals(bucketTransactions(b.id,date),date);
 return {spent,pending,left:round(budgetFor(b,date)-spent-pending)};
}
function ledgerRow(label,value,note='',total=false){return '<div class="fd-ledger-row'+(total?' total':'')+'"><span>'+safe(label)+(note?'<small>'+safe(note)+'</small>':'')+'</span><strong>'+safe(value)+'</strong></div>';}
function classifyReceipt(){
 if(day!==24)return;
 panelType='classification';panel('A payment without a clear purpose.','24 November · £120 received · sample transaction',
 '<div class="fd-ledger">'+ledgerRow('Sender','Alex')+ledgerRow('Reference','November')+'</div><p class="fd-answer">There isn’t enough evidence to decide whether this is income or a transfer. '+(receiptClass==='unresolved'?'It is excluded from your savings forecast until classified.':'Current classification: '+(receiptClass==='income'?'personal income.':'own-account transfer.'))+'</p><div class="fd-chips"><button class="fd-button" data-classify="income">Personal income</button><button class="fd-button" data-classify="transfer">Transfer from my account</button><button class="fd-button quiet" data-classify="unresolved">Leave unclassified</button></div><p class="fd-caption">Preview choices only. The live flow would also support shared-cost contributions and refunds, linked to the relevant expense.</p>');
}
async function persist(){

 try{
  localStorage.setItem("tavsey.design.v1",JSON.stringify({modelContent:{screen,snapshotDay:day,compare:screen==='comparison',selectedBucket:getBucket(selected)?.name??null,illustrative:true},privateContent:{receiptClass,transactionBuckets,savedNovemberPlan,planRevisions,goalTargets,savingsTargets,heldSavings:true,usualDemo,userTemplate,templateMonth,device:$('.fd-frame').classList.contains('phone')?'phone':'desktop',buckets:buckets.map(({id,name,next,colour,graphic,rule,shape,budget,newBucket})=>({id,name,next,colour,graphic,rule,shape,budget,newBucket:!!newBucket})),preferences}}));
  return true;
 }catch{return false;}
}
const screenTitles={snapshots:'Snapshots',accounts:'Accounts',preferences:'Preferences',plans:'Buckets',comparison:'Snapshots / Compare','template-month':'December plan'};
function closePanel(restoreFocus=false){
 allocationScope='';allocationDrag=false;selected=null;focusedRow=null;panelType='';
 $('.fd-breadcrumb').textContent='Tavsey / '+screenTitles[screen];
 $('.fd-main').classList.toggle('fd-calculating',false);
 $('.fd-main').classList.toggle('fd-ask-open',false);
 $('.fd-main').classList.toggle('fd-snapshot-detail',false);
 $('.fd-main').classList.toggle('fd-bucket-editor',false);
 $('#fd-assistant-context').textContent=screen==='snapshots'?day+' Nov snapshot':'November';
 $('#fd-command').placeholder=screen==='snapshots'?'Ask about this snapshot…':'Ask or change something…';
 $('#fd-assistant-reply').hidden=true;
 $('#fd-panel').hidden=true;
 $('#fd-panel').replaceChildren();
 if(screen==='snapshots')renderSnapshotPlanStatus();
 if(restoreFocus)snapshotReturnTarget?.focus?.();
 snapshotReturnTarget=null;
}
function navigate(next){
 screen=next;
 closePanel();
 $('.fd-main').classList.toggle('fd-snapshot-compare',screen==='comparison');
 $('.fd-main').classList.toggle('fd-settings',screen==='preferences');
 if(screen==='preferences')showPreferences();
 $('#fd-period').textContent=['template-month','plans'].includes(next)?'December 2026':'November 2026';
 $('#fd-assistant-context').textContent=next==='template-month'?'December plan':next==='plans'?'Usual monthly plan':'November';
 $$('[data-screen]').forEach(el=>el.hidden=el.dataset.screen!==screen);
 const activeTab=screen==='comparison'?'snapshots':screen==='template-month'?'plans':screen;
 $$('[data-nav]').forEach(el=>{if(el.dataset.nav===activeTab)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');});
 $('#fd-toast').textContent='';
 render();
 persist();
}
function renderSnapshotPlanStatus(){
 const status=$('#fd-snapshot-date');
 const saved=Object.keys(snapshotPlan(day)).length>0;
 status.hidden=!novemberDraft&&!saved;
 status.textContent=novemberDraft?'Unsaved November draft':'Saved November plan';
}
function renderBuckets(){
 renderAnalytics();
 const historic=buckets.filter(b=>!b.newBucket);
 const remaining=round(historic.reduce((sum,b)=>sum+amounts(b).left,0));
 const spending=savedSnapshot(day).spending;
 const budget=historic.reduce((sum,b)=>sum+budgetFor(b),0);
 const {pending}=transactionTotals(transactions.filter(tx=>tx.authorised<=day),day);
 $('#fd-data-as-of').textContent='As of '+day+' Nov · Sample refresh 18:00';
 $('#fd-total-used').textContent=money(spending)+' of '+money(budget)+' used'+(pending?' · includes '+money(pending)+' pending':'');
 renderMonthChanges();
 $('#fd-total-left').textContent=money(Math.abs(remaining));
 $('#fd-total-status').textContent=remaining<0?'over budget':'left';
 renderSnapshotPlanStatus();
 if(screen==='snapshots'&&!panelType)$('#fd-assistant-context').textContent=day+' Nov snapshot';
 if(!$('#fd-buckets').children.length)$('#fd-buckets').innerHTML=historic.map(b=>'<button class="fd-bucket" data-bucket="'+b.id+'"><span class="fd-bucket-name"></span><span class="fd-budget"></span><span class="fd-vessel"><span class="fd-liquid"></span><span class="fd-motif"></span></span><span class="fd-remaining"></span><span class="fd-used"></span></button>').join('');
 historic.forEach(b=>{
  const el=$('[data-bucket="'+b.id+'"]'),a=amounts(b),image=uploads[b.id],budget=budgetFor(b);
  el.style.setProperty('--liquid','var(--'+b.colour+')');
  el.setAttribute('aria-label',b.name+', '+money(Math.abs(a.left))+(a.left<0?' over budget':' left')+'. Explore spending.');
  el.querySelector('.fd-bucket-name').textContent=b.name;
  el.querySelector('.fd-budget').textContent=money(budget)+' budget';
  el.querySelector('.fd-vessel').style.borderRadius=b.shape==='soft'?'24px':b.shape==='capsule'?'60px 60px 35px 35px':'15px 15px 34px 34px';
  el.querySelector('.fd-liquid').style.height=(budget?Math.max(0,a.left)/budget*100:0)+'%';
  const motif=el.querySelector('.fd-motif');
  const graphicKey=image||b.graphic;
  if(motif.dataset.graphic!==graphicKey){motif.innerHTML=image?'<img src="'+image+'" alt="" style="width:46px;height:46px;object-fit:cover;border-radius:50%">':b.graphic==='none'?'':icon(b.graphic);motif.dataset.graphic=graphicKey;}
  el.querySelector('.fd-remaining').textContent=money(Math.abs(a.left))+(a.left<0?' over':' left');
  el.querySelector('.fd-used').textContent=a.pending?money(a.spent)+' posted · '+money(a.pending)+' pending':money(a.spent)+' spent';
 });
 $$('[data-day]').forEach(el=>el.setAttribute('aria-pressed',String(Number(el.dataset.day)===day)));
 renderReviews();
}
function reviewCount(){return (day>=14?reviews.length:0)+Number(day===24&&receiptClass==='unresolved');}
function renderReviews(){
 const open=day>=14?reviews:[];
 const incoming=day===24&&receiptClass==='unresolved';
 const count=reviewCount();
 $('#fd-review-queue').hidden=count===0;
 $('#fd-review-count').textContent='Needs review · '+count;
 const row=(name,description,amount,control)=>
  '<div class="fd-list-row"><div><p class="fd-list-title">'+name+'</p><p class="fd-list-description">'+description+'</p></div><div class="fd-row"><span>'+money(amount)+'</span>'+control+'</div></div>';
 $('#fd-review-list').innerHTML=open.map(item=>row(item.name,item.account+' · '+item.status,item.amount,
  '<button class="fd-button quiet" data-review="'+item.id+'" aria-label="Review '+item.name.toLowerCase()+'">Details</button>')).join('')+
  (incoming?row('Incoming payment','Alex · HSBC',120,'<button class="fd-button quiet" data-action="classify">Classify</button>'):'');
}
function renderPlans(){
 const vessel=(colour,shape,graphic)=>'<span class="fd-vessel fd-template-vessel" aria-hidden="true" style="--liquid:var(--'+colour+');border-radius:'+appearanceShapes[shape]+'"><span class="fd-liquid"></span><span class="fd-motif">'+graphic+'</span></span>';
 const expenseCard=row=>'<button type="button" class="fd-bucket" data-edit="'+row.id+'">'+vessel(row.colour,row.shape,bucketGraphic(row))+
  '<span class="fd-bucket-name">'+safe(row.name)+'</span><span class="fd-remaining">'+money(row.amount)+'</span></button>';
 const savingsCard=bucket=>'<button type="button" class="fd-bucket" data-open-goal="'+bucket.id+'">'+vessel(bucket.colour,'jar',icon(bucket.graphic))+
  '<span class="fd-bucket-name">'+safe(bucket.name)+'</span><span class="fd-remaining">'+money(bucket.balance)+'</span>'+
  '<span class="fd-savings-card-source">'+safe(bucket.bank)+'</span></button>';
 const group=(label,cards)=>cards.length?'<section class="fd-bucket-group"><h2>'+label+'</h2><div class="fd-buckets">'+cards.join('')+'</div></section>':'';
 const income=userTemplate.filter(row=>row.kind==='income').map(row=>
  '<button type="button" class="fd-button fd-plan-income" data-edit="'+row.id+'">'+icon('landmark')+safe(row.name)+' <strong>'+money(row.amount)+'</strong></button>'
 ).join('');
 $('#fd-usual-savings').textContent=money(templateTotal(userTemplate));
 $('#fd-plans').innerHTML='<section class="fd-bucket-group"><h2>Income</h2><div class="fd-row">'+income+'</div></section>'+
  group('Spending & bills',userTemplate.filter(row=>row.kind==='expense').map(expenseCard))+
  group('Savings',Object.values(savingsSources).map(savingsCard));
}
function render(){
 renderBuckets();renderPlans();renderComparison();renderTemplateMonth();
 $('#fd-savings-accounts').innerHTML=Object.values(savingsSources).map(source=>
  '<div class="fd-list-row"><div><p class="fd-list-title">'+safe(source.bank+' · '+source.name)+
  '</p><p class="fd-list-description">Sample balance · '+prettyDate(source.asOf)+'</p></div><span>'+money(source.balance)+'</span></div>'
 ).join('');
 icons();
}
function panel(title,context,body){
 allocationScope='';
 const main=$('.fd-main'), detail=$('#fd-panel');
 const snapshotDetail=screen==='snapshots'&&['income','chat','savings','classification','review','statement'].includes(panelType);
 const goalView=screen==='plans'&&['goal','goal-allocation'].includes(panelType);
 const entering=snapshotDetail&&!main.classList.contains('fd-snapshot-detail');
 if(entering){
  const active=document.activeElement;
  snapshotReturnTarget=root.contains(active)&&active!==document.body?active:$('[data-day="'+day+'"]');
 }
 main.classList.toggle('fd-snapshot-detail',snapshotDetail);
 main.classList.toggle('fd-calculating',!snapshotDetail&&panelType==='savings');
 $('#fd-assistant-context').textContent=title+' · '+day+' Nov';
 $('#fd-command').placeholder=panelType==='chat'?'Ask about '+title+'…':panelType==='savings'?'Ask or change an allocation…':snapshotDetail?'Ask about this snapshot…':'Ask or change something…';
 $('#fd-assistant-reply').hidden=true;
 detail.hidden=false;
 const close='<button class="fd-button quiet fd-iconbutton" data-action="close-panel" aria-label="Close detail">'+(panelType==='savings'?'Done':icon('x'))+'</button>';
 const showBack=snapshotDetail||goalView;
 const back='<button class="fd-button quiet fd-snapshot-back" data-action="close-panel">'+icon('arrow-left')+
  (goalView?'Back to buckets':'Back to '+day+' Nov snapshot')+'</button>';
 detail.innerHTML=(showBack?back:'')+'<div class="fd-panel-heading"><div><h2>'+safe(title)+'</h2><p class="fd-context">'+safe(context)+'</p></div>'+(showBack?'':close)+'</div>'+body;
 icons();
 if(entering&&document.activeElement!==$('#fd-command'))detail.querySelector('[data-action="close-panel"]').focus?.();
}
function bucketGraphic(row){
 const photo=uploads[row.id];
 return photo?'<img src="'+safe(photo)+'" alt="" style="width:46px;height:46px;object-fit:cover;border-radius:50%">':row.graphic==='none'?'':icon(row.graphic);
}
function editor(id){
 const row=id?userTemplate.find(item=>item.id===id):null;
 if(id&&!row)return;
 selected=id;
 panelType='edit';
 const bucket=row??{name:'',amount:0,kind:'expense',colour:'sage',graphic:'sparkles',shape:'jar',rule:''};
 editColour=bucket.colour;
 photo=uploads[id]??null;
 const source=document.activeElement;
 const choices=(options,current)=>options.map(([value,label])=>'<option value="'+value+'"'+(value===current?' selected':'')+'>'+label+'</option>').join('');
 const colours=appearanceColours.map(colour=>'<button type="button" class="fd-colour" data-edit-colour="'+colour+'" aria-label="'+colour+'" aria-pressed="'+(colour===editColour)+'" style="--swatch:var(--'+colour+')"><span></span></button>').join('');
 panel(row?'Edit bucket':'New bucket','Your usual monthly plan',
  '<div class="fd-bucket-preview" aria-hidden="true"><span class="fd-vessel" id="fd-edit-vessel"><span class="fd-liquid"></span><span class="fd-motif" id="fd-edit-motif"></span></span></div>'+
  '<form id="fd-editor-form"><div class="fd-fields">'+
  '<div><label for="fd-edit-name">Name</label><input id="fd-edit-name" value="'+safe(bucket.name)+'" placeholder="e.g. Weekend adventures" maxlength="40" required></div>'+
  '<div><label for="fd-edit-amount">Usual monthly amount (£)</label><input id="fd-edit-amount" type="number" min="0" max="100000" step="0.01" value="'+bucket.amount+'" required></div>'+
  (bucket.kind==='destination'?'<input id="fd-edit-kind" type="hidden" value="destination">':
   '<div><label for="fd-edit-kind">What is it for?</label><select id="fd-edit-kind">'+choices([['expense','Spending or bills'],['income','Income']],bucket.kind)+'</select></div>')+
  '<div><label for="fd-edit-rule">What belongs here? (optional)</label><input id="fd-edit-rule" value="'+safe(bucket.rule)+'" maxlength="110"></div></div>'+
  '<details class="fd-pocket-group"><summary>Appearance</summary><div class="fd-fields" style="margin-top:12px">'+
  '<div class="fd-span"><label>Colour</label><div class="fd-palette">'+colours+'</div></div>'+
  '<div><label for="fd-edit-graphic">Graphic</label><select id="fd-edit-graphic">'+choices(appearanceGraphics,bucket.graphic)+'</select></div>'+
  '<div><label for="fd-edit-shape">Shape</label><select id="fd-edit-shape">'+choices([['jar','Jar'],['soft','Soft square'],['capsule','Capsule']],bucket.shape)+'</select></div>'+
  '<div class="fd-span"><label for="fd-edit-image">Personal image (this session)</label><input id="fd-edit-image" type="file" accept="image/png,image/jpeg,image/webp"></div></div></details>'+
  '<div class="fd-row" style="margin-top:22px"><button class="fd-button primary" type="submit">'+(row?'Save bucket':'Create bucket')+'</button><button class="fd-button quiet" type="button" data-action="close-panel">Cancel</button>'+
  (row?'<button class="fd-button quiet" type="button" data-action="remove-bucket">Remove bucket</button>':'')+'</div><p id="fd-editor-error" class="fd-message" role="alert"></p></form>');
 $('.fd-main').classList.toggle('fd-bucket-editor',true);
 snapshotReturnTarget=source;
 $('#fd-assistant-context').textContent='Usual monthly plan';
 renderBucketPreview();
 $('#fd-edit-name').focus?.();
}
function renderBucketPreview(){
 const vessel=$('#fd-edit-vessel');
 vessel.style.setProperty('--liquid','var(--'+editColour+')');
 vessel.style.borderRadius=appearanceShapes[$('#fd-edit-shape').value];
 $('#fd-edit-motif').innerHTML=photo?'<img src="'+safe(photo)+'" alt="" style="width:46px;height:46px;object-fit:cover;border-radius:50%">':bucketGraphic({graphic:$('#fd-edit-graphic').value});
 icons();
}
function finishBucketEdit(message,id){
 closePanel();
 render();
 ($('#fd-plans [data-edit="'+id+'"], #fd-plans [data-open-goal="'+id+'"]')||$('#fd-new-bucket')).focus?.();
 $('#fd-toast').textContent=message;
 persist();
}
function saveBucket(){
 const name=$('#fd-edit-name').value.trim();
 const amount=Number($('#fd-edit-amount').value);
 const kind=$('#fd-edit-kind').value;
 const existing=userTemplate.find(row=>row.id===selected);
 const error=$('#fd-editor-error');
 if(!name||userTemplate.some(row=>row.id!==selected&&row.name.toLowerCase()===name.toLowerCase())){error.textContent='Give this bucket a unique name.';return;}
 if(!existing&&userTemplate.length>=20){error.textContent='This preview supports up to 20 buckets.';return;}
 if(existing?.kind==='income'&&kind!=='income'&&!userTemplate.some(row=>row.id!==existing.id&&row.kind==='income')){error.textContent='Keep at least one income bucket. Its amount can be £0.';return;}
 const row=existing??newTemplateRow(name,kind,amount);
 Object.assign(row,{name,kind,amount:round(amount),colour:editColour,graphic:$('#fd-edit-graphic').value,shape:$('#fd-edit-shape').value,rule:$('#fd-edit-rule').value.trim()});
 if(!existing)userTemplate.push(row);
 if(photo)uploads[row.id]=photo;else delete uploads[row.id];
 finishBucketEdit('Saved to your usual monthly plan.',row.id);
}
function removeBucket(){
 const row=userTemplate.find(item=>item.id===selected);
 if(!row)return;
 if(row.kind==='income'&&!userTemplate.some(item=>item.id!==row.id&&item.kind==='income')){$('#fd-editor-error').textContent='Keep at least one income bucket. Its amount can be £0.';return;}
 userTemplate=userTemplate.filter(item=>item.id!==row.id);
 delete uploads[row.id];
 delete goalTargets[row.id];
 finishBucketEdit('Removed from your usual monthly plan.',row.id);
}
function reviewDetail(id){panelType='review';const r=reviews.find(x=>x.id===id);panel(r.name,r.account+' · '+money(r.amount),'<p class="fd-answer">'+safe(r.status)+'.</p><p class="fd-small fd-muted">'+(id==='card'?'The statement amount and due date need checking before this item can be reconciled.':id==='deposit'?'You marked this transfer complete. It has not yet been matched to a bank transaction.':'This allocation is linked to recorded account activity in the sample month.')+'</p>'+(id==='card'?'<button class="fd-button" data-action="statement" style="margin-top:18px">Review sample statement</button>':id==='deposit'?'<button class="fd-button" data-action="acknowledge-transfer" style="margin-top:18px">Keep as awaiting bank confirmation</button>':''));}
function statement(){panelType='statement';panel('Credit card statement','Barclays · Sample document','<div class="fd-receipt"><h3>November statement</h3><div class="fd-row"><span>Statement amount</span><strong>£500</strong></div><div class="fd-row"><span>Payment due</span><span>20 November</span></div><div class="fd-row"><span>Payment observed</span><span>Not yet</span></div></div><button class="fd-button primary" data-action="confirm-statement">Confirm statement details</button><p class="fd-caption">This checks the record. It does not make a payment.</p>');}
function connect(){panelType='connect';panel('Connect on your terms.','Connection flow preview','<p class="fd-answer">Choose a provider to preview what the app would request.</p><div class="fd-chips">'+['HSBC','Monzo','Barclays','Trading 212'].map(n=>'<button class="fd-button" data-provider="'+n+'">'+n+'</button>').join('')+'<p class="fd-caption">No login details are collected in this wireframe.</p>');}
function baseCalculation(date=day){
 return {income:4700+(date===24&&receiptClass==='income'?120:0),bills:2300,...outlooks[date],debt:500,deposit:400,isa:250};
}
function recordedSpending(key,date=day){
 if(key==='bills')return billsPaid[date];
 const {spent,pending}=transactionTotals(bucketTransactions(key,date),date);
 return spent+pending;
}
function calculation(date=day,plan=snapshotPlan(date)){return {...baseCalculation(date),...plan};}
function forecastAmount(key,c,date=day){
 if(key==='bills')return Math.max(c[key],billsPaid[date]);
 // Reclassification moves actual spending. It leaves the original estimate of future spending intact.
 const recordedAtSnapshot=figures[date][key]?.reduce((a,b)=>a+b,0)??0;
 return recordedSpending(key,date)+Math.max(0,c[key]-recordedAtSnapshot);
}
function outlook(date=day,plan=snapshotPlan(date)){
 const c=calculation(date,plan);
 const variable=round(['g','d','l','t'].reduce((sum,key)=>sum+forecastAmount(key,c,date),0));
 const actual=Object.values(figures[date]).reduce((sum,[posted,pending])=>sum+posted+pending,0);
 const extra=date===24&&receiptClass==='income'?120:0;
 return {variable,actual,extra,personalIncome:(date===1?0:4700)+extra,expectedIncome:c.income,savings:round(c.income-forecastAmount('bills',c,date)-variable-c.debt),baseline:1150,remaining:round(variable-actual),unknown:date===24&&receiptClass==='unresolved'?120:0};
}
function renderAnalytics(){
 const a=outlook(),delta=round(a.savings-a.baseline);
 $('#fd-personal-income').textContent=money(a.personalIncome);
 $('#fd-projected-savings').textContent=money(a.savings);
 $('#fd-savings-change').textContent=delta===0?'As planned':(delta>0?'+':'−')+money(Math.abs(delta))+' vs plan';
 $('#fd-unclassified').hidden=day!==24||receiptClass!=='unresolved';
 renderSavingsTrail();
}
function incomeDetail(){
 selected=null;panelType='income';const a=outlook();
 panel('What you actually brought in',day+' Nov',
 '<div class="fd-ledger">'+ledgerRow('DELOITTE LLP',money(day===1?0:4700),'HSBC · Salary')+
 (a.extra?ledgerRow('Other income','£120'):'')+ledgerRow('Total',money(a.personalIncome),'',true)+'</div>'+
 '<details class="fd-history"><summary>Excluded credits</summary><div class="fd-ledger">'+ledgerRow('Shared-cost contribution',money(day===1?0:1800))+ledgerRow('Own-account transfer',money(day===1?0:500))+ledgerRow('October refund',money(day===1?0:40))+(a.unknown?ledgerRow('Unclassified','£120'):'')+'</div></details>'+
 (day===1?'<p class="fd-caption">£4,700 expected</p>':'')+
 (day===24?'<button class="fd-button quiet" data-action="classify">Review £120</button>':''));
}
function rowName(key){return {income:'Personal income',bills:'Your bills',debt:'Older debt',deposit:'House deposit',isa:'ISA contribution'}[key]||getBucket(key)?.name||key;}
function assistantReply(message,record=true){
 $('#fd-assistant-reply').textContent=message;$('#fd-assistant-reply').hidden=!message;
 if(record&&message)conversation.push({role:'Assistant',text:message,day});
 renderConversation();
}
function renderConversation(){
 $('#fd-history').hidden=!conversation.length;
 $('#fd-history-label').textContent='Conversation · '+conversation.length;
 $('#fd-history-messages').innerHTML=conversation.slice(-20).map(m=>'<p><small>'+safe(m.role)+' · '+m.day+' Nov</small>'+safe(m.text)+'</p>').join('');
}
function applyCalculationCommand(text){
 const low=text.toLowerCase();
 if(/^undo\b/.test(low)){undoCalculation();return true;}
 if(!/\d/.test(low))return false;
 // The prototype handles a deliberately bounded command vocabulary.
 // All proposed edits are validated before applying any of them.
 const parts=low.split(/\s+(?:and|then)\s+|;/).map(s=>s.trim()).filter(Boolean);
 const c=calculation(day,plannerAmounts()),edits=[];
 for(const part of parts){
  const matching=[['g',/grocer|supermarket/],['d',/eating|dining|restaurant/],['l',/little joys|entertainment/],['t',/transport|getting around|travel/],['income',/salary|income/],['bills',/bills|household/],['isa',/isa/],['deposit',/savings pot|house deposit/],['debt',/older debt|card repayment/]].filter(([key,re])=>re.test(part)||getBucket(key)&&part.includes(getBucket(key).name.toLowerCase()));
  if(matching.length>1){assistantReply('Give each item its own amount, for example “groceries £200 and eating out £150”.');return true;}
  const key=matching[0]?.[0]||(/\b(?:make|set|change|increase|reduce)\s+(?:it|that|this)\b/.test(part)||/^£?\d+(?:\.\d+)?$/.test(part)?focusedRow:null);
  if(!key){assistantReply('Which allocation should I change?');return true;}
  if(key==='debt'){assistantReply('That £500 is an existing balance. This preview keeps it reserved; it cannot be removed by changing a budget.');return true;}
  const futureOnly=/usual|every month|template|recurring/.test(part)&&!/rather than|instead of/.test(part);
  if(/next month|december/.test(part)&&!futureOnly){assistantReply('Open December to change its plan, or say “my usual amount” to change the template.');return true;}
  if(/\?/.test(part)||/how much|what is|what was|did i|have i/.test(part)){return false;}
  if(key==='income'&&!futureOnly){assistantReply('November income comes from the account activity shown in your snapshot.');return true;}
  const numbers=[...part.matchAll(/(?:£\s*)?(-?\d[\d,]*(?:\.\d+)?)/g)];
  const to=part.match(/\bto\s*£?\s*(-?\d[\d,]*(?:\.\d+)?)/);
  if(!numbers.length){assistantReply('What amount should I use for '+rowName(key)+'?');return true;}
  if(numbers.length>1&&!to&&!/rather than|instead of/.test(part)){assistantReply('Which amount should I use for '+rowName(key)+'?');return true;}
  let value=Number((to?.[1]||numbers[0][1]).replaceAll(',',''));
  if(!Number.isFinite(value)||value<0||value>100000){assistantReply('Use an amount between £0 and £100,000.');return true;}
  const used=futureOnly?0:getBucket(key)?amounts(getBucket(key)).spent+amounts(getBucket(key)).pending:key==='bills'?billsPaid[day]:0;
  if(/remaining|rest of|left to spend|more this month/.test(part))value+=used;
  else if(/\bby\b/.test(part)){
   if(/reduce|lower|decrease|cut/.test(part))value=c[key]-value;
   else if(/increase|raise|add/.test(part))value=c[key]+value;
   else {assistantReply('Set a total, or increase or reduce the current amount?');return true;}
  }
  value=round(value);
  if(value<0||value>100000){assistantReply('That change is outside the supported amount range.');return true;}
  const linked=usualTemplateRow(key);
  if(!futureOnly&&goalFor(linked)){assistantReply('Change that contribution in its goal plan, or say “Plan £'+money(value).slice(1)+' for the '+linked.name+' in November”.');return true;}
  if(futureOnly&&!linked){assistantReply('Add '+rowName(key)+' to your usual plan in Buckets first.');return true;}
  edits.push({key,value,futureOnly});
 }
 if(!edits.length)return false;
 const before=outlook(day,plannerAmounts()).savings;
 const monthly=edits.filter(edit=>!edit.futureOnly);
 if(monthly.length){
  undoPlans.push(novemberDraft);
  const next={...plannerAmounts()};
  monthly.forEach(({key,value})=>{next[key]=value;});
  novemberDraft=next;
 }
 edits.filter(edit=>edit.futureOnly).forEach(({key,value})=>{
  usualTemplateRow(key).amount=value;
 });
 focusedRow=edits.at(-1).key;
 savingsDetail();
 const after=outlook(day,plannerAmounts()).savings,diff=round(after-before);
 assistantReply(monthly.length?edits.map(e=>rowName(e.key)+' '+money(e.value)).join(' · ')+'. Projected savings '+money(after)+(diff===0?'.':' ('+(diff>0?'+':'−')+money(Math.abs(diff))+').'):'Usual amounts updated.');
 if(edits.some(edit=>edit.futureOnly))persist();
 return true;
}
function undoCalculation(){
 if(!undoPlans.length){assistantReply('No changes to undo.');return;}
 novemberDraft=undoPlans.pop();
 savingsDetail();
 assistantReply('Undone. Projected savings '+money(outlook(day,plannerAmounts()).savings)+'.');
}
function renderTransactionList(bucket,editingId){
 const rows=bucketTransactions(bucket.id,day).slice().reverse();
 if(!rows.length)return '<p class="fd-answer">No transactions through '+day+' Nov.</p>';
 const destinationOptions=buckets.filter(item=>item.id!==bucket.id&&!item.newBucket)
  .map(item=>'<option value="'+item.id+'">'+safe(item.name)+'</option>').join('');
 const list=rows.map(tx=>{
  const description=tx.account+' · '+tx.authorised+' Nov · '+(isPosted(tx,day)?'Posted':'Pending');
  const moving=tx.id===editingId;
  const move=moving?
   '<form class="fd-move-form" id="fd-move-form" data-transaction="'+tx.id+'"><label for="fd-move-bucket">Move '+safe(tx.merchant)+' · '+money(tx.amount)+' to</label>'+
   '<div class="fd-row"><select id="fd-move-bucket" required><option value="">Choose a bucket</option>'+destinationOptions+'</select>'+
   '<button class="fd-button primary" type="submit">Move transaction</button><button class="fd-button quiet" type="button" data-action="cancel-move">Cancel</button></div></form>':'';
  return '<li><div class="fd-list-row"><div><p class="fd-list-title">'+safe(tx.merchant)+'</p><p class="fd-list-description">'+description+'</p></div>'+
   '<div class="fd-row"><strong>'+money(tx.amount)+'</strong><button class="fd-button quiet" type="button" data-move="'+tx.id+'" aria-expanded="'+moving+
   '" aria-label="Move '+safe(tx.merchant)+' '+money(tx.amount)+' from '+tx.authorised+' Nov">Move</button></div></div>'+move+'</li>';
 }).join('');
 return '<div class="fd-transaction-heading"><h3>Transactions</h3></div><ul class="fd-transaction-list">'+list+'</ul>';
}
function chat(id,question='summary',utterance=''){
 const bucket=getBucket(id);
 if(!bucket)return;
 selected=id;
 focusedRow=id;
 panelType='chat';
 if(question==='savings'){savingsDetail();return;}
 drawBucketDetail(bucket,question);
 if(utterance){
  const totals=amounts(bucket);
  if(question==='transactions')assistantReply('Showing '+bucket.name.toLowerCase()+' transactions through '+day+' Nov.');
  else if(question==='unknown')assistantReply('Try “where did I spend?” or “set this to £200”.');
  else if(question!=='change')assistantReply(money(Math.abs(totals.left))+(totals.left<0?' over budget.':' left.'));
 }
 persist();
}
function budgetHistory(bucket){
 let last=bucket.budget;
 const rows=planRevisions.filter(revision=>revision.asOf<=day).slice().sort((a,b)=>a.asOf-b.asOf).flatMap(revision=>{
  const amount=revision.amounts[bucket.id]??bucket.budget;
  if(last===amount)return [];
  last=amount;
  return [ledgerRow(revision.asOf+' Nov',money(amount))];
 });
 return '<details class="fd-history"><summary>Budget history</summary><div class="fd-ledger">'+
  ledgerRow('Original November limit',money(bucket.budget))+rows.join('')+'</div></details>';
}
function drawBucketDetail(bucket,question='summary',editingId='',notice=''){
 const {spent,pending,left}=amounts(bucket);
 const used=money(spent+pending)+' used of '+money(budgetFor(bucket));
 const balance=money(Math.abs(left))+(left<0?' over budget':' left');
 const earlier=day===24?14:day===14?8:day===8?1:null;
 const previous=earlier?amounts(bucket,earlier).left:0;
 const comparison=question==='change'?(earlier?
  '<p class="fd-small fd-muted">'+earlier+' Nov: '+money(Math.abs(previous))+(previous<0?' over budget':' left')+'</p>':
  '<p class="fd-small fd-muted">First snapshot.</p>'):'';
 panel(bucket.name,'Through '+day+' Nov',
  '<p class="fd-answer"><strong>'+balance+'</strong> · '+used+'</p>'+comparison+
  '<div class="fd-row"><button class="fd-button quiet" data-question="savings">Adjust this bucket</button>'+
  '<button class="fd-button quiet" data-question="change">Since last snapshot</button></div>'+
  '<p class="fd-message" id="fd-move-status" role="status">'+safe(notice)+'</p>'+budgetHistory(bucket)+renderTransactionList(bucket,editingId));
}
function openMove(id){
 const bucket=getBucket(selected);
 if(!bucket||!bucketTransactions(bucket.id,day).some(tx=>tx.id===id))return;
 const wasOpen=$('#fd-move-form')?.dataset.transaction===id;
 drawBucketDetail(bucket,'summary',wasOpen?'':id);
 if(wasOpen)$('[data-move="'+id+'"]')?.focus?.();
 else $('#fd-move-bucket')?.focus?.();
}
function cancelMove(){
 const id=$('#fd-move-form')?.dataset.transaction;
 const bucket=getBucket(selected);
 if(!bucket)return;
 drawBucketDetail(bucket);
 if(id)$('[data-move="'+id+'"]')?.focus?.();
}
function reassignTransaction(transaction,target){
 const source=getBucket(transactionBucket(transaction));
 if(!source||!target||target.newBucket||source.id===target.id)return null;
 if(target.id===transaction.bucket)delete transactionBuckets[transaction.id];
 else transactionBuckets[transaction.id]=target.id;
 renderBuckets();
 renderComparison();
 return {source,target,amount:transaction.amount};
}
function moveSummary(move){
 const status=bucket=>{
  const left=amounts(bucket).left;
  return bucket.name+' has '+money(Math.abs(left))+(left<0?' over budget':' left');
 };
 return 'Moved '+money(move.amount)+' from '+move.source.name+' to '+move.target.name+'. '+status(move.source)+'. '+status(move.target)+
  '. Total spending is still '+money(savedSnapshot(day).spending)+'.';
}
async function saveBucketMove(form){
 const source=getBucket(selected);
 const target=getBucket($('#fd-move-bucket').value);
 const transaction=source&&bucketTransactions(source.id,day).find(tx=>tx.id===form.dataset.transaction);
 if(!transaction)return;
 const move=reassignTransaction(transaction,target);
 if(!move)return;
 const notice=moveSummary(move);
 drawBucketDetail(source,'summary','',notice);
 $('#fd-move-status').scrollIntoView?.({block:'nearest'});
 const status=$('#fd-move-status');
 const saved=await persist();
 if(!saved&&status?.isConnected)status.textContent=notice+' Saved for this session.';
}
function restoreTransactionBuckets(saved){
 if(!saved||typeof saved!=='object')return;
 const clean={};
 for(const tx of transactions){
  const destination=getBucket(saved[tx.id]);
  if(destination&&!destination.newBucket&&destination.id!==tx.bucket)clean[tx.id]=destination.id;
 }
 transactionBuckets=clean;
}
function monthSummary(){
 const {spent,pending}=transactionTotals(transactions.filter(tx=>tx.authorised<=day),day);
 const budget=buckets.filter(bucket=>!bucket.newBucket).reduce((sum,bucket)=>sum+budgetFor(bucket),0);
 const used=spent+pending, remaining=round(budget-used);
 const {savings,baseline}=outlook(),review=reviewCount();
 return 'As of '+day+' November, you’ve used '+money(used)+' of '+money(budget)+
  (pending?', including '+money(pending)+' pending':'')+'. '+money(Math.abs(remaining))+
  (remaining<0?' over your spending limits.':' left across the buckets.')+
  ' Projected month-end savings are '+money(savings)+'. '+planGap(savings,baseline,'your starting plan')+'.'+
  (review?' '+review+' '+(review===1?'item needs':'items need')+' review.':'');
}
function moveCommand(text){
 if(!/^(?:please\s+)?(?:move|reclassify)\b/i.test(text.trim()))return false;
 const match=text.trim().match(/^(?:please\s+)?(?:move|reclassify)\s+(.+?)\s+to\s+(.+?)[.!]?$/i);
 if(!match){assistantReply('Use the transaction name and destination bucket, for example “Move the £44 Tesco purchase on 12 November to Eating out.”');return true;}
 const [description,destination]=match.slice(1).map(value=>value.toLowerCase());
 const target=buckets.find(bucket=>!bucket.newBucket&&destination===bucket.name.toLowerCase());
 if(!target){assistantReply('Which bucket should this go to? Use its name as shown in Snapshot.');return true;}
 const amount=description.match(/£\s*(\d[\d,]*(?:\.\d{1,2})?)/);
 const date=description.match(/\b(\d{1,2})\s+nov(?:ember)?\b/);
 const merchant=description.replace(/£\s*\d[\d,]*(?:\.\d{1,2})?/g,'')
  .replace(/\b\d{1,2}\s+nov(?:ember)?\b/g,'').replace(/\b(?:the|from|on|purchase|transaction|charge|payment)\b/g,' ')
  .replace(/\s+/g,' ').trim();
 const contextual=panelType==='chat'?selected:null;
 const candidates=transactions.filter(tx=>tx.authorised<=day&&(!contextual||transactionBucket(tx)===contextual)&&
  (!amount||tx.amount===Number(amount[1].replaceAll(',','')))&&(!date||tx.authorised===Number(date[1]))&&
  (!merchant||tx.merchant.toLowerCase().includes(merchant)));
 if(candidates.length!==1){
  if(candidates.length>1){
   const options=candidates.slice(0,4).map(tx=>tx.merchant+' '+money(tx.amount)+' on '+tx.authorised+' Nov');
   assistantReply('I found '+candidates.length+' matches, including '+options.join(', ')+'. Repeat the request with the amount and date.');
  }else assistantReply('I couldn’t identify that transaction in this view. Check the merchant, amount and date.');
  return true;
 }
 const move=reassignTransaction(candidates[0],target);
 if(!move){assistantReply('That transaction is already in '+target.name+'.');return true;}
 if(contextual)drawBucketDetail(move.source);
 assistantReply(moveSummary(move));
 persist();
 return true;
}
function goalContributionCommand(text){
 const pattern=new RegExp('^plan\\s+£?\\s*(\\d[\\d,]*(?:\\.\\d{1,2})?)\\s+(?:for|towards?)\\s+(.+?)\\s+(?:(?:this|in|for)\\s+)?('+goalMonths.join('|')+')(?:\\s+(\\d{4}))?[.!?]?$', 'i');
 const match=text.trim().match(pattern);
 if(!match)return false;
 const name=match[2].replace(/^(the|my)\s+/i,'').toLowerCase();
 const row=userTemplate.find(item=>item.name.toLowerCase()===name),goal=goalFor(row);
 if(!goal){assistantReply('Which savings goal should I update? Use the name shown in Buckets.');return true;}
 const amount=Number(match[1].replaceAll(',',''));
 if(!Number.isFinite(amount)||amount<0||amount>100000){assistantReply('Choose a contribution between £0 and £100,000.');return true;}
 const month=String(goalMonths.findIndex(value=>value.toLowerCase()===match[3].toLowerCase())+1).padStart(2,'0');
 const period=(match[4]??'2026')+'-'+month;
 commitGoalMonth(row,goal,period,amount).then(result=>{
  if(result)assistantReply(row.name+' · '+result.notice+(result.stored?'':' Saved for this session.'));
 });
 return true;
}
function globalAnswer(text){
 conversation.push({role:'You',text,day});renderConversation();
 if(goalContributionCommand(text))return;
 if(/summari[sz]e.*month|how am i doing|how is my month|where do i stand/i.test(text)){assistantReply(monthSummary());return;}
 const lower=text.toLowerCase();
 const goal=Object.values(savingsSources).find(bucket=>lower.includes(bucket.name.toLowerCase()))??
  (panelType==='goal'?findSavingsBucket(selected):null);
 if(goal&&/progress|doing|saved|how much|target|balance|held|where|interest/.test(lower)){
  const holding=reconcileSavings(goal),target=savingsTarget(goal.id);
  if(/this month/.test(lower)&&/add|deposit|interest/.test(lower)){
   const posted=holding.activity.filter(entry=>entry.status!=='pending'&&entry.date.slice(0,7)===holding.asOf.slice(0,7));
   const added=round(posted.filter(entry=>entry.type==='transfer'&&entry.amount>0).reduce((sum,entry)=>sum+entry.amount,0));
   const interest=round(posted.filter(entry=>entry.type==='interest').reduce((sum,entry)=>sum+entry.amount,0));
   assistantReply(goal.name+' through '+prettyDate(holding.asOf)+': '+money(added)+' transferred in and '+money(interest)+' in posted interest.');
   return;
  }
  const progress=money(holding.balance)+(target?' of '+money(target.amount)+' saved':'');
  const interest=holding.interest&&!holding.difference?' Includes '+money(holding.interest)+' posted interest.':'';
  assistantReply(goal.name+' · '+holding.bank+': '+progress+'.'+interest);
  return;
 }
 if(moveCommand(text))return;
 if(templateCommand(text))return;
 if(applyCalculationCommand(text))return;
 const low=text.toLowerCase();
 if(/income|salary|bring in|brought in|partner|contribution/.test(low)){incomeDetail();assistantReply('Personal income '+money(outlook().personalIncome)+'.');return;}
 if(/saving|forecast|project|overspend|calculat|monthly plan/.test(low)){savingsDetail();assistantReply('Projected savings '+money(outlook(day,plannerAmounts()).savings)+'. What would you like to change?');return;}
 const b=buckets.find(b=>!b.newBucket&&(low.includes(b.name.toLowerCase())||(b.id==='g'&&/grocer/.test(low))||(b.id==='d'&&/dining|eating/.test(low))));
 const target=b?.id||(panelType==='chat'?selected:null);
 if(target){chat(target,/change|compare|since/.test(low)?'change':/where|transaction|breakdown/.test(low)?'transactions':/left|remaining|spent|budget|looking/.test(low)?'summary':'unknown',text);return;}
 assistantReply('Try “open my monthly plan” or “set groceries to £200”.');
}

function savedSnapshot(date){
 const spending=Object.values(figures[date]).reduce((sum,pair)=>sum+pair[0]+pair[1],0);
 return {income:date===1?0:4700,spending,savings:4700-2300-500-Object.values(outlooks[date]).reduce((a,b)=>a+b,0)};
}
function savingsChartConfig(){
 return {id:'fd-savings-trail',title:'Month-end savings estimate (£)',showHeader:false,height:120,
  spec:{type:'sparkline',x:'day',y:'estimate',showLegend:false,startAtZero:false,valueFormat:{style:'currency',currency:'GBP',maximumFractionDigits:0}},
  rows:[1,8,14,24].filter(d=>d<=day).map(d=>({day:d,estimate:d===day?outlook().savings:savedSnapshot(d).savings}))};
}
function drawSavingsTrail(){
 const plot=$('#fd-savings-plot'),rows=savingsChartConfig().rows;
 const width=Math.max(220,plot.clientWidth||320),height=120,pad=12;
 const values=rows.map(r=>r.estimate),min=Math.min(...values),max=Math.max(...values);
 const spread=max-min||Math.max(1,Math.abs(max)*.1);
 const first=rows[0].day,last=rows[rows.length-1].day;
 const points=rows.map(r=>({x:pad+(r.day-first)/(last-first||1)*(width-pad*2),y:height-24-(r.estimate-min+spread*.15)/(spread*1.3)*(height-48)}));
 plot.setAttribute('aria-label',rows.map(r=>r.day+' November: '+money(r.estimate)+' projected savings').join('; '));
 plot.innerHTML='<svg width="100%" height="120" viewBox="0 0 '+width+' '+height+'" aria-hidden="true"><polyline points="'+points.map(p=>p.x+','+p.y).join(' ')+'" fill="none" stroke="var(--blue)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>'+points.map((p,i)=>'<circle cx="'+p.x+'" cy="'+p.y+'" r="3.5" fill="var(--blue)" data-tooltip="'+rows[i].day+' Nov: '+money(rows[i].estimate)+'"/>').join('')+'</svg>';
}
function renderSavingsTrail(){
 drawSavingsTrail();
 $('#fd-trail-dates').textContent=day===1?'1 Nov':'1–'+day+' Nov';
 $('#fd-income-source').innerHTML='DELOITTE LLP<small>HSBC · '+(day===1?'Expected':outlook().extra?'Salary + other income':'Salary')+'</small>';
}
function matchedMonthRows(){
 return buckets.filter(bucket=>!bucket.newBucket).map(bucket=>({
  name:bucket.name,october:octoberPosted[day][bucket.id],november:amounts(bucket).spent
 }));
}
function renderMonthChanges(){
 const biggest=matchedMonthRows().map(item=>({...item,difference:item.november-item.october}))
  .filter(item=>item.difference).sort((a,b)=>Math.abs(b.difference)-Math.abs(a.difference)).slice(0,2);
 $('#fd-month-changes').hidden=!biggest.length;
 $('#fd-month-deltas').innerHTML=biggest.map(item=>'<li>'+safe(item.name)+' · '+money(Math.abs(item.difference))+
  (item.difference>0?' more':' less')+' than 1–'+day+' Oct</li>').join('');
}
function renderComparison(){
 const monthly=comparisonMode==='months';
 $('#fd-compare-pickers').hidden=monthly;
 $$('[data-compare-mode]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.compareMode===comparisonMode)));
 const from=Number($('#fd-compare-from').value)||8,to=Number($('#fd-compare-to').value)||14;
 $('#fd-comparison-note').textContent=monthly?'Posted spending only. Uses your current bucket assignments.':
  'As recorded on each date, before later bucket moves.';
 if(!monthly&&from===to){$('#fd-comparison').innerHTML='<p class="fd-message">Choose two different snapshots.</p>';return;}
 const a=savedSnapshot(from),b=savedSnapshot(to);
 const row=(label,x,y)=>'<tr><th scope="row">'+safe(label)+'</th><td>'+money(x)+'</td><td>'+money(y)+'</td><td>'+
  (y===x?'—':(y>x?'+':'−')+money(Math.abs(round(y-x))))+'</td></tr>';
 const columns=monthly?['1–'+day+' Oct','1–'+day+' Nov']:[from+' Nov',to+' Nov'];
 let rows;
 if(monthly){
  const items=matchedMonthRows();
  rows=row('Total posted',items.reduce((sum,item)=>sum+item.october,0),items.reduce((sum,item)=>sum+item.november,0))+
   items.map(item=>row(item.name,item.october,item.november)).join('');
 }else{
  rows=row('Income received',a.income,b.income)+row('Bucket spending',a.spending,b.spending)+row('Projected savings',a.savings,b.savings)+
   '<tr class="fd-compare-section"><td colspan="4">Spending by category · includes pending</td></tr>'+
   buckets.filter(bucket=>!bucket.newBucket).map(bucket=>row(bucket.name,
    figures[from][bucket.id][0]+figures[from][bucket.id][1],figures[to][bucket.id][0]+figures[to][bucket.id][1])).join('');
 }
 $('#fd-comparison').innerHTML='<table class="fd-compare-table"><thead><tr><th scope="col">Measure</th><th scope="col">'+columns[0]+
  '</th><th scope="col">'+columns[1]+'</th><th scope="col">Change</th></tr></thead><tbody>'+rows+'</tbody></table>';
}
function openComparison(mode){
 comparisonMode=mode;
 $('#fd-compare-from').value=String(day===24?14:day===14?8:1);
 $('#fd-compare-to').value=String(day===1?8:day);
 navigate('comparison');
 $('#fd-compare-back').textContent='← Back to '+day+' Nov snapshot';
 $('#fd-compare-back').focus?.();
}
function focusAssistant(){
 $('.fd-main').classList.toggle('fd-ask-open',true);
 $('#fd-command').focus?.();
 $('#fd-command').scrollIntoView?.({block:'nearest'});
}
function newTemplateRow(name,kind,amount,style={},source=''){
 return {id:'row'+(++templateSequence),name,kind,amount,colour:style.colour??'sky',
  graphic:style.graphic??(kind==='destination'?'sprout':kind==='income'?'landmark':'sparkles'),
  shape:style.shape??'jar',rule:style.rule??'',source};
}
function defaultTemplate(){
 return [
  newTemplateRow('Take-home pay','income',usualDemo.income??4700,{},'income'),
  newTemplateRow('Household bills','expense',usualDemo.bills??2300,{graphic:'house'},'bills'),
  ...buckets.map(bucket=>newTemplateRow(bucket.name,'expense',usualDemo[bucket.id]??bucket.next,bucket,bucket.id)),
  newTemplateRow('Older card balance','expense',500,{colour:'gold',graphic:'credit-card'},'debt'),
  newTemplateRow('House deposit','destination',usualDemo.deposit??400,{colour:'sage'},'deposit'),
  newTemplateRow('ISA contribution','destination',usualDemo.isa??250,{colour:'lilac'},'isa'),
  watchBucket(),rainyDayBucket()
 ].slice(0,20);
}
function watchBucket(){
 return newTemplateRow('Watch fund','destination',500,{colour:'apricot',graphic:'sparkles'},'watch');
}
function rainyDayBucket(){
 return newTemplateRow('Rainy day','destination',0,{colour:'sage',graphic:'sprout'},'rainy');
}
function goalFor(row){
 if(!row||row.kind!=='destination')return null;
 const saved=goalTargets[row.id];
 if(saved)return saved.target||Object.keys(saved.monthly).length||row.source==='watch'?saved:null;
 if(row.source!=='watch')return null;
 return {source:'watch',target:{amount:6000,date:''},monthly:{}};
}
function findSavingsBucket(id){return Object.hasOwn(savingsSources,id)?savingsSources[id]:null;}
function savingsTarget(id){
 return Object.hasOwn(savingsTargets,id)?savingsTargets[id]:id==='watch'?{amount:6000,date:''}:null;
}
function reconcileSavings(source){
 if(!source)return null;
 const activity=[...new Map(source.entries.filter(entry=>entry.date<=source.asOf).map(entry=>[entry.id,entry])).values()];
 const posted=activity.filter(entry=>entry.status!=='pending');
 const inPence=amount=>Math.round(amount*100);
 const expected=inPence(source.opening)+posted.reduce((sum,entry)=>sum+inPence(entry.amount),0);
 const interest=posted.filter(entry=>entry.type==='interest').reduce((sum,entry)=>sum+inPence(entry.amount),0)/100;
 return {...source,activity,interest,difference:(inPence(source.balance)-expected)/100};
}
function goalMonthAmount(row,goal,period){return goal.monthly[period]??row.amount;}
function saveGoalMonth(row,goal,period,amount){
 if(!goal||!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)||!Number.isFinite(amount)||amount<0||amount>100000)return false;
 const monthly={...goal.monthly};
 if(amount===row.amount)delete monthly[period];
 else monthly[period]=round(amount);
 goalTargets[row.id]={...goal,monthly};
 return true;
}
const prettyDate=date=>new Date(date+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
const prettyMonth=period=>goalMonths[Number(period.slice(5,7))-1]+' '+period.slice(0,4);
function planGap(balance,planned,label='your plan'){
 const difference=round(balance-planned);
 if(!difference)return 'Matches '+label;
 return money(Math.abs(difference))+(difference<0?' below ':' above ')+label;
}
function goalContributionForm(row,goal,period,notice=''){
 return '<form class="fd-goal-contribution" id="fd-goal-contribution-form" data-goal-id="'+row.id+'" data-period="'+period+'">'+
  '<label for="fd-goal-monthly-amount">Planned contribution for '+prettyMonth(period)+' (£)</label>'+
  '<div class="fd-fields"><input id="fd-goal-monthly-amount" type="number" min="0" max="100000" step="0.01" required value="'+
  goalMonthAmount(row,goal,period)+'"></div><button class="fd-button primary" type="submit">Save contribution</button>'+
  '<p class="fd-message" id="fd-goal-allocation-status" role="status">'+safe(notice)+'</p></form>';
}
async function commitGoalMonth(row,goal,period,amount){
 if(!saveGoalMonth(row,goal,period,amount))return false;
 renderPlans();
 renderTemplateMonth();
 const notice=prettyMonth(period)+' planned contribution set to '+money(amount)+'.';
 if(panelType==='goal-allocation'&&selected===row.id&&$('#fd-goal-contribution-form')?.dataset.period===period){
  $('#fd-goal-monthly-amount').value=String(amount);
  $('#fd-goal-allocation-status').textContent=notice;
 }
 const stored=await persist();
 return {notice,stored};
}
async function saveGoalContribution(form){
 const row=userTemplate.find(item=>item.id===form.dataset.goalId),goal=goalFor(row);
 if(!goal)return;
 const result=await commitGoalMonth(row,goal,form.dataset.period,round(Number($('#fd-goal-monthly-amount').value)));
 if(result&&!result.stored&&form.isConnected)$('#fd-goal-allocation-status').textContent=result.notice+' Saved for this session.';
}
function savingsAmount(holding,target){
 const remaining=target?round(Math.max(0,target.amount-holding.balance)):null;
 return '<div class="fd-goal-summary"><strong class="fd-goal-amount">'+money(holding.balance)+'</strong>'+
  (target?' <span>of '+money(target.amount)+'</span>':'')+
  (target?'<div class="fd-goal-track" id="fd-goal-track" role="img" aria-label="'+money(holding.balance)+' of '+money(target.amount)+' saved">'+
   '<div class="fd-goal-fill" style="width:'+Math.min(100,holding.balance/target.amount*100)+'%"></div></div>'+
   '<p>'+(remaining?money(remaining)+' to go':'Goal reached')+(target.date?' · Target '+prettyDate(target.date):'')+'</p>':'')+
  '<p class="fd-savings-source">'+icon('landmark')+' <strong>'+safe(holding.bank)+'</strong></p>'+
  '<p class="fd-caption">Bank balance as of '+prettyDate(holding.asOf)+'</p>'+
  (holding.interest&&!holding.difference?'<p class="fd-caption">Includes '+money(holding.interest)+' posted interest</p>':'')+'</div>';
}
function savingsActivity(holding){
 if(!holding)return '';
 const rows=holding.activity.slice().reverse().map(entry=>{
  const title=entry.type==='interest'?'Interest credited':entry.amount<0?'Withdrawal':'Transfer in';
  const status=entry.status==='pending'?'Pending':'Posted';
  return ledgerRow(title,(entry.amount>=0?'+':'')+money(entry.amount),prettyDate(entry.date)+' · '+status);
 }).join('');
 const check=holding.difference?
  money(Math.abs(holding.difference))+' difference between bank balance and recorded activity · needs review':
  'Bank balance matches recorded activity.';
 return '<details class="fd-history"><summary>Account activity · '+holding.activity.length+'</summary>'+
  '<div class="fd-ledger">'+ledgerRow('Opening balance',money(holding.opening))+rows+'</div>'+
  '<p class="fd-small fd-muted" id="fd-savings-reconciliation">'+check+'</p></details>';
}
function savingsSettings(bucket){
 const target=savingsTarget(bucket.id);
 return '<form class="fd-goal-form" id="fd-goal-form" data-goal-id="'+bucket.id+'"><div class="fd-fields">'+
  '<div><label for="fd-goal-target">Goal amount (£), optional</label><input id="fd-goal-target" type="number" min="1" max="1000000" step="0.01" value="'+(target?.amount??'')+'"></div>'+
  '<div><label for="fd-goal-date">Target date, optional</label><input id="fd-goal-date" type="date" value="'+(target?.date??'')+'"></div></div>'+
  '<div class="fd-row"><button class="fd-button primary" type="submit">Save target</button>'+
  '<button type="button" class="fd-button quiet" data-open-goal="'+bucket.id+'">Cancel</button></div></form>';
}
function goalDetail(id,editing=false,notice=''){
 const bucket=findSavingsBucket(id);
 if(!bucket)return;
 const target=savingsTarget(id),holding=reconcileSavings(bucket);
 const opener=$('#fd-panel').contains(document.activeElement)?snapshotReturnTarget:document.activeElement;
 selected=id;
 panelType='goal';
 const actions='<div class="fd-row fd-goal-actions"><button class="fd-button" data-set-goal="'+id+'">'+
  (target?'Edit target':'Set a target')+'</button></div>';
 panel(bucket.name,'Savings bucket',
  '<p class="fd-message" id="fd-goal-status" role="status">'+safe(notice)+'</p>'+
  savingsAmount(holding,target)+(editing?savingsSettings(bucket):actions+savingsActivity(holding)));
 $('.fd-main').classList.toggle('fd-bucket-editor',true);
 snapshotReturnTarget=opener;
 $('#fd-command').placeholder='Ask about '+bucket.name+'…';
 if(editing)$('#fd-goal-target').focus?.();
 else if(document.activeElement!==$('#fd-command'))$('[data-set-goal="'+id+'"]')?.focus?.();
}
async function saveGoal(form){
 const bucket=findSavingsBucket(form.dataset.goalId);
 if(!bucket)return;
 const amount=$('#fd-goal-target').value;
 savingsTargets[bucket.id]=amount?{amount:round(Number(amount)),date:$('#fd-goal-date').value}:null;
 goalDetail(bucket.id,false,'Target saved.');
 const saved=await persist();
 if(!saved&&panelType==='goal'&&selected===bucket.id)$('#fd-goal-status').textContent='Target saved for this session.';
}
function cleanTarget(target){
 if(!target||!Number.isFinite(target.amount)||target.amount<=0||target.amount>1000000)return null;
 const validDate=typeof target.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(target.date)&&Number.isFinite(Date.parse(target.date));
 return {amount:round(target.amount),date:validDate?target.date:''};
}
function restoreSavingsTargets(saved,legacy){
 const targets={};
 if(saved&&typeof saved==='object'){
  for(const id of Object.keys(savingsSources)){
   if(Object.hasOwn(saved,id))targets[id]=cleanTarget(saved[id]);
  }
 }else{
  for(const row of userTemplate??[]){
   const old=legacy?.[row.id];
   if(row.kind==='destination'&&findSavingsBucket(row.source)&&old&&old.source===row.source)
    targets[row.source]=cleanTarget(old.target);
  }
 }
 savingsTargets=targets;
}
function restoreGoals(saved){
 if(!saved||typeof saved!=='object')return;
 const clean={};
 for(const row of userTemplate??[]){
  if(row.kind!=='destination')continue;
  const item=saved[row.id];
  if(!item)continue;
  const target=cleanTarget(item.target);
  const monthly={};
  for(const [period,value] of Object.entries(item.monthly??{})){
   if(/^\d{4}-(0[1-9]|1[0-2])$/.test(period)&&Number.isFinite(value)&&value>=0&&value<=100000)monthly[period]=round(value);
  }
  clean[row.id]={target,monthly};
 }
 goalTargets=clean;
 if(templateMonth){
  for(const row of userTemplate??[]){
   const goal=goalFor(row),amount=templateMonth.overrides[row.id];
   if(!goal||amount===undefined)continue;
   if(goal.monthly['2026-12']===undefined)saveGoalMonth(row,goal,'2026-12',amount);
   delete templateMonth.overrides[row.id];
  }
 }
}
function linkedGoalAllocation(row,period){
 const goal=goalFor(row);
 if(!goal)return null;
 return {goalId:row.id,period,value:goalMonthAmount(row,goal,period),locked:true,usual:row.amount};
}
function goalAllocationItems(){
 const period='2026-11';
 return userTemplate.filter(row=>goalFor(row)).map(row=>({
  key:'goal-'+row.id,name:row.name,kind:'destination',used:0,colour:row.colour,
  graphic:row.graphic==='none'?'sprout':row.graphic,...linkedGoalAllocation(row,period)
 }));
}
function openLinkedGoal(id,period){
 const row=userTemplate.find(item=>item.id===id),goal=goalFor(row);
 if(!goal)return;
 navigate('plans');
 selected=id;
 panelType='goal-allocation';
 panel(row.name,prettyMonth(period)+' allocation',goalContributionForm(row,goal,period));
 $('.fd-main').classList.toggle('fd-bucket-editor',true);
 $('#fd-goal-monthly-amount')?.focus?.();
}
function usualTemplateRow(key){
 const aliases={income:['Take-home pay','DELOITTE LLP'],bills:['Household bills','Home & family'],deposit:['House deposit','Savings pot'],isa:['ISA contribution']};
 const names=aliases[key]??[getBucket(key)?.name];
 return userTemplate.find(row=>row.source===key)??userTemplate.find(row=>!row.source&&names.includes(row.name));
}
function templateTotal(rows,overrides={}){return round(rows.reduce((sum,r)=>sum+(r.kind==='income'?1:r.kind==='expense'?-1:0)*(overrides[r.id]??r.amount),0));}
function openDecember(){
 if(!templateMonth)templateMonth={rows:userTemplate.map(row=>({...row})),overrides:{}};
 navigate('template-month');
}
function templateCommand(text){
 const low=text.toLowerCase();
 if(screen==='plans'){
  assistantReply('Tap a bucket to edit its usual amount, or choose New bucket to add one.');
  return true;
 }
 if(screen!=='template-month'||!templateMonth)return false;
 if(/^undo\b/.test(low)){undoAllocation('dec');return true;}
 if(!/\d/.test(low)&&/saving|calculat|how much/.test(low)){assistantReply('December savings: '+money(templateTotal(templateMonth.rows,templateMonth.overrides))+'.');return true;}
 const named=templateMonth.rows.filter(r=>low.includes(r.name.toLowerCase()));
 const r=named.length===1?named[0]:/\b(?:make|set|change)\s+(?:it|that|this)\b/.test(low)||/^£?\d+(?:\.\d+)?$/.test(low)?templateMonth.rows.find(r=>r.id===templateFocus):null;
 if(named.length>1){assistantReply('Change one category at a time in this preview.');return true;}
 const number=low.match(/\bto\s*£?\s*(\d[\d,]*(?:\.\d+)?)/)||low.match(/£?(-?\d[\d,]*(?:\.\d+)?)/);
 if(!r||!number){assistantReply('Tap an allocation, or name it with its new amount.');return true;}
 const amount=Number(number[1].replaceAll(',',''));
 if(!Number.isFinite(amount)||amount<0||amount>100000){assistantReply('Use an amount between £0 and £100,000.');return true;}
 templateFocus=r.id;
 const goalRow=userTemplate.find(item=>item.id===r.id),goal=goalFor(goalRow);
 if(goal&&!/usual|every month|template|recurring/.test(low)){
  commitGoalMonth(goalRow,goal,'2026-12',amount).then(result=>assistantReply(result?
   goalRow.name+' · '+result.notice+(result.stored?'':' Saved for this session.'):'December is outside the goal plan.'));
  return true;
 }
 if(/usual|every month|template|recurring/.test(low)){
  const target=goalRow;if(!target){assistantReply('That row is no longer in your usual template.');return true;}
  target.amount=round(amount);renderTemplateMonth();assistantReply('Usual '+r.name+': '+money(amount)+'. December stays unchanged.');
 }else{
  templateUndo.push({...templateMonth.overrides});templateMonth.overrides[r.id]=round(amount);renderTemplateMonth();assistantReply(r.name+': '+money(amount)+'. December savings: '+money(templateTotal(templateMonth.rows,templateMonth.overrides))+'.');
 }
 persist();return true;
}
function restoreTemplate(saved){
 const validRows=rows=>Array.isArray(rows)&&rows.length>0&&rows.length<=20&&rows.every(r=>r&&/^row\d+$/.test(r.id)&&typeof r.name==='string'&&r.name.trim()&&r.name.length<=40&&['income','expense','destination'].includes(r.kind)&&Number.isFinite(r.amount)&&r.amount>=0&&r.amount<=100000)&&new Set(rows.map(r=>r.id)).size===rows.length;
 const normalize=row=>({...row,
  colour:appearanceColours.includes(row.colour)?row.colour:'sky',
  shape:Object.hasOwn(appearanceShapes,row.shape)?row.shape:'jar',
  graphic:appearanceGraphics.some(([key])=>key===row.graphic)?row.graphic:row.kind==='destination'?'sprout':row.kind==='income'?'landmark':'sparkles',
  rule:typeof row.rule==='string'?row.rule.slice(0,110):'',
  source:typeof row.source==='string'?row.source.slice(0,20):''});
 if(validRows(saved?.userTemplate))userTemplate=saved.userTemplate.map(normalize);
 if(validRows(saved?.templateMonth?.rows)){
  templateMonth={rows:saved.templateMonth.rows.map(normalize),overrides:{}};
  for(const r of templateMonth.rows){const v=saved.templateMonth.overrides?.[r.id];if(Number.isFinite(v)&&v>=0&&v<=100000)templateMonth.overrides[r.id]=v;}
 }
 for(const r of [...(userTemplate||[]),...(templateMonth?.rows||[])])templateSequence=Math.max(templateSequence,Number(r.id.slice(3)));
}

function allocationModel(scope){
 if(scope==='dec'){
  const {rows,overrides}=templateMonth;
  const items=rows.map(r=>{
   const usual=userTemplate.find(row=>row.id===r.id);
   return {key:r.id,name:r.name,kind:r.kind,value:overrides[r.id]??r.amount,usual:usual?.amount??r.amount,
    used:0,colour:r.colour,graphic:r.graphic==='none'?'circle-dollar-sign':r.graphic,
    ...(r.kind==='destination'?linkedGoalAllocation(usual,'2026-12'):null)};
  });
  const income=round(items.filter(r=>r.kind==='income').reduce((s,r)=>s+r.value,0)),costs=round(items.filter(r=>r.kind==='expense').reduce((s,r)=>s+r.value,0));
  return {month:'December',items,income,costs,savings:round(income-costs),baseline:templateTotal(rows),focus:templateFocus};
 }
 const plan=plannerAmounts(),c=calculation(day,plan),a=outlook(day,plan);
 const items=[{key:'income',name:'DELOITTE LLP',kind:'income',value:c.income,used:0,colour:'sky',graphic:'landmark',locked:true},
 {key:'bills',name:'Your bills',kind:'expense',value:c.bills,usual:usualTemplateRow('bills')?.amount??2300,used:billsPaid[day],colour:'sky',graphic:'house'},
 ...buckets.filter(b=>!b.newBucket).map(b=>({key:b.id,name:b.name,kind:'expense',value:c[b.id],usual:usualTemplateRow(b.id)?.amount??b.budget,used:amounts(b).spent+amounts(b).pending,colour:b.colour,graphic:b.graphic==='none'?'circle-dollar-sign':b.graphic})),
 {key:'debt',name:'Older card balance',kind:'expense',value:c.debt,usual:500,used:500,colour:'gold',graphic:'credit-card',locked:true},
 ...[
  {key:'deposit',name:'House deposit',kind:'destination',value:c.deposit,usual:usualTemplateRow('deposit')?.amount??400,used:0,colour:'sage',graphic:'sprout'},
  {key:'isa',name:'ISA contribution',kind:'destination',value:c.isa,usual:usualTemplateRow('isa')?.amount??250,used:0,colour:'lilac',graphic:'sprout'}
 ].filter(item=>!goalFor(usualTemplateRow(item.key))),
 ...goalAllocationItems()];
 for(const item of items)if(item.kind==='expense')item.forecast=forecastAmount(item.key,c);
 return {month:'November',items,income:c.income,costs:round(forecastAmount('bills',c)+a.variable+c.debt),savings:a.savings,baseline:a.baseline,focus:focusedRow};
}
function allocationMarkup(scope){
 const m=allocationModel(scope),expenses=m.items.filter(x=>x.kind==='expense');
 const pocket=r=>'<button class="fd-pocket" data-allocation-scope="'+scope+'" data-allocation-key="'+r.key+'" aria-pressed="false" style="--pocket-colour:var(--'+r.colour+')"><span class="fd-pocket-icon">'+icon(r.graphic)+'</span><span class="fd-pocket-name">'+safe(r.name)+'</span><span class="fd-pocket-value"></span><span class="fd-pocket-actual"></span></button>';
 const segment=(key,colour)=>'<button class="fd-allocation-segment" type="button" data-strip-scope="'+scope+'" id="fd-segment-'+scope+'-'+key+'" aria-pressed="false" style="background:var(--'+colour+')"></button>';
 const actions='<div class="fd-plan-actions"><span class="fd-caption" id="fd-november-save-status" role="status"></span><button class="fd-button quiet" data-action="discard-november" hidden>Discard draft</button><button class="fd-button primary" data-action="save-november">Save November plan</button></div>';
 return '<div class="fd-allocation" id="fd-allocation-'+scope+'">'+
 '<div class="fd-allocation-top"><div class="fd-money-in">'+icon('landmark')+'<span><span id="fd-allocation-income-label-'+scope+'"></span><strong id="fd-allocation-income-'+scope+'"></strong></span></div>'+(scope==='nov'?actions:'<span class="fd-month-badge">Changes for '+m.month+'</span>')+'</div>'+
 '<div class="fd-allocation-hero"><div class="fd-adjuster"><h3 id="fd-adjust-name-'+scope+'"></h3><label class="fd-amount-entry"><span>£</span><input id="fd-adjust-number-'+scope+'" data-allocation-number="'+scope+'" type="number" min="0" max="100000" step="0.01" aria-label="Monthly allocation in pounds"></label><input id="fd-adjust-range-'+scope+'" data-allocation-range="'+scope+'" type="range" min="0" max="1000" step="1" aria-label="Adjust monthly allocation"><p class="fd-caption" id="fd-adjust-meta-'+scope+'"></p><button class="fd-button quiet" id="fd-edit-linked-goal-'+scope+'" hidden>Edit contribution</button><button class="fd-button quiet" id="fd-use-usual-'+scope+'" data-usual-scope="'+scope+'">Use as my usual amount</button><p class="fd-allocation-error" id="fd-adjust-error-'+scope+'" role="alert"></p></div>'+
 '<div><div class="fd-savings-orb" role="img" id="fd-savings-orb-'+scope+'"><div class="fd-orb-label"><span id="fd-orb-title-'+scope+'">Projected savings</span><strong id="fd-orb-value-'+scope+'"></strong><span id="fd-orb-share-'+scope+'"></span></div></div><p class="fd-savings-caption fd-muted" id="fd-orb-baseline-'+scope+'"></p></div></div>'+
 '<div class="fd-allocation-strip" id="fd-allocation-strip-'+scope+'" role="group" aria-label="Forecast breakdown">'+expenses.map(r=>segment(r.key,r.colour)).join('')+segment('saved','blue')+'</div><div class="fd-strip-labels"><span id="fd-costs-'+scope+'"></span><span id="fd-kept-'+scope+'"></span></div><p class="fd-strip-detail" id="fd-strip-detail-'+scope+'">Explore the coloured segments</p>'+
 '<div class="fd-row fd-between"><h3>Your allocations</h3><button class="fd-button quiet" data-allocation-undo="'+scope+'">'+icon('undo-2')+'Undo</button></div><div class="fd-pockets">'+expenses.map(pocket).join('')+'</div>'+
 '<details class="fd-pocket-group"><summary>Income & savings destinations</summary><div class="fd-pockets">'+m.items.filter(r=>r.kind!=='expense').map(pocket).join('')+'</div><p class="fd-caption" id="fd-unassigned-'+scope+'"></p></details></div>';
}
function renderAllocation(scope){
 const m=allocationModel(scope);
 let active=m.items.find(r=>r.key===m.focus);
 if(!active){active=m.items.find(r=>r.kind==='expense'&&!r.locked)||m.items[0];if(scope==='dec')templateFocus=active.key;else focusedRow=active.key;}
 $('#fd-allocation-income-label-'+scope).textContent=scope==='dec'?'Planned income':day===1?'Expected income':'What you actually brought in';
 $('#fd-allocation-income-'+scope).textContent=money(m.income);
 $('#fd-adjust-name-'+scope).textContent=active.name;
 const number=$('#fd-adjust-number-'+scope),range=$('#fd-adjust-range-'+scope);
 number.value=String(active.value);number.disabled=!!active.locked;
 const upper=Math.min(100000,Math.ceil(Math.max(1000,active.value,(active.usual??0)*2)/500)*500);
 range.max=String(range.dataset.row===active.key?Math.max(upper,Number(range.max)):upper);
 range.dataset.row=active.key;
 range.step=Number.isInteger(active.value)?'1':'0.01';
 range.value=String(active.value);range.disabled=!!active.locked;
 number.setAttribute('aria-label',active.name+' monthly amount in pounds');range.setAttribute('aria-label','Adjust '+active.name+' for '+m.month);
 $('#fd-adjust-meta-'+scope).textContent=active.key==='income'&&scope==='nov'?(day===1?'Expected from HSBC':'From your HSBC activity'):
  active.goalId?'From your goal plan':active.locked?'Recorded balance':active.used>active.value?money(active.used)+' already used · included in forecast':
  active.used?money(active.used)+' already used · Usual '+money(active.usual):'Usual '+money(active.usual);
 const editGoal=$('#fd-edit-linked-goal-'+scope);
 editGoal.hidden=!active.goalId;
 editGoal.dataset.linkedGoal=active.goalId??'';
 editGoal.dataset.goalPeriod=active.period??'';
 $('#fd-use-usual-'+scope).hidden=!!active.locked;
 $('#fd-adjust-error-'+scope).textContent='';
 renderSavingsCircle(scope,m);
 const denominator=Math.max(m.income,m.costs,1);
 for(const r of m.items){
  const pocket=$('[data-allocation-scope="'+scope+'"][data-allocation-key="'+r.key+'"]');
  pocket.setAttribute('aria-pressed',String(r.key===active.key));pocket.querySelector('.fd-pocket-name').textContent=r.name;pocket.querySelector('.fd-pocket-value').textContent=money(r.value);
  pocket.querySelector('.fd-pocket-actual').textContent=r.goalId?'From your goal plan':r.locked?'Balance to cover':r.kind==='destination'?'Within savings':r.used?money(r.used)+' used':'Tap to adjust';
  if(r.kind==='expense'){
   const amount=r.forecast??r.value;
   const note=amount>r.value?' · '+money(r.value)+' allocation':'';
   renderSegment(scope,r.key,amount,denominator,r.name+' · '+money(amount)+note);
  }
 }
 renderSegment(scope,'saved',Math.max(0,m.savings),denominator,'Projected savings · '+money(Math.max(0,m.savings)));
 showSegment(scope);
 $('#fd-costs-'+scope).textContent=money(m.costs)+' forecast spending';
 $('#fd-kept-'+scope).textContent=money(Math.abs(m.savings))+(m.savings<0?' shortfall':' projected savings');
 const assigned=m.items.filter(r=>r.kind==='destination').reduce((s,r)=>s+r.value,0),unassigned=round(m.savings-assigned);
 $('#fd-unassigned-'+scope).textContent=unassigned>=0?money(unassigned)+' of savings unassigned':money(-unassigned)+' assigned beyond projected savings';
 $('[data-allocation-undo="'+scope+'"]').disabled=scope==='nov'?!undoPlans.length:!templateUndo.length;
 if(scope==='nov')renderNovemberSave();
 icons();
}
function renderSavingsCircle(scope,{income,savings,baseline}){
 const circle=$('#fd-savings-orb-'+scope);
 const value=$('#fd-orb-value-'+scope);
 const shortfall=savings<0;
 const percent=income>0?Math.min(100,Math.max(0,100*savings/income)):0;
 const title=shortfall?'Projected shortfall':'Projected savings';
 const amount=money(Math.abs(savings));
 const incomeLabel=scope==='nov'&&day!==1?'your income':'expected income';
 const share=shortfall?'Spending exceeds income':income>0?Math.round(percent)+'% of '+incomeLabel:'No income in the forecast';
 circle.style.setProperty('--fd-savings-share',percent+'%');
 circle.setAttribute('aria-label',title+' '+amount+' · '+share);
 $('#fd-orb-title-'+scope).textContent=title;
 value.textContent=amount;
 value.style.fontSize=amount.length>9?'17px':'';
 $('#fd-orb-share-'+scope).textContent=share;
 const difference=round(savings-baseline);
 $('#fd-orb-baseline-'+scope).textContent=difference===0?'Same as your starting plan':
  money(Math.abs(difference))+(difference>0?' above':' below')+' your starting plan';
}
function renderSegment(scope,key,amount,denominator,label){
 const segment=$('#fd-segment-'+scope+'-'+key);
 segment.style.width=amount/denominator*100+'%';
 segment.hidden=amount===0;
 segment.dataset.segmentLabel=label;
 segment.setAttribute('aria-label',label);
 if(segment.hidden)segment.setAttribute('aria-pressed','false');
}
function showSegment(scope,segment){
 const selected=segment??$('#fd-allocation-strip-'+scope).querySelector('[aria-pressed="true"]');
 $('#fd-strip-detail-'+scope).textContent=selected?.dataset.segmentLabel||'Explore the coloured segments';
}
function renderNovemberSave(){
 const status=$('#fd-november-save-status');
 if(!status)return;
 status.textContent=novemberSavePending?'Saving…':novemberDraft?'Unsaved changes':novemberSaveFailed?'Saved for this session. Retry to keep it.':
  savedNovemberPlan?('Plan saved'):'';
 $('[data-action="save-november"]').disabled=novemberSavePending||(!novemberDraft&&!novemberSaveFailed);
 $('[data-action="discard-november"]').hidden=!novemberDraft;
}
async function saveNovember(){
 if(novemberSavePending||(!novemberDraft&&!novemberSaveFailed))return;
 if(novemberDraft){
  savedNovemberPlan={asOf:day,amounts:novemberDraft};
  planRevisions=[...planRevisions,savedNovemberPlan].slice(-12);
  novemberDraft=null;
  undoPlans.length=0;
  renderBuckets();
 }
 novemberSavePending=true;
 if(allocationScope==='nov')renderAllocation('nov');
 const saved=await persist();
 novemberSavePending=false;
 novemberSaveFailed=!saved;
 if(allocationScope==='nov')renderNovemberSave();
}
function discardNovember(){
 allocationDrag=false;
 novemberDraft=null;
 undoPlans.length=0;
 renderAllocation('nov');
 $('#fd-adjust-number-nov').focus?.();
}
function savingsDetail(){
 const already=allocationScope==='nov'&&panelType==='savings';
 panelType='savings';selected=null;if(!focusedRow)focusedRow='g';
 $('.fd-breadcrumb').textContent='Tavsey / November plan';
 if(!already){panel('Shape your November.',day+' Nov · This month’s plan',allocationMarkup('nov'));allocationScope='nov';}
 renderAllocation('nov');
}
function renderTemplateMonth(){
 if(!templateMonth)return;
 const signature=templateMonth.rows.map(r=>r.id).join(',');
 const host=$('#fd-month-canvas');
 if(host.dataset.signature!==signature){host.innerHTML=allocationMarkup('dec');host.dataset.signature=signature;}
 renderAllocation('dec');
}
function setAllocation(scope,value,live=false){
 const m=allocationModel(scope),r=m.items.find(r=>r.key===(scope==='dec'?templateFocus:focusedRow));
 if(!r||r.locked)return false;
 const amount=round(Number(value));
 if(value===''||!Number.isFinite(amount)||amount<0||amount>100000){$('#fd-adjust-error-'+scope).textContent='Enter an amount from £0 to £100,000.';return false;}
 if(amount===r.value)return true;
 if(scope==='nov'){
  if(!live||!allocationDrag)undoPlans.push(novemberDraft);
  novemberDraft={...plannerAmounts(),[r.key]:amount};
 }else{
  if(!live||!allocationDrag)templateUndo.push({...templateMonth.overrides});
  templateMonth.overrides[r.key]=amount;
 }
 if(live)allocationDrag=true;
 renderAllocation(scope);
 if(!live&&scope==='dec')persist();
 return true;
}
function useUsual(scope){
 const m=allocationModel(scope),r=m.items.find(r=>r.key===(scope==='dec'?templateFocus:focusedRow));if(!r||r.locked)return;
 if(scope==='dec'){const target=userTemplate.find(x=>x.id===r.key);if(!target)return;target.amount=r.value;}
 else{const row=usualTemplateRow(r.key);if(!row){assistantReply('Add '+r.name+' to your usual plan in Buckets first.');return;}row.amount=r.value;}
 renderAllocation(scope);assistantReply('Usual '+r.name+': '+money(r.value)+'.');persist();
}
function undoAllocation(scope){
 allocationDrag=false;
 if(scope==='nov'){undoCalculation();return;}
 const before=templateUndo.pop();if(!before)return;
 templateMonth.overrides=before;renderTemplateMonth();assistantReply('Undone. December savings '+money(templateTotal(templateMonth.rows,templateMonth.overrides))+'.');persist();
}

function submitPreviewForm(form){
 if(form&&form.reportValidity())form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
}
root.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!root.contains(b))return;
// Inline previews disallow native form navigation; submit locally instead.
if(b.form&&b.type==='submit'){e.preventDefault();submitPreviewForm(b.form);return;}
if(b.dataset.stripScope){
 const scope=b.dataset.stripScope;
 const previous=$('#fd-allocation-strip-'+scope).querySelector('[aria-pressed="true"]');
 previous?.setAttribute('aria-pressed','false');
 b.setAttribute('aria-pressed','true');
 showSegment(scope,b);
 return;
}
if(b.dataset.allocationKey){const scope=b.dataset.allocationScope;if(scope==='dec')templateFocus=b.dataset.allocationKey;else focusedRow=b.dataset.allocationKey;allocationDrag=false;renderAllocation(scope);$('#fd-adjust-name-'+scope).scrollIntoView?.({block:'nearest',behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});return;}
if(b.dataset.usualScope){useUsual(b.dataset.usualScope);return;}
if(b.dataset.allocationUndo){undoAllocation(b.dataset.allocationUndo);return;}
if(b.dataset.monthRow){templateFocus=b.dataset.monthRow;$('#fd-assistant-context').textContent='December · '+templateMonth.rows.find(r=>r.id===templateFocus).name;assistantReply('What amount would you like to use?',false);return;}
if(b.dataset.device){$('.fd-frame').classList.toggle('phone',b.dataset.device==='phone');$$('[data-device]').forEach(el=>el.setAttribute('aria-pressed',String(el===b)));persist();return;}
if(b.dataset.nav){navigate(b.dataset.nav);return;}
if(b.dataset.compareMode){comparisonMode=b.dataset.compareMode;renderComparison();return;}
if(b.dataset.day){day=Number(b.dataset.day);$('.fd-app').classList.add('fd-motion');renderBuckets();if(panelType==='chat'&&selected)chat(selected);else if(panelType==='global')globalAnswer('Where do I stand?');else if(panelType==='income')incomeDetail();else if(panelType==='savings')savingsDetail();else if(panelType==='classification'){if(day===24)classifyReceipt();else closePanel();}icons();persist();return;}
if(b.dataset.classify&&day===24){receiptClass=b.dataset.classify;renderBuckets();incomeDetail();persist();return;}
if(b.dataset.command){globalAnswer(b.dataset.command);return;}
if(b.dataset.calcRow){focusedRow=b.dataset.calcRow;savingsDetail();return;}
if(b.dataset.bucket){chat(b.dataset.bucket);return;}
if(b.dataset.move){openMove(b.dataset.move);return;}
if(b.dataset.linkedGoal){openLinkedGoal(b.dataset.linkedGoal,b.dataset.goalPeriod);return;}
if(b.dataset.openGoal){goalDetail(b.dataset.openGoal);return;}
if(b.dataset.setGoal){goalDetail(b.dataset.setGoal,true);return;}
if(b.dataset.edit){editor(b.dataset.edit);return;}
if(b.dataset.question){chat(selected,b.dataset.question,b.textContent);return;}
if(b.dataset.review){reviewDetail(b.dataset.review);return;}
if(b.dataset.editColour){editColour=b.dataset.editColour;$$('[data-edit-colour]').forEach(el=>el.setAttribute('aria-pressed',String(el===b)));renderBucketPreview();return;}
if(b.dataset.provider){panel('Connect '+b.dataset.provider,'Read-only access preview','<p class="fd-answer">Share account details, balances and transaction history.</p><p class="fd-small fd-muted">The live product would continue to the provider’s authorisation flow. You could disconnect later.</p><div class="fd-callout"><span>Payments and trading</span><strong>Not requested</strong></div><button class="fd-button" data-action="close-panel" style="margin-top:20px">Back to accounts</button>');return;}
switch(b.dataset.action){
case 'open-december':openDecember();break;
case 'back-buckets':navigate('plans');break;
case 'remove-bucket':removeBucket();break;
case 'cancel-move':cancelMove();break;
case 'income':incomeDetail();break;case 'savings':savingsDetail();break;case 'classify':classifyReceipt();break;case 'back-snapshots': {
 const fromComparison=screen==='comparison';
 navigate('snapshots');
 (fromComparison?$('[data-action="compare"]'):$('[data-day="'+day+'"]')).focus?.();
 break;
}
case 'compare':openComparison('snapshots');break;
case 'compare-months':openComparison('months');break;
case 'ask-tavsey':focusAssistant();break;
case 'close-panel':closePanel(true);break;
case 'save-november':saveNovember();break;
case 'discard-november':discardNovember();break;
case 'new-bucket':editor(null);break;case 'undo-calculation':undoCalculation();break;case 'statement':statement();break;case 'confirm-statement':reviews.find(r=>r.id==='card').status='Statement checked; payment unconfirmed';closePanel();renderReviews();icons();$('#fd-toast').textContent='Statement checked. Payment remains unconfirmed.';break;case 'acknowledge-transfer':closePanel();$('#fd-toast').textContent='Transfer remains awaiting bank confirmation.';break;case 'connect':connect();break;}
});
root.addEventListener('submit',e=>{e.preventDefault();const form=e.target;if(form.id==='fd-global-form'){const text=form.querySelector('input').value.trim();if(text){globalAnswer(text);form.querySelector('input').value='';}}
if(form.id==='fd-move-form'){if(form.reportValidity())saveBucketMove(form);return;}
if(form.id==='fd-goal-form'){if(form.reportValidity())saveGoal(form);return;}
if(form.id==='fd-goal-contribution-form'){if(form.reportValidity())saveGoalContribution(form);return;}
if(form.id==='fd-editor-form'){if(form.reportValidity())saveBucket();return;}
if(form.id==='fd-preferences-form'){savePreferences();return;}
});
root.addEventListener('change',e=>{
 const field=e.target;
 if(field.dataset.allocationNumber){setAllocation(field.dataset.allocationNumber,field.value);return;}
 if(field.dataset.allocationRange){allocationDrag=false;if(field.dataset.allocationRange==='dec')persist();return;}
 if(field.id==='fd-compare-from'||field.id==='fd-compare-to')renderComparison();
 if(field.form?.id==='fd-preferences-form'){
  updatePreferenceFields();
  $('#fd-preferences-message').textContent='';
 }
 if(field.id==='fd-edit-graphic'){photo=null;renderBucketPreview();}
 if(field.id==='fd-edit-shape')renderBucketPreview();
 if(field.id==='fd-edit-image'){
  const file=field.files?.[0];
  if(!file)return;
  const error=$('#fd-editor-error');
  if(file.size>3000000||!['image/png','image/jpeg','image/webp'].includes(file.type)){error.textContent='Choose a PNG, JPEG or WebP image under 3 MB.';return;}
  error.textContent='';
  const reader=new FileReader();
  reader.onload=()=>{
   if($('#fd-edit-image')!==field)return;
   photo=reader.result;
   renderBucketPreview();
  };
  reader.readAsDataURL(file);
 }
});
root.addEventListener('keydown',e=>{if(e.key!=='Enter')return;if(e.target.dataset.allocationNumber){e.preventDefault();setAllocation(e.target.dataset.allocationNumber,e.target.value);}else if(e.target.tagName==='INPUT'&&e.target.form){e.preventDefault();submitPreviewForm(e.target.form);}});
root.addEventListener('input',e=>{
 if(e.target.dataset.allocationRange)setAllocation(e.target.dataset.allocationRange,e.target.value,true);
 if(e.target.id==='fd-edit-name')$('#fd-editor-error').textContent='';
});
for(const eventName of ['pointerover','focusin']){
 root.addEventListener(eventName,e=>{
  const segment=e.target.closest('[data-strip-scope]');
  if(segment)showSegment(segment.dataset.stripScope,segment);
 });
}
function updatePreferenceFields(){
 const weekly=$('#fd-cadence').value==='weekly';
 $('#fd-snapshot-time-field').hidden=!weekly;
 $('#fd-snapshot-time').disabled=!weekly;
}
function showPreferences(){
 $('#fd-cadence').value=preferences.cadence;
 $('#fd-snapshot-time').value=preferences.time;
 $('#fd-review-reminder').checked=preferences.reviewReminder;
 $('#fd-preferences-message').textContent='';
 updatePreferenceFields();
}
async function savePreferences(){
 preferences={cadence:$('#fd-cadence').value,time:$('#fd-snapshot-time').value,reviewReminder:$('#fd-review-reminder').checked};
 const status=$('#fd-preferences-message');
 status.textContent='Saving preferences…';
 const saved=await persist();
 status.textContent=saved?'Preferences saved in this preview.':'Preferences saved for this session.';
}
function restorePreferences(content){
 const stored=content?.preferences??content;
 if(!stored)return;
 if(['weekly','demand','payday'].includes(stored.cadence))preferences.cadence=stored.cadence;
 if(['Friday at 18:00','Sunday at 10:00','Monday at 08:00'].includes(stored.time))preferences.time=stored.time;
 if(typeof stored.reviewReminder==='boolean')preferences.reviewReminder=stored.reviewReminder;
}
function mergeLegacyBuckets(content){
 if(!userTemplate||!Array.isArray(content?.userTemplate)||!content.userTemplate.every(row=>row&&typeof row.source!=='string'))return;
 for(const bucket of buckets.filter(row=>row.newBucket)){
  if(userTemplate.length>=20)break;
  if(userTemplate.some(row=>row.name.toLowerCase()===bucket.name.toLowerCase()))continue;
  userTemplate.push(newTemplateRow(bucket.name,'expense',bucket.next,bucket,bucket.id));
 }
}
function restore(saved){if(!saved)return;const m=saved.modelContent,p=saved.privateContent;restorePlans(p?.savedNovemberPlan,p?.workingPlans,Number(m?.snapshotDay),p?.planRevisions);restoreTransactionBuckets(p?.transactionBuckets);restoreTemplate(p);restoreGoals(p?.goalTargets);restoreSavingsTargets(p?.savingsTargets,p?.goalTargets);if(p?.usualDemo)for(const key of ['income','bills','g','d','l','t','deposit','isa']){const v=p.usualDemo[key];if(Number.isFinite(v)&&v>=0&&v<=100000)usualDemo[key]=v;}if(['income','transfer','unresolved'].includes(p?.receiptClass))receiptClass=p.receiptClass;if([1,8,14,24].includes(Number(m?.snapshotDay)))day=Number(m.snapshotDay);if(p?.device==='phone'){$('.fd-frame').classList.add('phone');$$('[data-device]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.device==='phone')));}restorePreferences(p);if(Array.isArray(p?.buckets))for(const v of p.buckets.slice(0,20)){if(!v||typeof v.id!=='string'||typeof v.name!=='string'||!['sage','apricot','lilac','sky','rose','gold'].includes(v.colour)||!['shopping-basket','utensils','sparkles','train-front','coffee','heart','none'].includes(v.graphic)||!['jar','soft','capsule'].includes(v.shape)||!Number.isFinite(v.next)||v.next<0||v.next>100000)continue;const b=getBucket(v.id);const values={name:v.name.slice(0,28),next:v.next,colour:v.colour,graphic:v.graphic,shape:v.shape,rule:String(v.rule||'').slice(0,110)};if(b)Object.assign(b,values);else if(/^custom\d+$/.test(v.id))buckets.push({id:v.id,...values,budget:v.next,newBucket:true});}mergeLegacyBuckets(p);}
if(typeof ResizeObserver==='function'){let measuredWidth;new ResizeObserver(()=>{const width=$('#fd-savings-plot').clientWidth;if(width!==measuredWidth){measuredWidth=width;drawSavingsTrail();}}).observe($('#fd-savings-plot'));}
let savedState;
try { savedState=JSON.parse(localStorage.getItem("tavsey.design.v1") || "null"); } catch {}
restore(savedState);
 if(!userTemplate)userTemplate=defaultTemplate();
 else {
  const stored=savedState?.privateContent;
  if(stored?.goalTargets===undefined&&userTemplate.length<20&&
   !userTemplate.some(row=>row.source==='watch'||row.name.toLowerCase()==='watch fund'))userTemplate.push(watchBucket());
  if(stored?.heldSavings!==true&&userTemplate.length<20&&
   !userTemplate.some(row=>row.source==='rainy'||row.name.toLowerCase()==='rainy day'))userTemplate.push(rainyDayBucket());
 }
 showPreferences();
 render();
})();
