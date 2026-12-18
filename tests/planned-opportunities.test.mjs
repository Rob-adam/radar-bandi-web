import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {renderPlannedOpportunities} from '../src/dashboard-wrapper.js';
const records=JSON.parse(fs.readFileSync(new URL('../public/radar_bandi_programmati.json',import.meta.url))).bandi;
const future={id:'future-example',title:'Iniziativa futura',status:'programmato',opening:'2026-11-16',deadline:'2027-02-16',maxGrant:20000,tracking:{verifiedAt:'2026-11-09'}};
const dashboard=fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
test('verified Cattolica opening is published once and excluded from future counts',()=>{
 const liveCatalog=JSON.parse(fs.readFileSync(new URL('../public/radar_bandi_catalogo_extra.json',import.meta.url))).bandi;
 const live=liveCatalog.filter(b=>b.id==='CATTOLICA-UNA-MANO-2026');
 assert.equal(live.length,1);assert.equal(live[0].submissionStatus,'open');
 assert.ok(!records.some(b=>['EU4HEALTH-OA-g-26-91','CATTOLICA-UNA-MANO-2026','OXFAM-COPOWER-2026-R2'].includes(b.id)));
 assert.equal(records.length,1);
 const autonomy=records.find(item=>item.id==='FC-DESTINAZIONE-AUTONOMIA-2027');
 assert.ok(autonomy);assert.equal(autonomy.status,'programmato');assert.equal(autonomy.submissionStatus,'forthcoming');
 assert.ok(!liveCatalog.some(item=>item.id===autonomy.id));
});
test('CoPower second round is promoted only after the official application form opens',()=>{
 const live=JSON.parse(fs.readFileSync(new URL('../public/radar_bandi_catalogo_extra.json',import.meta.url))).bandi.filter(item=>item.id==='OXFAM-COPOWER-2026-R2');
 assert.equal(live.length,1);
 const b=live[0];
 assert.equal(b.status,'aperto');
 assert.equal(b.submissionStatus,'open');
 assert.equal(b.opening,'2026-12-01');
 assert.equal(b.deadlineAt,'2027-03-01T15:00:00+01:00');
 assert.equal(b.tracking.publicationReviewId,'review-20261202-OXFAM-COPOWER-2026-R2');
 assert.ok(b.applicantChecks.every(check=>check.status==='unknown'));
 assert.equal(records.find(item=>item.id===b.id),undefined);
});
test('a future notice stays separate until candidacy is verified',()=>{
 const b=future;
 assert.equal(b.opening,'2026-11-16');assert.equal(b.deadline,'2027-02-16');assert.equal(b.maxGrant,20000);
 const html=renderPlannedOpportunities([b],{areas:'salute'});
 assert.match(html,/PROSSIMA APERTURA · date da bando ufficiale/);assert.match(html,/non entrano nel conteggio/);
 assert.match(html,/Ammissibilità dell’ente non verificata/);
 assert.equal(renderPlannedOpportunities([b],{sector:'sport'}),'');
 assert.equal(renderPlannedOpportunities([{...b,status:'aperto'}],{areas:'salute'}),'');
});
test('an indicative calendar still cannot imply an open call or verified dates',()=>{
 const b={id:'calendar-example',title:'Health funding',status:'programmato',dateEvidenceType:'tentative_calendar',opening:null,deadline:null,publicationWindow:'04/11/2026 – 19/01/2027',budgetLabel:'1,8 milioni €',tracking:{verifiedAt:'2026-11-02'}};
 const html=renderPlannedOpportunities([b],{areas:'salute'});
 assert.match(html,/date indicative, candidatura non verificata/);assert.match(html,/Leggi il calendario ufficiale/);
 assert.doesNotMatch(html,/date da bando ufficiale/);
});
test('the opened cardiovascular EU4Health call no longer appears among future opportunities',()=>{
 const b=records.find(item=>item.id==='EU4HEALTH-CR-CV-NCD-G-26-15');
 assert.equal(b,undefined);
 const live=JSON.parse(fs.readFileSync(new URL('../public/radar_bandi_catalogo_extra.json',import.meta.url))).bandi.find(item=>item.id==='EU4HEALTH-CR-CV-NCD-G-26-15');
 assert.ok(live);assert.equal(live.submissionStatus,'open');assert.equal(live.opening,'2026-11-26');
});
test('an official notice with a forthcoming submission system remains distinct from an open call',()=>{
 const b={...future,submissionStatus:'forthcoming'};
 const html=renderPlannedOpportunities([b],{areas:'salute'});
 assert.match(html,/AVVISO PUBBLICATO · candidature non ancora aperte/);assert.doesNotMatch(html,/Nuova apertura/);
});

test('the dashboard loads the separate scheduled catalogue for its dedicated filter',()=>{
 assert.match(dashboard,/PLANNED_CATALOG_URL="\/radar_bandi_programmati\.json"/);
 assert.match(dashboard,/fetch\(PLANNED_CATALOG_URL/);
 assert.match(dashboard,/\.\.\.d3\.bandi/);
 assert.match(dashboard,/submissionStatus==="forthcoming"/);
});
