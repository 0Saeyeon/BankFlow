'use strict';
const $ = id => document.getElementById(id);
const state = { accounts: [], history: [], mode: null, view: 'dashboard', ready: false, loading: false, dialog: null };
const typeNames = { Cheque:'Chèque', Epargne:'Épargne', CELI:'CELI' };
const operationNames = { OUVERTURE:'Ouverture', CREDIT:'Crédit', DEBIT:'Débit', FERMETURE:'Fermeture' };
const colors = { Cheque:'#368d76', Epargne:'#93b9d6', CELI:'#ad99ce' };
const escape = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = (amount, currency, full=false) => new Intl.NumberFormat('fr-CA',{
    style:'currency',currency,currencyDisplay: full?'code':'narrowSymbol',minimumFractionDigits:2,maximumFractionDigits:2
}).format(Number(amount));
const centAmount = value => Math.round(Number(value)*100);
const shortNumber = amount => new Intl.NumberFormat('fr-CA',{maximumFractionDigits:0}).format(amount);
const dateFormat = new Intl.DateTimeFormat('fr-CA',{ day:'numeric',month:'short',year:'numeric' });
const shortDate = new Intl.DateTimeFormat('fr-CA',{day:'numeric',month:'short'});
const plain = value => String(value).toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const plural = (count,noun) => count+' '+noun+(count>1?'s':'');
let toastTimer;

async function request(path, options={}) {
    const res=await fetch(path,{cache:'no-store',...options,headers:{'Content-Type':'application/json',...options.headers}});
    const data=await res.json().catch(()=>({message:'Réponse inattendue du serveur.'}));
    if(!res.ok) throw new Error(data.message || 'Erreur de connexion.');
    return data;
}
function connection(mode, failed=false) {
    $('mode-dot').className='status-dot '+(failed?'offline':mode?'online':'');
    $('mode-title').textContent=failed?'Connexion indisponible':mode==='demo'?'Démo en mémoire':mode==='mysql'?'Base connectée':'Connexion locale';
    $('mode-description').textContent=mode==='demo'?'Réinitialisée au redémarrage':mode==='mysql'?'MySQL / MariaDB':failed?'Vérifier le serveur':'Vérification du serveur…';
    $('connection-label').textContent=failed?'Hors ligne':mode==='demo'?'● Mode démo':mode==='mysql'?'● Base connectée':'Connexion…';
}
async function refresh() {
    if(state.loading) return false;
    state.loading=true;
    try {
        const [info,accounts,history]=await Promise.all([
            request('/api/status'), request('/getAllAccounts'), request('/getTransactions')
        ]);
        state.accounts=accounts;state.history=history;state.mode=info.mode;state.ready=true;
        connection(state.mode);
        $('global-error').hidden=true;
        render();
        return true;
    } catch(error) {
        connection(state.mode,true);state.ready=false;
        $('global-error-text').textContent='Impossible de charger les données : '+error.message;
        $('global-error').hidden=false;
        render();
        return false;
    } finally { state.loading=false; }
}
function switchView(view, updateHash=true) {
    if(!['dashboard','accounts','history'].includes(view)) view='dashboard';
    state.view=view;
    for(const key of ['dashboard','accounts','history']) $('view-'+key).hidden=key!==view;
    const names={dashboard:'Tableau de bord',accounts:'Comptes',history:'Transactions'};
    $('crumb').textContent=names[view];
    document.querySelectorAll('.nav-link').forEach(btn=>{
        btn.classList.toggle('active',btn.dataset.view===view);
        if(btn.dataset.view===view) btn.setAttribute('aria-current','page');
        else btn.removeAttribute('aria-current');
    });
    if(updateHash && location.hash!=='#'+view) history.replaceState(null,'','#'+view);
    window.scrollTo({top:0,behavior:'auto'});
    render();
}
function emptyRow(message) { return '<tr><td colspan="5" class="empty">'+escape(message)+'</td></tr>'; }
function accountRows(accounts) {
    if(!state.ready) return emptyRow('Données indisponibles.');
    if(!accounts.length) return emptyRow('Aucun compte correspondant.');
    return accounts.map(account=>{
        const n=escape(account.numero), t=typeNames[account.typeCompte] || account.typeCompte;
        const icon=account.typeCompte==='CELI'?'C':account.typeCompte==='Epargne'?'É':'$';
        const closed=account.statut==='FERME';
        return `<tr>
          <td><div class="account-cell"><span aria-hidden="true" class="account-icon ${escape(plain(account.typeCompte))}">${icon}</span><div><div class="account-name">${n}</div><div class="account-sub">${escape(t)}</div></div></div></td>
          <td data-label="Devise">${escape(account.devise)}</td><td class="number" data-label="Solde"><strong>${escape(money(account.solde,account.devise))}</strong></td>
          <td data-label="Statut"><span class="status-pill ${closed?'closed':''}">${closed?'Fermé':'Actif'}</span></td>
          <td data-label="Actions"><div class="action-row">${closed?`<button class="action-btn" data-action="account-history" data-number="${n}">Historique</button>`:
           `<button class="action-btn" data-action="credit" data-number="${n}">+ Créditer</button>
            <button class="action-btn" data-action="debit" data-number="${n}">− Débiter</button>
            <button class="action-btn close" data-action="close" data-number="${n}">Fermer</button>`}</div></td></tr>`;
    }).join('');
}
function transactionRows(rows) {
    if(!state.ready) return emptyRow('Données indisponibles.');
    if(!rows.length) return emptyRow('Aucune transaction correspondante.');
    return rows.map(row=>{
       const type=row.type==='CREDIT'?'credit':row.type==='DEBIT'?'debit':'other';
       const symbol=row.type==='CREDIT'?'↙':row.type==='DEBIT'?'↗':row.type==='OUVERTURE'?'+':'×';
       const amount=row.type==='FERMETURE'?'—':(row.type==='DEBIT'?'− ':row.type==='CREDIT'?'+ ':'')+money(row.montant,row.devise,true);
       return `<tr><td><div class="operation-cell"><span class="transaction-icon ${type}" aria-hidden="true">${symbol}</span><strong class="operation-name">${escape(operationNames[row.type]||row.type)}</strong></div></td>
       <td data-label="Compte">${escape(row.numero)}</td><td data-label="Date">${escape(dateFormat.format(new Date(row.dateOperation)))}</td>
       <td data-label="Montant" class="number ${type==='credit'?'amount-positive':type==='debit'?'amount-negative':''}">${escape(amount)}</td>
       <td data-label="Solde après" class="number">${escape(money(row.soldeApres,row.devise,true))}</td></tr>`;
    }).join('');
}
function renderChart(history, currency) {
    const now=new Date();now.setHours(0,0,0,0);
    const groups=Array.from({length:5},(_,i)=>({start:29-i*6,end:24-i*6,credit:0,debit:0}));
    for(const row of history) {
        if(!['CREDIT','DEBIT'].includes(row.type)) continue;
        const day=new Date(row.dateOperation);day.setHours(0,0,0,0);
        const age=Math.round((now-day)/86400000);
        const group=groups.find(g=>age>=g.end&&age<=g.start);
        if(group) group[row.type==='CREDIT'?'credit':'debit']+=centAmount(row.montant);
    }
    const max=Math.max(...groups.flatMap(g=>[g.credit,g.debit]))/100;
    if(!max || !state.ready) {
        $('flow-chart').innerHTML='<div class="chart-empty">'+(state.ready?'Aucun mouvement sur cette période.':'Données indisponibles.')+'</div>';
        return;
    }
    const step=Math.pow(10,Math.floor(Math.log10(max/4)));
    const top=Math.max(step*4,Math.ceil(max/(step*4))*step*4);
    const ticks=Array.from({length:5},(_,i)=>'<span>'+escape(shortNumber(top*(4-i)/4))+'</span>').join('');
    const bars=groups.map(g=>{
        const bar=(amount,kind,label)=>`<div class="bar ${kind}" style="height:${(amount/100/top*100).toFixed(3)}%" title="${escape(label+': '+money(amount/100,currency,true))}" role="img" aria-label="${escape(label+': '+money(amount/100,currency,true))}"></div>`;
        return '<div class="bar-pair">'+bar(g.credit,'income','Entrées')+bar(g.debit,'outcome','Sorties')+'</div>';
    }).join('');
    const labels=groups.map(g=>{
        const date=new Date(now);date.setDate(now.getDate()-g.start);
        return '<span>'+escape(shortDate.format(date))+'</span>';
    }).join('');
    $('flow-chart').innerHTML=`<div class="chart-layout"><div class="chart-y">${ticks}</div><div class="chart-main"><div class="chart-bars">${bars}</div><div class="chart-x">${labels}</div></div></div>`;
}
function dashboard() {
    const currency=$('dashboard-currency').value;
    const accounts=state.accounts.filter(a=>a.devise===currency);
    const active=accounts.filter(a=>a.statut==='ACTIF');
    const operations=state.history.filter(row=>row.devise===currency);
    const cutoff=new Date();cutoff.setHours(0,0,0,0);cutoff.setDate(cutoff.getDate()-29);
    const recent=operations.filter(row=>new Date(row.dateOperation)>=cutoff);
    const sum=(list,key)=>list.reduce((total,r)=>total+centAmount(r[key]),0);
    const balance=sum(active,'solde');
    const display=amount=>state.ready?money(amount/100,currency):'—';
    $('total-balance').textContent=display(balance);
    $('balance-note').textContent='Comptes actifs · '+currency;
    $('total-credit').textContent=display(sum(recent.filter(r=>r.type==='CREDIT'),'montant'));
    $('total-debit').textContent=display(sum(recent.filter(r=>r.type==='DEBIT'),'montant'));
    $('active-count').textContent=state.ready?active.length:'—';
    $('count-note').textContent='Sur '+accounts.length+' '+(accounts.length===1?'compte':'comptes')+' '+currency;
    $('allocation-subtitle').textContent='Par type de compte · '+currency;
    $('allocation-total').textContent=display(balance);
    const distribution=Object.keys(typeNames).map(type=>({type,amount:sum(active.filter(a=>a.typeCompte===type),'solde')}));
    $('allocation-strip').innerHTML=distribution.map(({type,amount})=>`<span style="width:${balance?amount/balance*100:0}%;background:${colors[type]}"></span>`).join('');
    $('allocation-list').innerHTML=distribution.map(({type,amount})=>`<div class="allocation-row"><div class="allocation-name"><i class="type-dot" style="background:${colors[type]}"></i>${escape(typeNames[type])}</div><div class="allocation-value">${escape(display(amount))} <span class="account-sub">${balance?Math.round(amount/balance*100):0}%</span></div></div>`).join('');
    renderChart(operations,currency);
    $('dashboard-account-count').textContent=state.ready?plural(accounts.length,'compte')+' · '+currency:'Données indisponibles';
    $('dashboard-accounts').innerHTML=accountRows(accounts);
    $('dashboard-history').innerHTML=transactionRows(operations.slice(0,5));
}
function accountList() {
    const q=plain($('account-search').value.trim());
    const type=$('account-type').value, currency=$('account-currency').value, status=$('account-status').value;
    const accounts=state.accounts.filter(a=>
        (!q||plain(a.numero+' '+typeNames[a.typeCompte]).includes(q))&&(!type||a.typeCompte===type)&&(!currency||a.devise===currency)&&(!status||a.statut===status));
    $('account-count').textContent=state.ready?plural(accounts.length,'compte'):'Données indisponibles';
    $('all-accounts').innerHTML=accountRows(accounts);
}
function historyList() {
    const q=plain($('history-search').value.trim()), type=$('history-type').value, currency=$('history-currency').value;
    const rows=state.history.filter(r=>(!q||plain(r.numero).includes(q))&&(!type||r.type===type)&&(!currency||r.devise===currency));
    $('history-count').textContent=state.ready?plural(rows.length,'transaction'):'Données indisponibles';
    $('all-history').innerHTML=transactionRows(rows);
}
function render() {
    document.querySelectorAll('[data-action="create"]').forEach(btn=>btn.disabled=!state.ready);
    if(state.view==='dashboard') dashboard();
    if(state.view==='accounts') accountList();
    if(state.view==='history') historyList();
}
function toast(message) {
    clearTimeout(toastTimer);
    $('toast').textContent=message;$('toast').hidden=false;
    toastTimer=setTimeout(()=>$('toast').hidden=true,4200);
}
function openDialog(action, number) {
    if(!state.ready) return;
    const account=state.accounts.find(a=>a.numero===number);
    if(action!=='create'&&(!account||account.statut==='FERME')) return;
    state.dialog={action,account,busy:false};
    $('dialog-status').hidden=true;
    $('submit-dialog').disabled=false;
    $('close-dialog').disabled=false;
    $('cancel-dialog').disabled=false;
    $('submit-dialog').className='btn '+(action==='close'?'danger':'primary');
    if(action==='create') {
        $('dialog-title').textContent='Nouveau compte';
        $('dialog-subtitle').textContent='Renseignez les informations du compte.';
        $('dialog-fields').innerHTML=`
          <label class="dialog-field">Numéro de compte<input name="numero" id="dialog-number" placeholder="C-1007" pattern="[Cc]-[0-9]{4}" maxlength="6" autocomplete="off" required><small>Format C- suivi de quatre chiffres.</small></label>
          <label class="dialog-field">Type de compte<select name="typeCompte"><option value="Cheque">Chèque</option><option value="Epargne">Épargne</option><option>CELI</option></select></label>
          <label class="dialog-field">Devise<select name="devise"><option>CAD</option><option>USD</option><option>EUR</option></select></label>
          <label class="dialog-field">Solde initial<input name="solde" inputmode="decimal" type="text" pattern="[0-9]{1,8}([.,][0-9]{1,2})?" value="0.00" required><small>De 0 à 99 999 999,99.</small></label>`;
        $('submit-dialog').textContent='Créer le compte';
    } else {
        $('dialog-title').textContent=action==='credit'?'Créditer le compte':action==='debit'?'Débiter le compte':'Fermer le compte';
        $('dialog-subtitle').textContent=account.numero+' · '+typeNames[account.typeCompte]+' · '+account.devise;
        const summary=`<div class="dialog-summary"><span>Solde actuel</span><strong>${escape(money(account.solde,account.devise,true))}</strong></div>`;
        if(action==='close') {
            const canClose=Number(account.solde)===0;
            $('dialog-fields').innerHTML=summary+`<p class="dialog-text">${canClose?'Le compte sera fermé et ses transactions resteront consultables. Vous ne pourrez plus effectuer de mouvements.':'Le solde doit être à zéro pour fermer le compte. Débitez d’abord le solde restant.'}</p>`;
            $('submit-dialog').textContent='Fermer le compte';$('submit-dialog').disabled=!canClose;
        } else {
            $('dialog-fields').innerHTML=summary+`<label class="dialog-field">Montant (${escape(account.devise)})<input name="montant" inputmode="decimal" type="text" pattern="[0-9]{1,8}([.,][0-9]{1,2})?" placeholder="0,00" autocomplete="off" required></label>`;
            $('submit-dialog').textContent=action==='credit'?'Créditer':'Débiter';
        }
    }
    $('operation-dialog').showModal();
}
function endDialog() { if(!state.dialog?.busy) $('operation-dialog').close(); }
async function submitDialog(event) {
    event.preventDefault();
    if(!state.dialog || state.dialog.busy) return;
    const {action,account}=state.dialog;
    const data=Object.fromEntries(new FormData(event.currentTarget));
    $('dialog-status').hidden=true;
    const previousText=$('submit-dialog').textContent;
    state.dialog.busy=true;
    $('submit-dialog').disabled=true;$('submit-dialog').textContent='En cours…';
    $('close-dialog').disabled=true;$('cancel-dialog').disabled=true;
    try {
        let response;
        if(action==='create') {
            data.numero=data.numero.trim().toUpperCase();
            data.solde=data.solde.replace(',','.');
            response=await request('/createAccount',{method:'POST',body:JSON.stringify(data)});
        } else if(action==='close') {
            response=await request('/closeAccount/'+encodeURIComponent(account.numero),{method:'DELETE'});
        } else {
            const route=action==='credit'?'creditAccount':'debitAccount';
            response=await request('/'+route+'/'+encodeURIComponent(account.numero)+'/'+encodeURIComponent(data.montant.replace(',','.')),{method:'PUT'});
        }
        $('operation-dialog').close();
        await refresh();
        toast(response.message);
    } catch(error) {
        $('dialog-status').textContent=error.message;
        $('dialog-status').hidden=false;
    } finally {
        if(state.dialog) state.dialog.busy=false;
        $('submit-dialog').disabled=false;$('submit-dialog').textContent=previousText;
        $('close-dialog').disabled=false;$('cancel-dialog').disabled=false;
    }
}
document.addEventListener('click',event=>{
    const view=event.target.closest('[data-view]');
    if(view) {event.preventDefault();switchView(view.dataset.view);return;}
    const button=event.target.closest('[data-action]');
    if(!button||button.disabled) return;
    const {action,number}=button.dataset;
    if(action==='account-history') {
        $('history-search').value=number;$('history-type').value='';$('history-currency').value='';switchView('history');return;
    }
    openDialog(action,number);
});
$('operation-form').addEventListener('submit',submitDialog);
$('close-dialog').addEventListener('click',endDialog);
$('cancel-dialog').addEventListener('click',endDialog);
$('operation-dialog').addEventListener('cancel',e=>{if(state.dialog?.busy)e.preventDefault();});
$('retry').addEventListener('click',refresh);
$('dashboard-currency').addEventListener('change',dashboard);
for(const id of ['account-search','account-type','account-currency','account-status']) $(id).addEventListener('input',accountList);
for(const id of ['history-search','history-type','history-currency']) $(id).addEventListener('input',historyList);
$('reset-accounts').addEventListener('click',()=>{
    for(const id of ['account-search','account-type','account-currency','account-status']) $(id).value='';
    accountList();
});
$('reset-history').addEventListener('click',()=>{
    for(const id of ['history-search','history-type','history-currency']) $(id).value='';
    historyList();
});
window.addEventListener('hashchange',()=>switchView(location.hash.slice(1),false));
$('dashboard-date').textContent=new Intl.DateTimeFormat('fr-CA',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date());
switchView(location.hash.slice(1)||'dashboard',false);
refresh();
