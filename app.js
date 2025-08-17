(()=>{
const $ = s => document.querySelector(s);
const LS = 'wl48_';

// Local storage helpers
const L = k => localStorage.getItem(LS+k);
const S = (k,v) => localStorage.setItem(LS+k, v);
const J = (k,v) => localStorage.setItem(LS+k, JSON.stringify(v));
const G = (k,def) => { try { return JSON.parse(L(k)||''); } catch { return def; } };

// Theme
function applyTheme(){ const mode=L('theme')||'light'; document.documentElement.classList.toggle('dark', mode==='dark'); $('#themeMode').value = mode; }
$('#themeMode')?.addEventListener('change', e=>{ S('theme', e.target.value); applyTheme(); });

// IDs
const uid = ()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);

// Store & accounts
function getStore(){ return G('store', null); }
function setStore(x){ J('store', x); }
function getUser(){ return G('user', null); }
function setUser(u){ J('user', u); }

// Leads
function leads(){ return G('leads', []); }
function setLeads(arr){ J('leads', arr); autoBackup(); }

// Backup
function autoBackup(){ J('backup', {when:new Date().toISOString(), store:getStore(), user:getUser(), leads:leads()}); $('#backupInfo') && ($('#backupInfo').textContent='Last backup: just now'); }
function restoreBackup(){ const b=G('backup',null); if(!b){alert('No backup');return;} if(b.store) setStore(b.store); if(b.user) setUser(b.user); if(b.leads) J('leads', b.leads); alert('Restored'); routeHome(); }

// Notifications
async function enableNotifs(){ if(!('Notification' in window)) return alert('Notifications unsupported'); if(Notification.permission==='granted') return true; const p=await Notification.requestPermission(); return p==='granted'; }
function notify(msg){ if(Notification.permission==='granted') new Notification('Wireless Leads', { body: msg }); }
function scheduleDaily(){ const t=L('dailyTime')||'18:00'; if(window._tick) clearInterval(window._tick); window._tick=setInterval(()=>{ const d=new Date(); const hh=String(d.getHours()).padStart(2,'0'); const mm=String(d.getMinutes()).padStart(2,'0'); if(hh+':'+mm===t && !sessionStorage.getItem('ds'+t)){ const a=leads(); const cons=a.filter(x=>x.type!=='Business').length, biz=a.filter(x=>x.type==='Business').length, cl=a.filter(x=>x.stage==='Closed').length; notify(`Daily Summary: ${a.length} leads (${cons} Consumer, ${biz} Business, ${cl} Closed)`); sessionStorage.setItem('ds'+t,'1'); } if(mm==='01'){ sessionStorage.removeItem('ds'+t); } }, 60000); }

// Follow-up reminders (minute poll)
setInterval(()=>{
  const now=Date.now();
  leads().forEach(ld=>{
    if(!ld.follow || !ld.followTime || ld._notified) return;
    const dt = new Date(ld.follow + 'T' + (ld.followTime||'09:00'));
    if(Math.abs(dt.getTime()-now) < 60000){ notify(`Follow-up: ${ld.name} (${ld.phone})`); ld._notified=true; const arr=leads(); const i=arr.findIndex(x=>x.id===ld.id); if(i>=0){arr[i]=ld; setLeads(arr);} }
  });
}, 30000);

// UI helpers
function card(title, body){ return `<div class="card"><h3>${title}</h3>${body}</div>`; }
function kpi(label,val){ return `<div class="kpi"><div class="muted">${label}</div><div style="font-size:1.4rem;font-weight:700">${val}</div></div>`; }

// Login
function showLogin(){
  const dlg=$('#modalLogin'); dlg.showModal();
  $('#btnDoLogin').onclick=()=>{
    const pin=$('#loginPin').value.trim(); const name=$('#loginName').value.trim(); const role=$('#loginRole').value;
    if(!/^[0-9]{4,6}$/.test(pin)) return alert('PIN must be 4–6 digits');
    if(!name) return alert('Enter your name');
    let store=getStore();
    if(!store){ store={id:uid(), name:'AT&T Store', pin, employees:[]}; setStore(store); }
    else if(store.pin!==pin){ return alert('Incorrect store PIN'); }
    let user=getUser()||{id:uid(), name, role, storeId:store.id};
    user.name=name; user.role=role; setUser(user);
    store=getStore(); if(!store.employees.find(e=>e.id===user.id)) { store.employees.push({id:user.id,name:user.name,role:user.role}); setStore(store); }
    dlg.close(); routeHome();
  };
}
function changePin(newPin){ const u=getUser(); if(!u || u.role!=='Supervisor') return alert('Supervisor only'); if(!/^[0-9]{4,6}$/.test(newPin)) return alert('PIN must be 4–6 digits'); const s=getStore(); s.pin=newPin; setStore(s); autoBackup(); alert('PIN updated'); }

// Dashboards
function employeeDashboard(){
  const u=getUser(), all=leads(); const mine = all.filter(l=>l.ownerId===u.id || l.owner===u.name);
  const total=mine.length, closed=mine.filter(l=>l.stage==='Closed').length, conv=total?Math.round(100*closed/total):0;
  const cons=mine.filter(l=>l.type!=='Business').length, biz=mine.filter(l=>l.type==='Business').length;
  const recent = mine.slice(-3).reverse().map(l=>`<li>${l.name} — ${l.stage} (${l.type})</li>`).join('') || '<li class="muted">No recent</li>';
  const goals = `Close at least 2 leads today • You have ${closed} closed.`;
  $('#content').innerHTML = `
    <div class="kpis">
      ${kpi('My Leads', total)} ${kpi('Closed', closed)} ${kpi('Conversion', conv+'%')} ${kpi('Business / Consumer', biz+' / '+cons)}
    </div>
    ${card("Today's Goals", `<p>${goals}</p>`)}
    ${card('Recent Activity', `<ul>${recent}</ul>`)}
    ${card('Charts', `<canvas id="typeChart" height="200"></canvas><br/><canvas id="stageChart" height="200"></canvas>`)}
  `;
  new Chart($('#typeChart'), {type:'pie', data:{labels:['Consumer','Business'],datasets:[{data:[cons,biz],backgroundColor:['#0a84ff','#10b981']}]} });
  const stages=['New','Contacted','Qualified','Proposal','Closed'];
  const counts=stages.map(s=>mine.filter(l=>l.stage===s).length);
  new Chart($('#stageChart'), {type:'bar', data:{labels:stages, datasets:[{label:'My Pipeline', data:counts, backgroundColor:'#0057B7'}]}});
}
function supervisorDashboard(){
  const all=leads(); const total=all.length, closed=all.filter(l=>l.stage==='Closed').length, conv=total?Math.round(100*closed/total):0;
  const cons=all.filter(l=>l.type!=='Business').length, biz=all.filter(l=>l.type==='Business').length;
  const store=getStore(); let rows='';
  for(const emp of (store?.employees||[])){ const arr=all.filter(l=>l.ownerId===emp.id || l.owner===emp.name); const t=arr.length, c=arr.filter(l=>l.stage==='Closed').length, cv=t?Math.round(100*c/t):0; rows+=`<tr><td>${emp.name}</td><td>${t}</td><td>${c}</td><td>${cv}%</td></tr>`; }
  if(!rows) rows='<tr><td colspan="4" class="muted">No employees</td></tr>';
  $('#content').innerHTML = `
    <div class="kpis">${kpi('Total Leads',total)}${kpi('Closed',closed)}${kpi('Conversion',conv+'%')}${kpi('Business / Consumer',biz+' / '+cons)}</div>
    ${card('Team Overview', `<table class="table"><thead><tr><th>Employee</th><th>Total</th><th>Closed</th><th>Conv</th></tr></thead><tbody>${rows}</tbody></table>`)}
    ${card('Charts', `<canvas id="typeChart" height="200"></canvas><br/><canvas id="stageChart" height="200"></canvas>`)}
  `;
  new Chart($('#typeChart'), {type:'pie', data:{labels:['Consumer','Business'],datasets:[{data:[cons,biz],backgroundColor:['#0a84ff','#10b981']}]} });
  const stages=['New','Contacted','Qualified','Proposal','Closed']; const counts=stages.map(s=>all.filter(l=>l.stage===s).length);
  new Chart($('#stageChart'), {type:'bar', data:{labels:stages, datasets:[{label:'Pipeline', data:counts, backgroundColor:'#0057B7'}]}});
}

// Store Profile
function openStoreProfile(){ const s=getStore(); const all=leads(); const total=all.length, closed=all.filter(l=>l.stage==='Closed').length; $('#modalStoreProfile').showModal(); renderStoreProfileEditable(); }

// Home router
function routeHome(){ const u=getUser(); $('#whoami').textContent = u? (u.name+' • '+u.role) : 'Not signed in'; if(!u) return showLogin(); if(u.role==='Supervisor') supervisorDashboard(); else employeeDashboard(); }

// Lead form (more in-depth, only require name & phone)
function showAddLead(){
  const u=getUser(); if(!u) return showLogin();
  $('#content').innerHTML = `
    <div class="card"><h3>Add Lead</h3>
      <div class="grid cols-2">
        <label>Name* <input id="l_name"></label>
        <label>Phone* <input id="l_phone" placeholder="(###) ###-####"></label>
        <label>Email <input id="l_email"></label>
        <label>Type <select id="l_type"><option>Consumer</option><option>Business</option></select></label>
        <label>Business Name <input id="l_biz"></label>
        <label>Lines Needed <input id="l_lines" type="number" min="1"></label>
        <label>Budget (est. monthly) <input id="l_budget" type="number" min="0" step="0.01"></label>
        <label>Timeline <input id="l_timeline" placeholder="e.g., This week"></label>
        <label>Competitor <input id="l_comp"></label>
        <label>Tags <input id="l_tags" placeholder="e.g., trade-in, hotspot"></label>
        <label>Follow-up Date <input id="l_follow" type="date"></label>
        <label>Time <input id="l_followTime" type="time" placeholder="09:00"></label>
        <label>Stage <select id="l_stage"><option>New</option><option>Contacted</option><option>Qualified</option><option>Proposal</option><option>Closed</option></select></label>
        <label>Notes <input id="l_notes" placeholder="Objections, interests, etc."></label>
      </div>
      <div class="row right"><button id="btnSaveLead" class="btn primary">Save Lead</button></div>
      <p class="muted">Only <b>Name</b> and <b>Phone</b> are required. Everything else is optional.</p>
    </div>`;
  $('#btnSaveLead').onclick=()=>{
    const name=$('#l_name').value.trim(), phone=$('#l_phone').value.trim();
    if(!name || !phone) return alert('Name and Phone are required');
    const u=getUser();
    const l={ id:uid(), name, phone, email:$('#l_email').value.trim(), type:$('#l_type').value, biz:$('#l_biz').value.trim(), needed:parseInt($('#l_lines').value||'0',10), budget:parseFloat($('#l_budget').value||'0'), timeline:$('#l_timeline').value.trim(), comp:$('#l_comp').value.trim(), tags:$('#l_tags').value.trim(), follow:$('#l_follow').value, followTime:$('#l_followTime').value, stage:$('#l_stage').value, notes:$('#l_notes').value.trim(), owner:u.name, ownerId:u.id, history:[{when:new Date().toISOString(), stage:$('#l_stage').value}], quotes:[] };
    const arr=leads(); arr.unshift(l); setLeads(arr); notify('New lead: '+l.name); routeHome();
  };
}

// Leads list + profile
function showLeads(){
  const u=getUser(); const all=leads(); const mine=(u.role==='Supervisor')? all : all.filter(l=>l.ownerId===u.id || l.owner===u.name);
  let rows=''; for(const l of mine){ rows+=`<tr><td><button class="btn small" data-open="${l.id}">${l.name}</button><div class="muted">${l.phone}</div></td><td>${l.type}</td><td>${l.stage}</td><td>${l.owner||''}</td><td><button class="btn small" data-del="${l.id}">🗑️</button></td></tr>`; }
  if(!rows) rows='<tr><td colspan="5" class="muted">No leads</td></tr>';
  $('#content').innerHTML = card('Leads', `<table class="table"><thead><tr><th>Name</th><th>Type</th><th>Stage</th><th>Owner</th><th>Actions</th></tr></thead><tbody id="leadRows">${rows}</tbody></table>`);
  $('#leadRows').onclick=(e)=>{
    const b=e.target.closest('button'); if(!b) return;
    if(b.dataset.open) openProfile(b.dataset.open);
    if(b.dataset.del){ if(confirm('Delete this lead?')){ const arr=leads().filter(x=>x.id!==b.dataset.del); setLeads(arr); notify('Lead deleted'); showLeads(); } }
  };
}
function openProfile(id){
  const l=leads().find(x=>x.id===id); if(!l) return;
  const hist = (l.history||[]).map(h=>`<li>${new Date(h.when).toLocaleString()} — ${h.stage}</li>`).join('') || '<li class="muted">—</li>';
  const quotes = (l.quotes||[]).map((q,i)=>`<li><b>$${q.total.toFixed(2)}/mo</b> — ${q.planName} • ${q.deviceName} • ${q.lines} lines <button class="btn small" data-qview="${i}">View</button></li>`).join('') || '<li class="muted">No quotes</li>';
  $('#profileBody').innerHTML = `
    <h3>${l.name} <span class="badge ${l.type==='Business'?'biz':'con'}">${l.type}</span></h3>
    <div class="grid">
      <div>${l.phone}${l.email?(' • '+l.email):''}</div>
      <div>${l.biz?('Business: '+l.biz):''}</div>
      <div>Stage: <b>${l.stage}</b></div>
      <div>Follow-up: ${(l.follow? (l.follow+' '+(l.followTime||'')):'—')}</div>
      <div>Budget: ${l.budget?('$'+l.budget.toFixed(2)):'—'}</div>
      <div>Lines Needed: ${l.needed||'—'}</div>
      <div>Competitor: ${l.comp||'—'}</div>
      <div>Tags: ${l.tags||'—'}</div>
    </div>
    ${card('Notes', `<div class="muted">${l.notes||'—'}</div>`)}
    ${card('Stage History', '<ul>'+hist+'</ul>')}
    ${card('Quotes', '<ul id="qList">'+quotes+'</ul>')}
    <div class="row right"><button id="btnProfileClose" class="btn">Close</button></div>
  `;
  $('#dlgProfile').showModal();
  $('#btnProfileClose').onclick=()=>$('#dlgProfile').close();
  $('#qList').onclick=(e)=>{ const b=e.target.closest('button[data-qview]'); if(!b) return; showQuoteViewer(l, parseInt(b.dataset.qview,10)); };
}
function updateStage(id, newStage){ const arr=leads(); const i=arr.findIndex(x=>x.id===id); if(i<0) return; arr[i].stage=newStage; (arr[i].history=arr[i].history||[]).push({when:new Date().toISOString(), stage:newStage}); setLeads(arr); }

// Quotes
let PLANS=[], DEVICES=[];
fetch('./data/plans.json').then(r=>r.json()).then(d=>{ PLANS=d; });
fetch('./data/devices.json').then(r=>r.json()).then(d=>{ DEVICES=d; });
function showQuoteModal(){
  // fill leads dropdown
  const a=leads(); $('#q_lead').innerHTML = a.map(x=>`<option value="${x.id}">${x.name} — ${x.phone}</option>`).join('');
  // fill plans/devices
  $('#q_plan').innerHTML = PLANS.map(p=>`<option value="${p.id}">${p.name} — $${p.base.toFixed(2)} base + $${p.perLine.toFixed(2)}/line</option>`).join('');
  $('#q_device').innerHTML = DEVICES.map(d=>`<option value="${d.id}">${d.name} — $${d.monthly.toFixed(2)}/mo</option>`).join('');
  $('#q_result').innerHTML='';
  $('#dlgQuote').showModal();
}
function planById(id){ return PLANS.find(p=>p.id===id)||PLANS[0]; }
function devById(id){ return DEVICES.find(d=>d.id===id)||DEVICES[0]; }
function calcQuote(){
  const p=planById($('#q_plan').value), d=devById($('#q_device').value);
  const lines=Math.max(1, parseInt($('#q_lines').value||'1',10));
  const trade=parseFloat($('#q_trade').value||'0');
  const notes=$('#q_notes').value.trim();
  const planMonthly = p.base + lines*p.perLine;
  const devicesMonthly = lines * Math.max(0, d.monthly - trade);
  const total = planMonthly + devicesMonthly;
  const html = `
    <div class="quote">
      <h3>AT&T Quote</h3>
      <div><b>Plan:</b> ${p.name} • Lines: ${lines}</div>
      <div><b>Device:</b> ${d.name} • ${lines} × $${d.monthly.toFixed(2)}/mo ${trade>0?`(trade-in -$${trade.toFixed(2)}/line)`:''}</div>
      <div class="row" style="margin-top:6px">
        <div class="kpi">${'<div class="muted">Plan Monthly</div><div>$'+planMonthly.toFixed(2)+'</div>'}</div>
        <div class="kpi">${'<div class="muted">Devices Monthly</div><div>$'+devicesMonthly.toFixed(2)+'</div>'}</div>
        <div class="kpi">${'<div class="muted">Estimated Total</div><div><b>$'+total.toFixed(2)+'</b> /mo</div>'}</div>
      </div>
      ${notes?('<div style="margin-top:8px"><b>Notes:</b> '+notes+'</div>'):''}
      <p class="muted" style="margin-top:8px">Taxes/fees vary. Promotions subject to change. For the latest official details, see AT&T.</p>
    </div>`;
  $('#q_result').innerHTML = html;
  return {plan:p, device:d, lines, trade, notes, total, planMonthly, devicesMonthly};
}
function attachQuote(q){
  const leadId=$('#q_lead').value; const arr=leads(); const i=arr.findIndex(x=>x.id===leadId); if(i<0) return alert('Select a valid lead');
  const save = { when:new Date().toISOString(), planId:q.plan.id, planName:q.plan.name, deviceId:q.device.id, deviceName:q.device.name, lines:q.lines, trade:q.trade, notes:q.notes, total:q.total, planMonthly:q.planMonthly, devicesMonthly:q.devicesMonthly };
  (arr[i].quotes = arr[i].quotes||[]).push(save); setLeads(arr); notify('Quote attached to '+arr[i].name); $('#dlgQuote').close();
}
function showQuoteViewer(lead, idx){
  const q = lead.quotes[idx]; if(!q) return;
  $('#q_plan').value = q.planId;
  $('#q_device').value = q.deviceId;
  $('#q_lines').value = q.lines;
  $('#q_trade').value = q.trade;
  $('#q_notes').value = q.notes||'';
  const recompute = calcQuote();
  $('#dlgQuote').showModal();
}


// ===== Quick Quote Section (Step-by-step wizard) =====
const router = {
  go(hash){ location.hash = hash; onRouteChange(); }
};
function onRouteChange(){
  const h = location.hash || '#/home';
  if(h.startsWith('#/quote')) renderQuickQuote();
  else if(h.startsWith('#/home')) routeHome();
  else routeHome();
}
window.addEventListener('hashchange', onRouteChange);

// Build a clean, guided, "Quick Quote"-style wizard
function renderQuickQuote(){
  // Pull plans/devices
  Promise.all([fetch('./data/plans.json').then(r=>r.json()), fetch('./data/devices.json').then(r=>r.json())]).then(([PLANS, DEVICES]) => {
    const a = leads();
    const leadOptions = a.map(x=>`<option value="${x.id}">${x.name} — ${x.phone}</option>`).join('');
    // Steps: 1) Customer 2) Lines 3) Plan 4) Devices 5) Trade-in/Fees 6) Summary
    $('#content').innerHTML = `
      <div class="card">
        <h2>Quick Quote</h2>
        <p class="muted">Fast, guided quoting inspired by AT&T-style flows. Attach to a lead and print.</p>
        <div id="qqSteps" class="grid">
          <div class="card">
            <h4>1) Customer</h4>
            <label>Assign to Lead <select id="qqLead">${leadOptions}</select></label>
            <label>Customer Type <select id="qqType"><option>Consumer</option><option>Business</option></select></label>
          </div>
          <div class="card">
            <h4>2) Lines</h4>
            <label>Number of Lines <input id="qqLines" type="number" min="1" value="1"></label>
          </div>
          <div class="card">
            <h4>3) Plan</h4>
            <label>Choose Plan
              <select id="qqPlan">
                ${PLANS.map(p=>`<option value="${p.id}">${p.name} — $${p.base.toFixed(2)} base + $${p.perLine.toFixed(2)}/line</option>`).join('')}
              </select>
            </label>
          </div>
          <div class="card">
            <h4>4) Device</h4>
            <label>Device
              <select id="qqDevice">
                ${DEVICES.map(d=>`<option value="${d.id}">${d.name} — $${d.monthly.toFixed(2)}/mo</option>`).join('')}
              </select>
            </label>
          </div>
          <div class="card">
            <h4>5) Promotions</h4>
            <label>Trade-in Credit (monthly, per line) <input id="qqTrade" type="number" min="0" step="0.01" value="0"></label>
            <label>Fees / Notes <input id="qqNotes" placeholder="Activation, promo codes, etc."></label>
          </div>
          <div class="card">
            <h4>6) Summary</h4>
            <div id="qqSummary" class="quote muted">Fill steps then Calculate.</div>
          </div>
        </div>
        <div class="row right" style="margin-top:10px">
          <button id="qqCalc" class="btn primary">Calculate</button>
          <button id="qqAttach" class="btn">Attach to Lead</button>
          <button id="qqPrint" class="btn">🖨️ Print</button>
        </div>
      </div>
    `;

    function byId(arr,id){ return arr.find(x=>x.id===id) || arr[0]; }
    function calc(){
      const lines = Math.max(1, parseInt($('#qqLines').value||'1',10));
      const p = byId(PLANS, $('#qqPlan').value);
      const d = byId(DEVICES, $('#qqDevice').value);
      const trade = parseFloat($('#qqTrade').value||'0');
      const planMonthly = p.base + lines*p.perLine;
      const devicesMonthly = lines * Math.max(0, d.monthly - trade);
      const total = planMonthly + devicesMonthly;
      const notes = $('#qqNotes').value.trim();
      $('#qqSummary').classList.remove('muted');
      $('#qqSummary').innerHTML = `
        <div class="quote">
          <h3>AT&T Quick Quote</h3>
          <div><b>Customer:</b> ${$('#qqType').value} • Lines: ${lines}</div>
          <div><b>Plan:</b> ${p.name} • Base $${p.base.toFixed(2)} + $${p.perLine.toFixed(2)}/line</div>
          <div><b>Device:</b> ${d.name} • $${d.monthly.toFixed(2)}/mo ${trade>0?`(trade-in -$${trade.toFixed(2)}/line)`:''}</div>
          <div class="row" style="margin-top:6px">
            <div class="kpi"><div class="muted">Plan Monthly</div><div>$${planMonthly.toFixed(2)}</div></div>
            <div class="kpi"><div class="muted">Devices Monthly</div><div>$${devicesMonthly.toFixed(2)}</div></div>
            <div class="kpi"><div class="muted">Estimated Total</div><div><b>$${total.toFixed(2)}</b> /mo</div></div>
          </div>
          ${notes?('<div style="margin-top:8px"><b>Notes:</b> '+notes+'</div>'):''}
          <p class="muted" style="margin-top:8px">Taxes/fees vary. Promotions subject to change.</p>
        </div>
      `;
      return {plan:p, device:d, lines, trade, notes, total, planMonthly, devicesMonthly};
    }

    $('#qqCalc').onclick = calc;
    $('#qqAttach').onclick = () => {
      const q = calc();
      const leadId = $('#qqLead').value;
      const arr = leads();
      const i = arr.findIndex(x=>x.id===leadId);
      if(i<0) return alert('Choose a lead');
      const save = { when:new Date().toISOString(), planId:q.plan.id, planName:q.plan.name, deviceId:q.device.id, deviceName:q.device.name, lines:q.lines, trade:q.trade, notes:q.notes, total:q.total, planMonthly:q.planMonthly, devicesMonthly:q.devicesMonthly };
      (arr[i].quotes = arr[i].quotes||[]).push(save);
      setLeads(arr);
      notify('Quote attached to ' + arr[i].name);
    };
    $('#qqPrint').onclick = () => { window.print(); };
  });
}

// Hook Quotes button to route
document.addEventListener('click', (e)=>{
  const b = e.target.closest('#btnQuotes');
  if(b && b.dataset.route){ router.go(b.dataset.route); }
});


// Settings & events
$('#btnEnableNotif').onclick = enableNotifs;
$('#btnCloseSettings').onclick = ()=> $('#modalSettings').close();
$('#btnSettings').onclick = ()=>{ $('#acctInfo').textContent = JSON.stringify(getUser()) + ' | Store: ' + (getStore()?.name||'—'); $('#dailyTime').value=L('dailyTime')||'18:00'; $('#modalSettings').showModal(); };
$('#btnBackup').onclick = autoBackup;
$('#btnRestore').onclick = restoreBackup;
$('#btnChangePin').onclick = ()=> changePin($('#newStorePin').value.trim());
$('#btnStoreProfile').onclick = openStoreProfile;
$('#btnCloseStoreProfile').onclick = ()=> $('#modalStoreProfile').close();
$('#dailyTime').onchange = e=>{ S('dailyTime', e.target.value); scheduleDaily(); };

$('#btnHome').onclick = routeHome;
$('#btnAdd').onclick = showAddLead;
$('#btnLeads').onclick = showLeads;
$('#btnDashboard').onclick = supervisorDashboard;
$('#btnQuotes').onclick = showQuoteModal;

$('#q_calc').onclick = ()=>calcQuote();
$('#q_attach').onclick = ()=>{ const q=calcQuote(); attachQuote(q); };
$('#q_print').onclick = ()=>{ window.print(); };
$('#q_close').onclick = ()=> $('#dlgQuote').close();
$('#btnCloseProfile').onclick = ()=> $('#dlgProfile').close();

// Seed first-run
(function seed(){
  if(getStore() || getUser() || leads().length) return;
  const store = { id:uid(), name:'AT&T Store 123', pin:'1234', employees:[] }; setStore(store);
  const sup = { id:uid(), name:'Taylor (Supervisor)', role:'Supervisor', storeId:store.id };
  const emp = { id:uid(), name:'Jordan (Employee)', role:'Employee', storeId:store.id };
  setUser(sup); store.employees=[{id:sup.id,name:sup.name,role:sup.role},{id:emp.id,name:emp.name,role:emp.role}]; setStore(store);
  const l=[
    { id:uid(), name:'John Doe', phone:'(205) 555-1020', email:'john@example.com', type:'Consumer', stage:'New', notes:'iPhone 15', owner:emp.name, ownerId:emp.id, history:[{when:new Date().toISOString(), stage:'New'}], quotes:[] },
    { id:uid(), name:'Jane Smith', phone:'(205) 555-2244', email:'jane@acme.com', type:'Business', biz:'Acme LLC', stage:'Qualified', notes:'10 lines', owner:emp.name, ownerId:emp.id, history:[{when:new Date().toISOString(), stage:'Qualified'}], quotes:[] },
    { id:uid(), name:'Maria Garcia', phone:'(205) 555-7788', type:'Consumer', stage:'Closed', notes:'Galaxy S24', owner:emp.name, ownerId:emp.id, history:[{when:new Date().toISOString(), stage:'Closed'}], quotes:[] }
  ];
  setLeads(l);
})();

// Init
applyTheme();
S('dailyTime', L('dailyTime')||'18:00'); scheduleDaily();
routeHome();
})();

// --- Editable Store Profile (Supervisor-only) ---
function renderStoreProfileEditable(){
  const s=getStore() || {name:'', pin:'', address:'', phone:'', hours:'', employees:[]};
  const u=getUser();
  const isSup = !!u && u.role==='Supervisor';
  // Build form with disabled state depending on role
  $('#storeProfileBody').innerHTML = `
    <div class="grid cols-2">
      <label>Store Name <input id="sp_name" value="${s.name||''}" ${isSup?'':'disabled'}></label>
      <label>Store PIN <input value="${s.pin||''}" disabled></label>
      <label>Address <input id="sp_address" value="${s.address||''}" ${isSup?'':'disabled'} placeholder="Street, City, ST ZIP"></label>
      <label>Phone <input id="sp_phone" value="${s.phone||''}" ${isSup?'':'disabled'} placeholder="(###) ###-####"></label>
      <label>Hours <input id="sp_hours" value="${s.hours||''}" ${isSup?'':'disabled'} placeholder="Mon–Sat 10–8, Sun 12–6"></label>
      <label>Employees <input value="${(s.employees||[]).map(e=>e.name).join(', ')||'—'}" disabled></label>
    </div>
  `;
  // Toggle Save button visibility by role
  const saveBtn = $('#btnSaveStoreProfile');
  if(saveBtn){
    saveBtn.style.display = isSup ? 'inline-block' : 'none';
    saveBtn.onclick = ()=>{
      if(!isSup){ alert('Supervisor only'); return; }
      const st = getStore() || {};
      st.name = $('#sp_name').value.trim() || st.name;
      st.address = $('#sp_address').value.trim();
      st.phone = $('#sp_phone').value.trim();
      st.hours = $('#sp_hours').value.trim();
      setStore(st);
      autoBackup();
      alert('Store profile saved');
      $('#modalStoreProfile').close();
    };
  }
}


// Ensure store has profile fields
(function ensureStoreProfileFields(){
  const s = getStore();
  if(!s) return;
  let changed = false;
  ['address','phone','hours'].forEach(k=>{ if(typeof s[k]==='undefined'){ s[k]=''; changed=true; } });
  if(changed){ setStore(s); }
})();
