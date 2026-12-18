const analyze=require("./engine"),fs=require("fs"),assert=require("node:assert/strict");
const data=JSON.parse(fs.readFileSync(process.argv[2]||"snapshot.json","utf8"));
const r=analyze(data),flags=new Map(r.alerts.map(x=>[x.id,x]));
const table=[["Date","Company","Received","Ridge","Weekday","LastWeek","Blend","Flag","LeadingIssue","PeriodEnd"]];
for(const x of r.tests){
 const a=flags.get(x.date+"|"+x.b);
 table.push([x.date,x.b,x.actual,x.expected,x.season,x.lag,x.blend,+!!a,a?.drivers[0]?.issue||"",r.days[83]]);
}
assert.equal(table.slice(1).reduce((s,x)=>s+x[7],0),r.alerts.length);
function quote(x){
 const v=String(x);
 return '"'+(/^[\s]*[=@+\-]/.test(v)?"'":"")+v.replaceAll('"','""')+'"';
}
fs.writeFileSync("management.csv",table.map(row=>row.map(quote).join(",")).join("\r\n")+"\r\n");
console.log("Company-days",r.tests.length,"Flags",r.alerts.length,"Received",r.tests.reduce((a,x)=>a+x.actual,0));
