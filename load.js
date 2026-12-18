// Local, disposable test database only. No external address accepted.
const launch=require('./server'),crypto=require("node:crypto"),assert=require('node:assert/strict');
async function run(){
 const url=new URL(process.env.DATABASE_URL);
 assert.equal(url.hostname,'127.0.0.1');assert.equal(url.pathname,'/banksense_test');
 process.env.REVIEW_KEY=crypto.randomBytes(32).toString('hex');
 process.env.JOB_KEY=crypto.randomBytes(32).toString('hex');
 delete process.env.REVIEW_USERS; delete process.env.BIND_HOST;
 const {server,db}=await launch(0);
 try{
 const headers={authorization:'Basic '+Buffer.from('analyst:'+process.env.REVIEW_KEY).toString('base64')};
 for(const [route,c,reps] of [['/operations',10,10],['/operations',100,10],['/operations',500,4],['/',10,5]]){
 let errors=0;const times=[],begin=performance.now();
 await Promise.all(Array.from({length:c},async()=>{
 for(let i=0;i<reps;i++){
 const t=performance.now();
 try{
 const res=await fetch('http://127.0.0.1:'+server.address().port+route,{headers,signal:AbortSignal.timeout(15000)});
 const body=await res.text();
 if(!res.ok||!body.includes(route==='/'?'BankSense':'rows'))errors++;
 }catch{errors++}
 times.push(performance.now()-t);
 }
 }));
 const rate=1000*times.length/(performance.now()-begin);
 times.sort((a,b)=>a-b);
 console.log(process.version,route,c,times.length,errors,Math.round(times[Math.ceil(.95*times.length)-1]),rate.toFixed(1));
 }
 }finally{server.close();await db.end()}
}
run().catch(e=>{console.error(e.message);process.exitCode=1});
