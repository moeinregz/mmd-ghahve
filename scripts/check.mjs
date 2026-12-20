import {DatabaseSync} from "node:sqlite";
import {spawn} from "node:child_process";
import {mkdtempSync,readFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {randomUUID} from "node:crypto";
import assert from "node:assert/strict";
const dir=mkdtempSync(tmpdir()+"/mmd-");
const url="http://127.0.0.1:39101";
const proc=spawn(process.execPath,["node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p","39101"],{stdio:"inherit",env:{...process.env,ADMIN_PASSWORD:randomUUID(),SITE_URL:url,DATA_DIR:dir,DATABASE_PATH:dir+"/shop.db"}});
try {
 await new Promise(r=>setTimeout(r,1500));
 const list=await (await fetch(url+"/api/catalog")).json();
 assert(list.length>0);
 const db=new DatabaseSync(dir+"/shop.db");
 const card="0000000000000000";
 db.prepare("INSERT OR REPLACE INTO settings(key,value) VALUES ('card_number',?)").run(card);
 const items=[{id:1,qty:1,option:"آسیاب ترک"}];
 const info={name:"مشتری تست",phone:"09120000000",city:"کرج",address:"آدرس آزمایشی فروشگاه"};
 const quote=async()=> (await fetch(url+"/api/quote",{method:"POST",body:JSON.stringify({items})})).json();
 const {total,lines}=await quote();
 assert.equal(lines[0].option,items[0].option);
 async function order(gateway,photo,status){
   const f=new FormData();
   f.set("order",JSON.stringify({items,info,total,gateway,destination:gateway==="phone"?"09911177679":card}));
   if(photo)f.set("receipt",new Blob([photo],{type:"image/webp"}),"r.webp");
   const r=await fetch(url+"/api/checkout",{method:"POST",body:f});
   const result=await r.text();
   console.log(gateway,status,r.status,result.slice(0,120));
   assert.equal(r.status,status);
 }
 await order("phone",null,200);
 await order("card",null,400);
 await order("card","fake",400);
 await order("card",Buffer.alloc(5242881),400);
 await order("card",readFileSync("public/mamad.webp"),200);
 assert.equal((await fetch(url+"/api/receipt?id=2")).status,403);
 assert(db.prepare("SELECT length(photo) size FROM receipts WHERE order_id=2").get().size>0);
 items[0].option="";
 await order("phone",null,400);
 assert.equal(db.prepare("SELECT count(*) n FROM orders WHERE status='pending'").get().n,2);
 const html=await (await fetch(url+"/product/1")).text();
 for(const keyword of ["آسیاب خانگی","product_price","mamad.webp","آسیاب نیمه صنعتی"]) assert(html.includes(keyword),keyword);
 db.close();
 console.log("OK");
} finally {proc.kill();rmSync(dir,{recursive:true,force:true});}
